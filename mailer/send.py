#!/usr/bin/env python3
"""Blog mailer: emails new blog posts to subscribers through Brevo, a few hundred a day.

Brevo's free plan sends at most 300 emails a day. This script sends each new post
to the next batch of subscribers who have not had it, and the GitHub Action
(.github/workflows/blog-mailer.yml) runs it again every few hours until everyone has it.

How it keeps track (nothing private is stored in the repo):
  * The posts come from https://3x5arcana.com/blog/mail.json, which Jekyll builds
    from every post that has "email: true".
  * Each subscriber in Brevo gets a number attribute, BLOG_LAST: the date (Unix time)
    of the newest post they have been sent. Anyone whose BLOG_LAST is older than a
    post still needs that post. Posts go out oldest first.
  * Each batch goes to a small Brevo list named "blog-batch <time> <post>". The sizes
    of the batch lists from the last 24 hours say how many emails were already sent,
    so the daily cap holds however often the Action runs. Batch lists older than a
    week are deleted.

Settings (GitHub > Settings > Secrets and variables > Actions):
  secret   BREVO_API_KEY       Brevo API key. Never put it in the repo.
  variable MAILER_MODE         off  = only report what would be sent (the default)
                               test = on a manual run, send each waiting post to the test list only
                               live = send to subscribers
  variable BREVO_LIST_ID       id of the Brevo list that holds the subscribers
  variable BREVO_TEST_LIST_ID  id of a Brevo list with just your own address, for test mode
  variable SENDER_EMAIL        a sender address verified in Brevo
  variable SENDER_NAME         defaults to "3x5 Arcana"
  variable DAILY_LIMIT         most emails this mailer sends in 24 hours (default 280)
  variable RESERVE             emails to leave in Brevo's daily allowance for your other sends (default 20)
  variable WINDOW_DAYS         only posts newer than this many days are sent (default 14)

The script never prints subscriber addresses: Action logs on a public repo are public.
"""

import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

API = os.environ.get("BREVO_API_BASE", "https://api.brevo.com/v3").rstrip("/")
SITE = os.environ.get("SITE_URL", "https://3x5arcana.com").rstrip("/")
ATTR = "BLOG_LAST"
BATCH_PREFIX = "blog-batch "
USER_AGENT = "Mozilla/5.0 (compatible; 3x5ArcanaBlogMailer/1.0; +https://3x5arcana.com/blog/)"
FOLDER_NAME = "Blog mailer"


def env(name, default=""):
    value = os.environ.get(name, "")
    return value.strip() if value.strip() else default


def log(msg):
    print(msg, flush=True)


# ---------------------------------------------------------------- Brevo API

class Brevo:
    def __init__(self, key):
        self.key = key

    def call(self, method, path, body=None, ok_codes=(200, 201, 204)):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(API + path, data=data, method=method)
        req.add_header("api-key", self.key)
        req.add_header("accept", "application/json")
        req.add_header("user-agent", USER_AGENT)
        if data is not None:
            req.add_header("content-type", "application/json")
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    raw = resp.read()
                    return json.loads(raw) if raw else {}
            except urllib.error.HTTPError as e:
                text = e.read().decode(errors="replace")[:500]
                if e.code == 429 or e.code >= 500:
                    time.sleep(2 ** attempt * 3)
                    continue
                raise RuntimeError(f"Brevo {method} {path.split('?')[0]} failed: {e.code} {text}")
            except urllib.error.URLError:
                time.sleep(2 ** attempt * 3)
        raise RuntimeError(f"Brevo {method} {path.split('?')[0]} kept failing")

    def credits_left(self):
        """Emails left today on Brevo's free plan, or None if the plan has no daily cap."""
        acct = self.call("GET", "/account")
        for plan in acct.get("plan", []):
            if plan.get("creditsType") == "sendLimit":
                return int(plan.get("credits", 0))
        return None

    def list_contacts(self, list_id):
        contacts, offset = [], 0
        while True:
            page = self.call("GET", f"/contacts/lists/{list_id}/contacts?limit=500&offset={offset}")
            batch = page.get("contacts", [])
            contacts.extend(batch)
            offset += len(batch)
            if not batch or offset >= int(page.get("count", 0)):
                return contacts

    def ensure_attribute(self):
        try:
            self.call("POST", f"/contacts/attributes/normal/{ATTR}", {"type": "float"})
            log(f"Created the {ATTR} contact attribute in Brevo.")
        except RuntimeError as e:
            if "already" not in str(e).lower() and "exist" not in str(e).lower():
                raise

    def all_lists(self):
        lists, offset = [], 0
        while True:
            page = self.call("GET", f"/contacts/lists?limit=50&offset={offset}&sort=desc")
            batch = page.get("lists", [])
            lists.extend(batch)
            offset += len(batch)
            if not batch or offset >= int(page.get("count", 0)):
                return lists

    def folder_id(self):
        page = self.call("GET", "/contacts/folders?limit=50&offset=0")
        for f in page.get("folders", []):
            if f.get("name") == FOLDER_NAME:
                return f["id"]
        return self.call("POST", "/contacts/folders", {"name": FOLDER_NAME})["id"]


# ---------------------------------------------------------------- posts

def fetch_posts():
    url = f"{SITE}/blog/mail.json?t={int(time.time())}"
    # The site's host refuses Python's default user agent (HTTP 403), so name ourselves.
    req = urllib.request.Request(url, headers={
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
    })
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read())


def post_time(post):
    return datetime.fromisoformat(post["date"].replace("Z", "+00:00"))


def wait_for_build(since_iso, minutes=20):
    """After a push, wait until GitHub Pages has published a build made after the push."""
    since = datetime.fromisoformat(since_iso.replace("Z", "+00:00"))
    deadline = time.time() + minutes * 60
    while time.time() < deadline:
        try:
            data = fetch_posts()
            built = datetime.fromisoformat(data["generated"].replace("Z", "+00:00"))
            if built >= since:
                log(f"The site was rebuilt at {built.isoformat()}.")
                return data
        except Exception as e:  # the site may be mid-deploy
            log(f"Waiting for the site: {e}")
        time.sleep(30)
    log("The site did not rebuild in time; using what is live now.")
    return fetch_posts()


# ---------------------------------------------------------------- email HTML

INK = "#262626"
BLUE = "#3399cc"
PAPER = "#fff9f5"
OPEN = "#fffefd"
LINE = "#9ecee6"
RED = "#fa8072"
BODY_FONT = "Roboto, Helvetica, Arial, sans-serif"
HEAD_FONT = "Caprasimo, Georgia, 'Times New Roman', serif"
CARD_FONT = "'National Park', 'Arial Black', Arial, sans-serif"
DOUBLE_RULE = f"border-bottom:4px double {RED};"


def absolutize(html):
    html = re.sub(r'(src|href)="/(?!/)', lambda m: f'{m.group(1)}="{SITE}/', html)
    return html


def card_box(title, inner):
    return (
        f'<div style="background:{OPEN};border:1px solid {LINE};border-radius:4px;'
        f'margin:0 0 14px;padding:0 18px 14px;box-shadow:0 3px 8px rgba(0,0,0,.15);">'
        f'<div style="font-family:{CARD_FONT};font-weight:700;font-size:15px;letter-spacing:.02em;'
        f'text-transform:uppercase;color:{INK};padding:12px 0 10px;margin:0 0 10px;{DOUBLE_RULE}">{title}</div>'
        f'<div style="font-size:15px;line-height:1.55;">{inner}</div></div>'
    )


def stacks_to_cards(html):
    """Card stacks (:::cards ... :::) become open cards, since email has no clicks."""
    def build(match):
        inner = match.group(2)
        parts = re.split(r"<h[1-6][^>]*>(.*?)</h[1-6]>", inner, flags=re.S)
        out = [parts[0].strip()] if parts[0].strip() else []
        for i in range(1, len(parts), 2):
            out.append(card_box(parts[i], parts[i + 1].strip()))
        return f'<div style="max-width:480px;margin:20px auto 24px;">{"".join(out)}</div>'

    # A ":::" line with no blank line before it ends up inside the paragraph above.
    html = re.sub(r"\n:::cards( open)?</p>", r"</p><p>:::cards\1</p>", html)
    html = re.sub(r"\n:::</p>", "</p><p>:::</p>", html)
    return re.sub(r"<p>:::cards( open)?</p>(.*?)<p>:::</p>", build, html, flags=re.S)


TAG_STYLES = {
    "p": f"margin:0 0 16px;",
    "h2": f"font-family:{HEAD_FONT};font-weight:400;font-size:26px;line-height:1.2;color:{BLUE};margin:28px 0 10px;",
    "h3": f"font-family:{HEAD_FONT};font-weight:400;font-size:21px;line-height:1.2;color:{BLUE};margin:24px 0 8px;",
    "h4": f"font-family:{HEAD_FONT};font-weight:400;font-size:18px;color:{BLUE};margin:20px 0 6px;",
    "a": "color:#0b6577;",
    "img": "display:block;max-width:100%;height:auto;margin:0 auto;border-radius:4px;",
    "ul": "margin:0 0 16px;padding-left:22px;",
    "ol": "margin:0 0 16px;padding-left:22px;",
    "li": "margin:0 0 4px;",
    "blockquote": f"margin:0 0 16px;padding:2px 0 2px 16px;border-left:3px solid {RED};font-style:italic;color:#4a4a4a;",
    "hr": f"border:0;border-top:4px double {RED};margin:28px 0;",
    "code": f"font-family:Menlo,Consolas,monospace;font-size:14px;background:#ffffff;border:1px solid {LINE};border-radius:3px;padding:0 4px;",
    "pre": f"background:#ffffff;border:1px solid {LINE};border-radius:4px;padding:10px 12px;overflow:auto;white-space:pre-wrap;",
    "table": "border-collapse:collapse;width:100%;margin:0 0 16px;",
    "th": f"border-bottom:1px solid {LINE};padding:6px 8px;text-align:left;",
    "td": f"border-bottom:1px solid {LINE};padding:6px 8px;text-align:left;",
}


def inline_styles(html):
    def add(match):
        tag, attrs = match.group(1), match.group(2) or ""
        style = TAG_STYLES.get(tag.lower())
        if not style or "style=" in attrs:
            return match.group(0)
        attrs = re.sub(r'\s(id|class)="[^"]*"', "", attrs)
        closing = "/" if attrs.rstrip().endswith("/") else ""
        attrs = attrs.rstrip().rstrip("/")
        return f'<{tag}{attrs} style="{style}"{closing}>'

    return re.sub(r"<(p|h2|h3|h4|a|img|ul|ol|li|blockquote|hr|code|pre|table|th|td)(\s[^>]*)?>", add, html)


def esc(text):
    return (text or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def build_email(post):
    body = inline_styles(stacks_to_cards(absolutize(post["html"])))
    date = post_time(post).strftime("%B %-d, %Y")
    hero = ""
    if post.get("image"):
        hero = f'<img src="{esc(absolutize_url(post["image"]))}" alt="" style="display:block;width:100%;height:auto;border-radius:4px;margin:0 0 20px;">'
    card = ""
    if post.get("card_image") or post.get("card_pdf"):
        inner = ""
        if post.get("card_image"):
            inner += f'<img src="{esc(absolutize_url(post["card_image"]))}" alt="{esc(post.get("card_title"))}" style="display:block;width:100%;height:auto;border:1px solid {LINE};border-radius:3px;margin:0 0 12px;">'
        if post.get("card_pdf"):
            inner += button(absolutize_url(post["card_pdf"]), "Download the card (PDF)")
        card = f'<div style="max-width:480px;margin:28px auto 8px;">{card_box(esc(post.get("card_title") or post["title"]), inner)}</div>'

    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{esc(post["title"])}</title></head>
<body style="margin:0;padding:0;background:{PAPER};">
<div style="display:none;max-height:0;overflow:hidden;">{esc(post.get("description"))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{PAPER};">
<tr><td align="center" style="padding:0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;">
    <tr><td style="background:{RED};padding:14px 24px;">
      <a href="{SITE}/"><img src="{SITE}/files/3_1_Banner_White.png" alt="3x5 Arcana" width="150" style="display:block;border:0;"></a>
    </td></tr>
    <tr><td style="padding:24px 16px 8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eaf5fa;border:1.5px solid {LINE};border-radius:10px;">
        <tr><td style="padding:26px 26px 22px;font-family:{BODY_FONT};font-size:17px;line-height:1.65;color:#2f2f2f;">
          <div style="font-family:{BODY_FONT};font-size:12px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;color:#1f6f9c;margin:0 0 6px;">{date}</div>
          <h1 style="font-family:{HEAD_FONT};font-weight:400;font-size:32px;line-height:1.15;color:{INK};margin:0 0 18px;">
            <a href="{post["url"]}" style="color:{INK};text-decoration:none;">{esc(post["title"])}</a></h1>
          {hero}
          {body}
          {card}
          <div style="text-align:center;margin:26px 0 4px;">{button(post["url"], "Read it on the site")}</div>
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:14px 24px 32px;font-family:{BODY_FONT};font-size:13px;line-height:1.5;color:#5b6770;text-align:center;">
      You get this because you signed up for 3x5 Arcana posts.<br>
      <a href="{SITE}/blog/" style="color:#0b6577;">All posts</a> &middot;
      <a href="{SITE}/blog/rss/" style="color:#0b6577;">RSS</a> &middot;
      <a href="{{{{ unsubscribe }}}}" style="color:#0b6577;">Unsubscribe</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>"""


def absolutize_url(url):
    return SITE + url if url.startswith("/") and not url.startswith("//") else url


def button(href, label):
    return (
        f'<a href="{esc(href)}" style="display:inline-block;background:#22729b;color:#ffffff;'
        f'font-family:{BODY_FONT};font-size:13px;font-weight:500;letter-spacing:.14em;text-transform:uppercase;'
        f'text-decoration:none;padding:11px 18px;border-radius:6px;">{label}</a>'
    )


# ---------------------------------------------------------------- main

def chunks(items, size):
    for i in range(0, len(items), size):
        yield items[i:i + size]


def main():
    mode = env("MAILER_MODE", "off").lower()
    event = env("GITHUB_EVENT_NAME", "manual")
    if mode not in ("off", "test", "live"):
        sys.exit(f"MAILER_MODE must be off, test or live, not {mode!r}.")
    log(f"Mode: {mode}  (run started by: {event})")

    daily_limit = int(env("DAILY_LIMIT", "280"))
    reserve = int(env("RESERVE", "20"))
    window = int(env("WINDOW_DAYS", "14"))
    now = datetime.now(timezone.utc)

    if env("WAIT_FOR_BUILD_SINCE"):
        data = wait_for_build(env("WAIT_FOR_BUILD_SINCE"))
    else:
        data = fetch_posts()

    rehearse = env("REHEARSE_POST")
    if rehearse:
        # A hand-run rehearsal (off) or test (test) of one post, whatever its date or email setting.
        if mode == "live":
            sys.exit("A post name is only for off or test mode. In live mode, leave it empty.")
        if event != "workflow_dispatch":
            sys.exit("A post name only works when you run the workflow by hand.")
        posts = data.get("posts", [])
        if rehearse.lower() == "latest":
            waiting = posts[:1]
        else:
            waiting = [p for p in posts if p["slug"] == rehearse or p["url"].rstrip("/").endswith("/" + rehearse)]
        if not waiting:
            sys.exit(f"No post {rehearse!r} among the newest 10. Use the end of its address, like character-arc-engine, or latest.")
        log(f"Rehearsing with {waiting[0]['title']!r} (for this run only; it does not change who gets what).")
    else:
        waiting = [p for p in data.get("posts", [])
                   if p.get("email", True) and now - timedelta(days=window) <= post_time(p) <= now]
    waiting.sort(key=post_time)
    if not waiting:
        log(f"No posts from the last {window} days are marked for email. Nothing to do.")
        return
    log("Posts in the sending window: " + ", ".join(f"{p['title']!r} ({p['date'][:10]})" for p in waiting))

    key = env("BREVO_API_KEY")
    if not key and mode == "off":
        log("Mailer is off and has no Brevo key yet, so it stops here. See BLOG-SETUP.md.")
        return
    if not key:
        sys.exit("BREVO_API_KEY is not set. Add it under Settings > Secrets and variables > Actions > Secrets.")
    brevo = Brevo(key)
    sender = {"name": env("SENDER_NAME", "3x5 Arcana"), "email": env("SENDER_EMAIL")}

    # ---- test mode: send to the test list, change nothing else
    if mode == "test":
        if event != "workflow_dispatch":
            log("Test mode sends only when you run the workflow by hand (Actions > Blog mailer > Run workflow).")
            return
        test_list = env("BREVO_TEST_LIST_ID")
        if not test_list or not sender["email"]:
            sys.exit("Test mode needs BREVO_TEST_LIST_ID and SENDER_EMAIL.")
        for post in waiting:
            cid = brevo.call("POST", "/emailCampaigns", {
                "name": f"[TEST] blog {post['slug']} {now:%Y-%m-%d %H:%M}",
                "subject": f"[TEST] {post['title']}",
                "previewText": post.get("description") or "",
                "sender": sender,
                "htmlContent": build_email(post),
                "recipients": {"listIds": [int(test_list)]},
                "tag": "blog-test",
            })["id"]
            brevo.call("POST", f"/emailCampaigns/{cid}/sendNow")
            log(f"Sent a test of {post['title']!r} to the test list.")
        return

    # ---- off and live: work out who needs what
    list_id = env("BREVO_LIST_ID")
    if not list_id:
        sys.exit("BREVO_LIST_ID is not set.")

    lists = brevo.all_lists()
    batch_lists = [l for l in lists if str(l.get("name", "")).startswith(BATCH_PREFIX)]
    sent_24h = 0
    for l in batch_lists:
        try:
            stamp = datetime.strptime(l["name"][len(BATCH_PREFIX):len(BATCH_PREFIX) + 16], "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc)
        except ValueError:
            continue
        if now - stamp < timedelta(hours=24):
            sent_24h += int(l.get("uniqueSubscribers") or l.get("totalSubscribers") or 0)
        elif now - stamp > timedelta(days=7) and mode == "live":
            brevo.call("DELETE", f"/contacts/lists/{l['id']}")

    credits = brevo.credits_left()
    budget = daily_limit - sent_24h
    if credits is not None:
        budget = min(budget, credits - reserve)
    log(f"Sent by this mailer in the last 24 hours: {sent_24h}. Brevo credits left today: "
        f"{'no daily cap' if credits is None else credits}. Can send now: {max(budget, 0)}.")

    contacts = [c for c in brevo.list_contacts(list_id) if not c.get("emailBlacklisted")]
    log(f"Subscribers on the list (not unsubscribed): {len(contacts)}")

    def last_sent(c):
        try:
            return float((c.get("attributes") or {}).get(ATTR) or 0)
        except (TypeError, ValueError):
            return 0.0

    plan, taken = [], set()
    for post in waiting:
        ts = post_time(post).timestamp()
        need = [c for c in contacts if last_sent(c) < ts and c["email"] not in taken]
        log(f"{post['title']!r}: {len(need)} subscribers still need it.")
        if budget > 0 and need:
            batch = need[:budget]
            budget -= len(batch)
            taken.update(c["email"] for c in batch)
            plan.append((post, ts, batch))

    if not plan:
        log("Nothing to send right now.")
        return

    if mode == "off":
        for post, _, batch in plan:
            log(f"[off] Would send {post['title']!r} to {len(batch)} subscribers. Set MAILER_MODE to live to send.")
        return

    if not sender["email"]:
        sys.exit("SENDER_EMAIL is not set.")
    brevo.ensure_attribute()
    folder = brevo.folder_id()

    for post, ts, batch in plan:
        name = f"{BATCH_PREFIX}{now:%Y-%m-%d %H:%M} {post['slug']}"[:100]
        batch_list = brevo.call("POST", "/contacts/lists", {"name": name, "folderId": folder})["id"]
        emails = [c["email"] for c in batch]
        for part in chunks(emails, 150):
            brevo.call("POST", f"/contacts/lists/{batch_list}/contacts/add", {"emails": part})

        cid = brevo.call("POST", "/emailCampaigns", {
            "name": f"Blog: {post['title']} ({now:%Y-%m-%d %H:%M}, {len(emails)})"[:250],
            "subject": post["title"],
            "previewText": post.get("description") or "",
            "sender": sender,
            "htmlContent": build_email(post),
            "recipients": {"listIds": [int(batch_list)]},
            "tag": f"blog-{post['slug']}"[:50],
        })["id"]

        # Mark them first, so a crash after sending can never send the post twice.
        for part in chunks(emails, 100):
            brevo.call("POST", "/contacts/batch", {"contacts": [{"email": e, "attributes": {ATTR: ts}} for e in part]})
        try:
            brevo.call("POST", f"/emailCampaigns/{cid}/sendNow")
        except Exception:
            # Undo the marks so the next run tries these subscribers again.
            for part in chunks(batch, 100):
                brevo.call("POST", "/contacts/batch", {"contacts": [
                    {"email": c["email"], "attributes": {ATTR: last_sent(c)}} for c in part]})
            raise
        log(f"Sent {post['title']!r} to {len(emails)} subscribers (campaign {cid}).")


if __name__ == "__main__":
    main()
