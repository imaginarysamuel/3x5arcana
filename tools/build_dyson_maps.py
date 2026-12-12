#!/usr/bin/env python3
"""Build the Index Card Dungeon II files for index-card-dungeons.html.

Input: Dyson Logos' 1200 dpi grid PNGs (index-card-dungeon-ii-map-N.png,
9000x5400 px = 5x3 in), in the folder given as the first argument.
Output in files/dyson/:
  icd2-NN.png   1500x900 web image
  icd2-NN.pdf   one 5x3 in landscape page, map at 600 dpi, full bleed, lossless
  icd2-all.pdf  all maps, one per page
Needs Pillow. Run from the repo root:
  python3 tools/build_dyson_maps.py /path/to/raw
"""
import sys, os, re, zlib
from PIL import Image


def write_pdf(path, images):
    """Lossless PDF: one 5x3 in page per greyscale image, Flate-compressed.
    (Pillow's own PDF writer uses JPEG for greyscale, which blurs line art.)"""
    W, H = 360, 216  # 5x3 in at 72 pt/in
    objs = []
    def add(b):
        objs.append(b); return len(objs)
    pages_id = 2
    add(b"<< /Type /Catalog /Pages 2 0 R >>")
    add(b"")  # Pages, filled in below
    kids = []
    for im in images:
        data = zlib.compress(im.tobytes(), 9)
        img = add(b"<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length %d >>\nstream\n" % (im.width, im.height, len(data)) + data + b"\nendstream")
        content = b"q %d 0 0 %d 0 0 cm /Im0 Do Q" % (W, H)
        c = add(b"<< /Length %d >>\nstream\n" % len(content) + content + b"\nendstream")
        kids.append(add(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /XObject << /Im0 %d 0 R >> >> /Contents %d 0 R >>" % (W, H, img, c)))
    objs[1] = b"<< /Type /Pages /Kids [%s] /Count %d >>" % (b" ".join(b"%d 0 R" % k for k in kids), len(kids))
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offs = []
    for i, o in enumerate(objs, 1):
        offs.append(len(out)); out += b"%d 0 obj\n" % i + o + b"\nendobj\n"
    x = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offs)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, x)
    open(path, "wb").write(out)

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
    write_pdf(f"{out}/icd2-{n:02d}.pdf", [pr])
    pages.append((n, pr))
    print("map", n, im.size)
pages.sort()
if pages:
    write_pdf(f"{out}/icd2-all.pdf", [p for _, p in pages])
