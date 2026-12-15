#!/usr/bin/env python3
"""Builds tools/blog-redirect/ (the pages that forward old blog.3x5arcana.com links)
and tools/blog-redirect/MAP.md (the list of old and new addresses).

Old beehiiv post links look like blog.3x5arcana.com/p/<slug>. Every imported post kept
its slug, so each goes to 3x5arcana.com/blog/<slug>/. Run again after importing more
old posts:  python3 tools/build_blog_redirect.py
"""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tools", "blog-redirect")
NEW = "https://3x5arcana.com"

posts = []
for name in sorted(os.listdir(os.path.join(ROOT, "_posts"))):
    m = re.match(r"(\d{4}-\d{2}-\d{2})-(.+)\.md$", name)
    if not m:
        continue
    text = open(os.path.join(ROOT, "_posts", name), encoding="utf-8").read()
    front = text.split("---", 2)[1]
    # Only posts that came from beehiiv (the importer marks them email: false) had old links.
    if not re.search(r"^email:\s*false\s*$", front, re.M) or re.search(r"^published:\s*false", front, re.M):
        continue
    title = re.search(r'^title:\s*"?(.*?)"?\s*$', front, re.M).group(1)
    posts.append((m.group(1), m.group(2), title))

redirects = {f"/p/{slug}": f"/blog/{slug}/" for _, slug, _ in posts}
redirects.update({
    "/": "/blog/",
    "/subscribe": "/subscribe/",
    "/signup": "/subscribe/",
    "/archive": "/blog/",
    "/feed": "/blog/feed.xml",
    "/rss": "/blog/feed.xml",
})

PAGE = """<!DOCTYPE html>
<!-- Built by tools/build_blog_redirect.py. Old blog addresses (blog.3x5arcana.com/...)
     forward to the blog's new home on 3x5arcana.com. GitHub Pages serves this page for
     every address on blog.3x5arcana.com. Unknown addresses go to the blog's front page. -->
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Moved to 3x5arcana.com/blog</title>
  <meta name="robots" content="noindex">
  <script>
    (function () {
      var map = %s;
      var path = location.pathname.replace(/\\/+$/, "") || "/";
      var to = map[path];
      location.replace("%s" + (to || "/blog/") + location.hash);
    })();
  </script>
  <meta http-equiv="refresh" content="1; url=%s/blog/">
</head>
<body>
  <p>The blog has moved to <a href="%s/blog/">3x5arcana.com/blog</a>.</p>
</body>
</html>
""" % (json.dumps(redirects, indent=8).replace("\n}", "\n      }"), NEW, NEW, NEW)

for name in ("index.html", "404.html"):
    open(os.path.join(OUT, name), "w", encoding="utf-8").write(PAGE)

lines = ["# Old blog addresses and where they go", "",
         "Made by `tools/build_blog_redirect.py`. Each old beehiiv address forwards to the new one.", "",
         "| Post | Old address | New address |", "| --- | --- | --- |"]
for date, slug, title in posts:
    lines.append(f"| {title} ({date}) | blog.3x5arcana.com/p/{slug} | 3x5arcana.com/blog/{slug}/ |")
lines += ["", "| Other pages | Old address | New address |", "| --- | --- | --- |",
          "| Blog home | blog.3x5arcana.com | 3x5arcana.com/blog/ |",
          "| Sign-up | blog.3x5arcana.com/subscribe | 3x5arcana.com/subscribe/ |",
          "| Archive | blog.3x5arcana.com/archive | 3x5arcana.com/blog/ |",
          "| Feed | blog.3x5arcana.com/feed | 3x5arcana.com/blog/feed.xml |",
          "| Anything else | | 3x5arcana.com/blog/ |", ""]
open(os.path.join(OUT, "MAP.md"), "w", encoding="utf-8").write("\n".join(lines))
print(f"{len(posts)} posts mapped")
