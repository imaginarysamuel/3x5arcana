#!/bin/sh
# Saves the third-party adventure stat-card sheets as JSON files in
# stacks/stacks_json/, so those pages don't depend on Google Sheets.
# Run from the repo root:   sh tools/snapshot_stacks.sh
# Then commit the changed files. Needs curl and python3.
#
# Not included on purpose: Samuel's own sheets (the adventure list on
# stacks.html and The Spear of Horrendous Iron). Those pages read their
# sheets live, so edits show up without running anything.

set -e
out=stacks/stacks_json
mkdir -p "$out"

# snapshot <name> <sheet url> [<sheet url> ...]
# Downloads each sheet tab and joins their rows into $out/<name>.json
snapshot() {
  name=$1; shift
  tmp=$(mktemp -d)
  i=0
  for url in "$@"; do
    i=$((i + 1))
    curl -fsS --max-time 60 "$url" -o "$tmp/$i.json"
  done
  python3 - "$out/$name.json" "$tmp" "$i" <<'PY'
import json, sys
target, tmp, count = sys.argv[1], sys.argv[2], int(sys.argv[3])
rows = []
for n in range(1, count + 1):
    with open(f"{tmp}/{n}.json", encoding="utf-8") as f:
        part = json.load(f)
    if not isinstance(part, list):
        sys.exit(f"tab {n} of {target} did not return a list of rows: {part}")
    rows += part
with open(target, "w", encoding="utf-8") as f:
    json.dump(rows, f, ensure_ascii=False, indent=1)
    f.write("\n")
print(f"{target}: {len(rows)} cards")
PY
  rm -r "$tmp"
}

snapshot cursed-knights \
  "https://opensheet.elk.sh/1n5Lzr5QEvu6WQ0UU2QSj5zNvEglWmve-eEKEKmGea7E/Cursed-Knights-Monsters" \
  "https://opensheet.elk.sh/1n5Lzr5QEvu6WQ0UU2QSj5zNvEglWmve-eEKEKmGea7E/Cursed-Knights-Items"

snapshot elephant-god \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Elephant-God-Monsters" \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Elephant-God-Items"

snapshot eroding-isle \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Eroding-Isle-Monsters" \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Eroding-Isle-Items"

snapshot hidden-leprechaun \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Hidden-Leprechaun-Hollow-Monsters" \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Hidden-Leprechaun-Hollow-Items"

snapshot pale-ones \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Pale-Ones-Monsters" \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Pale-Ones-Items"

snapshot scarlet-minotaur \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Scarlet-Minotaur-Monsters" \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Scarlet-Minotaur-Items"

snapshot slime-lord \
  "https://opensheet.elk.sh/1d6LD3-3FSrHD7AcKKZxlAaRngOEmhwFjt8QQMrtTOEQ/Slime-Lord-Monsters" \
  "https://opensheet.elk.sh/1d6LD3-3FSrHD7AcKKZxlAaRngOEmhwFjt8QQMrtTOEQ/Slime-Lord-Items"

snapshot wavestone-monolith \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Wavestone-Monolith-Monsters" \
  "https://opensheet.elk.sh/1IkmsirtMYWIrz0lOfILEaBwQkwJbBCh-dywA0EpouOE/Wavestone-Monolith-Items"

snapshot winters-daughter \
  "https://opensheet.elk.sh/1UnUM9KiFckWV1iayEigtKyu78OHEfrQH3mIbQGCCYgk/Winters-Daughter-Monsters" \
  "https://opensheet.elk.sh/1UnUM9KiFckWV1iayEigtKyu78OHEfrQH3mIbQGCCYgk/Winters-Daughter-Items"
