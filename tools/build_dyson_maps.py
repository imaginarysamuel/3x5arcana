#!/usr/bin/env python3
"""Build the Index Card Dungeon II files for index-card-dungeons.html.

Input: Dyson Logos' 1200 dpi grid PNGs (index-card-dungeon-ii-map-N.png,
9000x5400 px = 5x3 in), in the folder given as the first argument.
Output in files/dyson/:
  icd2-NN.png   1500x900 web image
  icd2-NN.pdf   one 5x3 in landscape page, map at 600 dpi, full bleed
  icd2-all.pdf  all maps, one per page
Needs Pillow. Run from the repo root:
  python3 tools/build_dyson_maps.py /path/to/raw
"""
import sys, os, re
from PIL import Image

src = sys.argv[1]
out = "files/dyson"
os.makedirs(out, exist_ok=True)
pages = []
for name in sorted(os.listdir(src)):
    m = re.fullmatch(r"index-card-dungeon-ii-map-(\d+)\.png", name)
    if not m:
        continue
    n = int(m.group(1))
    im = Image.open(os.path.join(src, name))
    if im.mode in ("RGBA", "LA", "P"):
        bg = Image.new("RGB", im.size, "white")
        im = im.convert("RGBA")
        bg.paste(im, mask=im.split()[-1])
        im = bg
    im = im.convert("L")
    web = im.resize((1500, 900), Image.LANCZOS)
    web.save(f"{out}/icd2-{n:02d}.png", optimize=True)
    pr = im.resize((3000, 1800), Image.LANCZOS)
    pr.save(f"{out}/icd2-{n:02d}.pdf", "PDF", resolution=600)
    pages.append((n, pr))
    print("map", n, im.size)
pages.sort()
if pages:
    first, *rest = [p for _, p in pages]
    first.save(f"{out}/icd2-all.pdf", "PDF", resolution=600, save_all=True, append_images=rest)
