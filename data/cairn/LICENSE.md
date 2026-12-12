# Cairn 2e card data

`cairn_monsters.json`, `cairn_spellbooks.json` and `cairn_relics.json` hold the
Bestiary, Spellbooks and Reliquary from the Warden's Guide of **Cairn Second
Edition** by Yochai Gal, <https://cairnrpg.com>.

Cairn is licensed under the Creative Commons Attribution-ShareAlike 4.0
International License (CC BY-SA 4.0),
<https://creativecommons.org/licenses/by-sa/4.0/>.

Source: <https://github.com/yochaigal/cairn>, files
`second-edition/wardens-guide/bestiary.md`, `spellbooks.md` and `reliquary.md`,
commit `6cec052c5fb7820d4b2b0d697046f837c68f7800` (2026-12-03).

Changes: the text was split into JSON fields for 3x5 cards by
`tools/cairn_to_json.py` (each monster's group comes from the Bestiary's d20
table). The wording is Cairn's. These JSON files are shared under the same
CC BY-SA 4.0 license.
