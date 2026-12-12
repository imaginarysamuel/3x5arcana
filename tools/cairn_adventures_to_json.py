"""Build stat-card stacks for Cairn Press's CAS adventures (CC BY-SA 4.0).

From the repo root, with Cairn cloned at /tmp/cairn:

    python3 tools/cairn_adventures_to_json.py /tmp/cairn/adventures/first-party stacks/stacks_json

Each stack lists the adventure's stat blocks, then its relics and items. The
sections to take are named below, by heading; the wording is Cairn's.
"""
import json, os, re, sys

SRC, OUT = sys.argv[1], sys.argv[2]

def clean(s):
    s = re.sub(r'!\[[^\]]*\]\([^)]*\)', '', s)          # images
    s = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', s)      # links -> text
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def section(lines, heading, stop_at_any=True):
    """Lines under the heading whose text is `heading`, up to the next heading
    (any level, or with stop_at_any=False the same or a higher level)."""
    for i, l in enumerate(lines):
        m = re.match(r'^(#+)\s+(.*?)\s*$', l)
        if m and m.group(2) == heading:
            level, body = len(m.group(1)), []
            for l2 in lines[i + 1:]:
                m2 = re.match(r'^(#+)\s', l2)
                if m2 and (stop_at_any or len(m2.group(1)) <= level):
                    break
                body.append(l2)
            return body
    raise SystemExit(f'heading not found: {heading}')

STATLINE = re.compile(r'^[*_]*(\d+ HP\b.*?|\d+ STR, \d+ DEX, \d+ WIL.*?)[*_]*$')

def parse(body):
    stats, notes, prose = [], [], []
    prev_prose = False
    for l in body:
        t = l.strip()
        if not t:
            prev_prose = False
            continue
        if t.startswith('![') or t.startswith('{:') or t.startswith('<'):
            continue
        if re.match(r'^[-*]\s+', t):
            notes.append(clean(re.sub(r'^[-*]\s+', '', t)))
        elif STATLINE.match(t) and not stats:
            stats.append(clean(STATLINE.match(t).group(1)))
        elif re.match(r'^\s', l) and notes:
            notes[-1] += ' ' + clean(t)
        elif prose and prev_prose:
            prose[-1] += ' ' + clean(t)          # a paragraph wrapped over lines
        else:
            prose.append(clean(t))
        prev_prose = bool(prose) and not re.match(r'^[-*]\s+', t) and not STATLINE.match(t)
    return stats, prose, notes

def monster(lines, heading, name=None):
    stats, prose, notes = parse(section(lines, heading))
    # "6 HP, ..., piton (d6). A lanky, haughty Scrivener." -> stats, then a note
    if stats and re.search(r'\)\.\s+[A-Z]', stats[0]):
        head, tail = re.split(r'(?<=\))\.\s+(?=[A-Z])', stats[0], maxsplit=1)
        stats, prose = [head], [tail] + prose
    return {"Name": name or heading, "Stats": stats, "Notes": prose + notes}

def relic(lines, heading, name=None):
    _, prose, notes = parse(section(lines, heading))
    recharge = [n for n in notes if n.startswith('**Recharge**')]
    desc = prose + [n for n in notes if not n.startswith('**Recharge**')]
    return {"Name": name or heading, "Tags": [], "Description": desc,
            "Recharge": re.sub(r'^\*\*Recharge\*\*:\s*', '', recharge[0]) if recharge else ""}

def bullet(lines, label):
    """A '- **Label:** text' bullet, as its text."""
    for l in lines:
        m = re.match(r'^\s*[-*]\s+\*\*' + re.escape(label) + r'[:.]?\*\*[:.]?\s*(.*)$', l)
        if m:
            return clean(m.group(1))
    raise SystemExit(f'bullet not found: {label}')

def read(name):
    return open(os.path.join(SRC, name), encoding='utf-8').read().split('\n')

stacks = {}

L = read('cas-1.md')
bandits = bullet(L, 'Bandits')            # "(x2): 4 HP, ..."
stacks['cas-1-twin-lakes'] = [
    {"Name": "★ Monsters & NPCs"},
    monster(L, 'Annafranax'),
    monster(L, 'Fasha'),
    {"Name": "Bandit Leader", "Stats": [bullet(L, 'Bandit Leader')],
     "Notes": ["When testing Morale, save using the leader’s WIL. If their leader is killed, the bandits will retreat."]},
    {"Name": "Bandits", "Stats": [re.sub(r'^\(x2\):?\s*', '', bandits).split('. ')[0]],
     "Notes": ["Two of them. " + re.sub(r'^.*?\(d6\)\.\s*', '', bandits)]},
    monster(L, 'Night Cat'),
    monster(L, 'Suraru'),
    monster(L, 'Suraru Imperator'),
    monster(L, 'Vuk'),
    {"Name": "★ Relics & Items"},
    relic(L, 'The Eye of Vuk'),
    relic(L, 'Fletcher’s Ire'),
    relic(L, 'Echo Spark'),
    relic(L, 'Moon Cloth'),
    relic(L, 'Curved Dagger (d6)'),
]

L = read('cas-2.md')
stacks['cas-2-blood-olms'] = [
    {"Name": "★ Monsters & NPCs"},
    monster(L, 'High Lector Geteli'),
    monster(L, 'Blood Olm'),
    monster(L, 'Olm'),
    monster(L, 'Jhel-Fries'),
    {"Name": "★ Relics"},
    relic(L, 'Mud Sieve'),
]

L = read('cas-3.md')
market = []
for label in ['Recollection Vial', 'Bonemold', 'Bubblemask']:
    market.append({"Name": label, "Tags": [], "Description": [bullet(L, label)], "Recharge": ""})
stacks['cas-3-tegny-wood'] = [
    {"Name": "★ Monsters"},
    monster(L, 'Pixie'),
    monster(L, 'Chitin Knight'),
    {"Name": "★ Market Specials"},
] + market

L = read('cas-4.md')
stacks['cas-4-lockwood-manor'] = [
    {"Name": "★ Monsters & Spirits"},
    monster(L, 'Isobel'),
    monster(L, 'Mossling'),
    monster(L, 'Infected Mossling'),
    monster(L, 'Shambling Mound', 'Marius, the Shambling Mound'),
    monster(L, 'Creeper'),
]
# Marius's own note sits under its own heading; put it first on his card.
marius = next(c for c in stacks['cas-4-lockwood-manor'] if c['Name'].startswith('Marius'))
marius['Notes'] = parse(section(L, 'Marius'))[1] + marius['Notes']

os.makedirs(OUT, exist_ok=True)
for name, cards in stacks.items():
    with open(os.path.join(OUT, name + '.json'), 'w', encoding='utf-8') as f:
        json.dump(cards, f, ensure_ascii=False, indent=1)
    print(name, len([c for c in cards if not c['Name'].startswith('★')]), 'cards')
