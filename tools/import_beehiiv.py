#!/usr/bin/env python3
"""Turn the beehiiv export bundle (posts + base64 images, saved from the browser) into
Jekyll posts in _posts/ and pictures in files/blog/<slug>/.
Usage: import_beehiiv.py <bundle.json> <repo dir>"""
import base64, json, os, re, sys
from bs4 import BeautifulSoup
from markdownify import markdownify as md

bundle = json.load(open(sys.argv[1]))
repo = sys.argv[2]
pdfs = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else {}
assets = bundle["assets"]
existing_files = {f.lower(): f for f in os.listdir(os.path.join(repo, "files"))}
report = []


def clean_name(name):
    name = re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("_")
    return name or "image"


def yaml_str(s):
    return json.dumps(s or "", ensure_ascii=False)


for post in bundle["posts"]:
    slug = post["slug"]
    soup = BeautifulSoup(post["html"], "html.parser")
    folder = os.path.join(repo, "files", "blog", slug)
    os.makedirs(folder, exist_ok=True)
    used, url_to_local = set(), {}

    def save_image(url):
        if url in url_to_local:
            return url_to_local[url]
        a = assets.get(url)
        if not a:
            return url
        base = clean_name(os.path.basename(url.split("?")[0]))
        stem, ext = os.path.splitext(base)
        if a["type"] == "image/jpeg" and ext.lower() not in (".jpg", ".jpeg"):
            ext = ".jpg"
        name, n = stem + ext, 2
        while name.lower() in used:
            name = f"{stem}-{n}{ext}"; n += 1
        used.add(name.lower())
        with open(os.path.join(folder, name), "wb") as f:
            f.write(base64.b64decode(a["data"].split(",", 1)[1]))
        url_to_local[url] = f"/files/blog/{slug}/{name}"
        return url_to_local[url]

    # File attachments -> a download link; remember the image right before the first one.
    card_image = card_pdf = None
    missing = []
    for att in soup.select(".dream-post-content-fileAttachment"):
        link = att.find("a", href=True)
        fname = (link.get("download") if link else None) or att.get_text(" ", strip=True)
        href = link["href"] if link else ""
        local = existing_files.get(fname.lower())
        if local:
            target = f"/files/{local}"
        elif fname in pdfs:
            safe = clean_name(fname)
            with open(os.path.join(folder, safe), "wb") as f:
                f.write(base64.b64decode(pdfs[fname].split(",", 1)[1]))
            target = f"/files/blog/{slug}/{safe}"
        else:
            target = href
            missing.append(fname)
        if card_pdf is None and fname.lower().endswith(".pdf"):
            card_pdf = target
            prev = att.find_previous("img")
            if prev is not None and "media.beehiiv.com/uploads" in prev.get("src", ""):
                card_image = prev["src"]
        p = soup.new_tag("p")
        a = soup.new_tag("a", href=target)
        a.string = f"Download {fname}"
        p.append(a)
        att.replace_with(p)

    # Quote blocks -> <blockquote>, with the attribution as a last line.
    for fig in soup.select("div.dream-post-content-blockquoteFigure"):
        if fig.find_parent(class_="dream-post-content-blockquoteFigure") is not None:
            continue
        quote = fig.select_one(".dream-post-content-quote") or fig
        bq = soup.new_tag("blockquote")
        for para in quote.find_all("p"):
            bq.append(para.extract())
        small = fig.find("small")
        if small and small.get_text(strip=True):
            cite = soup.new_tag("p")
            cite.string = "— " + small.get_text(" ", strip=True)
            bq.append(cite)
        fig.replace_with(bq)

    # Images: local copies, keep captions.
    for img in soup.find_all("img"):
        src = img.get("src", "")
        if "media.beehiiv.com/uploads" in src:
            img["src"] = save_image(src)
        for k in list(img.attrs):
            if k not in ("src", "alt"):
                del img[k]
    header_image = None
    if card_image:
        card_image = save_image(card_image)
    elif url_to_local:
        header_image = next(iter(url_to_local.values()))

    # Buttons -> links. Embeds -> links.
    for btn in soup.find_all("button"):
        btn.unwrap()
    for ifr in soup.find_all("iframe"):
        src = ifr.get("src", "")
        p = soup.new_tag("p"); a = soup.new_tag("a", href=src); a.string = src; p.append(a)
        ifr.replace_with(p)
    for tag in soup.find_all(["script", "style", "svg", "source"]):
        tag.decompose()
    # Old links to other beehiiv posts -> the new blog.
    for a in soup.find_all("a", href=True):
        a["href"] = re.sub(r"^https?://blog\.3x5arcana\.com/p/([a-z0-9-]+).*$", r"/blog/\1/", a["href"])
        a["href"] = re.sub(r"[?&]utm_[^=]+=[^&]*", "", a["href"])

    body = md(str(soup), heading_style="ATX", bullets="-", escape_underscores=False, escape_asterisks=False)
    body = re.sub(r"\n{3,}", "\n\n", body).strip() + "\n"

    date = post["published"].replace("T", " ").replace("Z", " +0000").split(".")[0]
    if not date.endswith("+0000"):
        date += " +0000"
    fm = [
        "---",
        f"title: {yaml_str(post['title'])}",
        f"date: {date}",
        f"description: {yaml_str(post.get('description'))}",
        "published: true",
        "email: false",
    ]
    if header_image:
        fm.append(f"image: {header_image}")
    if card_image:
        fm.append(f"card_image: {card_image}")
    if card_pdf:
        fm.append(f"card_pdf: {card_pdf}")
    fm.append("---")
    path = os.path.join(repo, "_posts", f"{date[:10]}-{slug}.md")
    with open(path, "w") as f:
        f.write("\n".join(fm) + "\n\n" + body)
    report.append((slug, len(url_to_local), card_image, card_pdf, missing))

for r in report:
    print(*r, sep=" | ")
