---
title: How to write a post (example)
date: 2026-12-12 09:00:00 -0600
description: An example post that shows everything a post can hold. It is not published.
published: false
email: false
card_title: Example card
card_image: /files/3x5_Bears.png
card_pdf: /files/3x5_Bears_printer_friendly.pdf
---

This post is a sample. It has `published: false`, so it does not show on the site, in the feed or in email. Open it in the editor to see how each part is written.

## Text

Write in plain Markdown: **bold**, *italics*, [links](https://3x5arcana.com), lists and headings.

- One
- Two

> Get ye into that darkness, ye mad fools!

## Pictures and files

Upload a picture in the editor and it lands in `/files/blog/`. A file link works the same way: [the 3x5 Pocket rules (PDF)](/files/3x5_Pocket.pdf).

![Just use bears](/files/3x5_Bears.png)

## A stack of index cards

Put headings between `:::cards` and `:::`. Each heading becomes a card that opens on click.

:::cards
### Goblin
**HD** 1 · **AC** 12 · **ATK** spear +1 (1d6)

Hates the sun. Flees when the leader falls.

### Wolf
**HD** 2 · **AC** 13 · **ATK** bite +2 (1d6)

Hunts in packs of 2d4.

### Just use bears
When in doubt, it's a bear.
:::

Text after the stack goes on as normal.

:::cards open
### A card that starts open
Write `:::cards open` to show the stack with every card open.
:::
