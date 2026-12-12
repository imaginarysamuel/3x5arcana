"""Build the Cairn 2e card data from Cairn's own Markdown.

Cairn is CC BY-SA 4.0 by Yochai Gal (https://github.com/yochaigal/cairn).
To refresh the cards after Cairn changes, from the repo root:

    git clone --depth 1 https://github.com/yochaigal/cairn.git /tmp/cairn
    python3 tools/cairn_to_json.py /tmp/cairn/second-edition/wardens-guide data/cairn

then update the commit named in data/cairn/LICENSE.md and commit the JSON.
"""
import re, json, sys, os
src = sys.argv[1]; out = sys.argv[2]
def read(p): return open(os.path.join(src, p), encoding='utf-8').read()
def strip_front(t): return re.sub(r'^---.*?---\s*', '', t, flags=re.S)
def clean(s):
    s = s.strip()
    s = re.sub(r'\s+', ' ', s)
    return s

# --- Bestiary
b = strip_front(read('bestiary.md'))
groups = {}
for row in re.findall(r'^\|\s*\*\*\d+\*\*\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|', b, re.M):
    for m in row[1].split(','):
        groups.setdefault(m.strip(), []).append(row[0].strip())
monsters = []
for sec in re.split(r'^## ', b, flags=re.M)[1:]:
    lines = sec.strip('\n').split('\n')
    name = lines[0].strip()
    if name == 'Monster Categories': continue
    body = [l for l in lines[1:]]
    stats, bullets, extra = [], [], []
    for l in body:
        if not l.strip(): continue
        if re.match(r'^\s*[-*]\s+', l): bullets.append(clean(re.sub(r'^\s*[-*]\s+', '', l)))
        elif bullets and l.startswith('  '): bullets[-1] += ' ' + clean(l)
        elif not bullets: stats.append(clean(l))
        else: extra.append(clean(l))
    monsters.append({"Name": name, "Group": ", ".join(groups.get(name, [])), "Stats": stats, "Notes": bullets + extra})
# --- Spellbooks
s = strip_front(read('spellbooks.md'))
spells = []
for n, name, desc in re.findall(r'^\|\s*\*\*(\d+)\*\*\s*\|\s*\*\*(.+?)\*\*\s*\|\s*(.+?)\s*\|\s*$', s, re.M):
    m = re.match(r'^(.*?)\s*_(.+)_\.?\s*$', desc.strip())
    effect, book = (m.group(1), m.group(2).rstrip('.')+'.') if m else (desc, '')
    spells.append({"Name": name.strip(), "Roll": int(n), "Effect": clean(effect), "Book": clean(book.replace('_',''))})
# --- Reliquary
r = strip_front(read('reliquary.md'))
relics = []
for sec in re.split(r'^## ', r, flags=re.M)[1:]:
    lines = sec.strip('\n').split('\n')
    head = lines[0].strip()
    parts = [p.strip() for p in head.split(',')]
    name, tags = parts[0], [t.replace('_','') for t in parts[1:]]
    dmg = re.search(r'\((d\d+)\)', name)
    bullets = []
    for l in lines[1:]:
        if not l.strip(): continue
        if re.match(r'^\s*[-*]\s+', l): bullets.append(clean(re.sub(r'^\s*[-*]\s+', '', l)))
        elif bullets: bullets[-1] += ' ' + clean(l)
    recharge = [x for x in bullets if x.startswith('**Recharge**')]
    desc = [x for x in bullets if not x.startswith('**Recharge**')]
    relics.append({"Name": name, "Tags": tags, "Description": desc,
                   "Recharge": re.sub(r'^\*\*Recharge\*\*:\s*', '', recharge[0]) if recharge else ""})
os.makedirs(out, exist_ok=True)
for fn, d in [('cairn_monsters.json', monsters), ('cairn_spellbooks.json', spells), ('cairn_relics.json', relics)]:
    json.dump(d, open(os.path.join(out, fn), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(monsters), len(spells), len(relics))
