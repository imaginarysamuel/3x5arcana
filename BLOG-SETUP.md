# Blog setup

The blog lives at **3x5arcana.com/blog/**. Posts are Markdown files in `_posts/`, GitHub Pages builds them with Jekyll, and a GitHub Action emails each new post through Brevo, a few hundred people a day, until everyone has it.

| What | Where |
| --- | --- |
| Post list | `blog/index.html` |
| Post page | `_layouts/post.html` |
| Card stacks in posts | `_includes/card-stacks.html` + `scripts/blog_script.js` |
| RSS feed | `blog/feed.xml` (readers), `blog/rss/` (the page people see) |
| Blog styles | `blog/blog.css` |
| Editor | `admin/` (open 3x5arcana.com/admin/) |
| Uploaded pictures and files | `files/blog/` |
| Mailer | `.github/workflows/blog-mailer.yml` + `mailer/send.py` |
| Old-address redirect | `tools/blog-redirect/` |

## Writing a post

1. Open **3x5arcana.com/admin/** and sign in (step A below, once).
2. **Posts > New Post.** Fill in the title, date and post. Upload pictures with the image button: they are saved to `files/blog/`.
3. Add the post's index card: a picture, a PDF, or both.
4. A stack of index cards inside a post:

   ```
   :::cards
   ### Goblin
   HD 1, AC 12. Hates the sun.
   ### Wolf
   HD 2, AC 13. Hunts in packs.
   :::
   ```

   Every heading becomes a card that opens on click. `:::cards open` starts them open. In email the cards always show open.
5. Turn on **Published** and save. The site updates in a minute or two. If **Email it to subscribers** is on, the mailer starts sending.

There is an example post, `_posts/2026-12-12-how-to-write-a-post.md`, that shows everything. It is not published.

---

## One-time setup (Samuel)

### A. The editor (5 minutes)

The editor is a public page, but it does nothing without a GitHub token that can write to this repo. Only you have one.

1. GitHub > your picture > **Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token**.
2. Name `3x5 blog editor`. Expiration: 1 year. Repository access: **Only select repositories > 3x5arcana**.
3. Permissions > Repository permissions > **Contents: Read and write**. Leave the rest.
4. Generate, and copy the token.
5. Open **3x5arcana.com/admin/**, choose **Sign in with token**, and paste it. The browser remembers it. Do this on each computer you write from.

If a token leaks, delete it on that same GitHub page; nothing else changes.

### B. Brevo (15 minutes)

1. **Sender.** Brevo > **Senders, domains & dedicated IPs > Senders**: add and verify the address posts come from. Under **Domains**, authenticate `3x5arcana.com` (Brevo shows DNS records to add). Without that, posts are more likely to land in spam.
2. **Lists.** Brevo > **Contacts > Lists**:
   - `Blog subscribers`: everyone who gets posts. Note its ID (the number in the list's row).
   - `Blog test`: just your own address. Note its ID.
3. **Import from beehiiv.** In beehiiv, **Audience > Subscribers > Export** (active subscribers only). In Brevo, **Contacts > Import contacts**, upload the CSV, put them in `Blog subscribers`, and confirm they opted in.
4. **Sign-up form.** Brevo > **Contacts > Forms > Create a subscription form**, saving new sign-ups to `Blog subscribers` (double opt-in recommended). Under **Share**, copy the link and send it to Claude, or paste it into `subscribe_url` in `_config.yml`.
5. **API key.** Brevo > your name > **SMTP & API > API keys > Generate a new API key**. Copy it. It is only shown once.

### C. GitHub settings (5 minutes)

GitHub > **3x5arcana > Settings > Secrets and variables > Actions**.

**Secrets** tab > **New repository secret**:

| Name | Value |
| --- | --- |
| `BREVO_API_KEY` | the key from B5 |

**Variables** tab > **New repository variable**, one at a time:

| Name | Value |
| --- | --- |
| `MAILER_MODE` | `off` for now |
| `BREVO_LIST_ID` | ID of `Blog subscribers` |
| `BREVO_TEST_LIST_ID` | ID of `Blog test` |
| `SENDER_EMAIL` | the verified sender from B1 |
| `SENDER_NAME` | `3x5 Arcana` (optional) |

Optional: `DAILY_LIMIT` (default 280), `RESERVE` (default 20, emails left in Brevo's 300 a day for your other sends), `WINDOW_DAYS` (default 14; older posts are never sent).

### D. The first send

1. **Off (rehearsal).** With `MAILER_MODE` = `off`, open **Actions > Blog mailer > Run workflow**, type `latest` (or the end of a post's address, like `character-arc-engine`) in the box, and run it. Read the log: it says how many people would get the post. Nothing is sent.
2. **Test.** Set `MAILER_MODE` = `test` and run it the same way. Only the `Blog test` list gets the email. Check how it looks.
3. **Live.** Set `MAILER_MODE` = `live`. The next run, within 6 hours, sends to the first 280. Each run after that sends more, up to 280 in any 24 hours, until everyone has the post. Two posts close together queue up: the older one finishes first.

**Kill switch:** set `MAILER_MODE` back to `off`. Sending stops at the next run, and picks up where it left off when you set it to `live` again.

How it keeps track: each subscriber gets a `BLOG_LAST` number in Brevo, the date of the newest post they were sent. Batches go to small lists named `blog-batch …` in a `Blog mailer` folder; they are deleted after a week. Unsubscribes are handled by Brevo and are never sent to again. The Action logs never show email addresses.

### E. Moving blog.3x5arcana.com

Old links look like `blog.3x5arcana.com/p/<slug>`. A post keeps its slug when it moves (`_posts/YYYY-MM-DD-<slug>.md`), so the redirect sends readers to `3x5arcana.com/blog/<slug>/`.

1. The 22 beehiiv posts are already in `_posts/`, with their slugs, pictures and card PDFs (imported by `tools/import_beehiiv.py`). They are marked `email: false`, so they are never mailed.
2. GitHub > **New repository**, name `blog-redirect`, **Public**.
3. Upload the three files in `tools/blog-redirect/` (`index.html`, `404.html`, `CNAME`).
4. In that repo: **Settings > Pages > Deploy from a branch > main / (root)**.
5. At your domain's DNS provider, change the `blog` record to a **CNAME** pointing to `imaginarysamuel.github.io`.
6. Back in **Settings > Pages** of `blog-redirect`, the custom domain shows `blog.3x5arcana.com`. Once the check passes, tick **Enforce HTTPS**.
7. In beehiiv, remove the custom domain, and cancel when you are ready.
8. The menu and front page already link to `/blog/`. The **Subscribe** buttons on the front page still go to beehiiv until `subscribe_url` and those two links point at your Brevo form.

If your DNS is on Cloudflare, a Redirect Rule can do steps 2 to 6 instead.
