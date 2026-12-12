# 3x5 Arcana redesign: handoff

Samuel approved these mockups on Dec 12, 2026 and asked for the look and behavior to be built across the whole site.
The interactive mockup canvas is https://claude.ai/artifact/X3htAtcXNcxmxCGq36BTJv. The V2 boards are the approved ones; the boards above them are earlier rounds.

## Where things are

- Branch `claude/project-thread-fxmhvz`. Draft PR #13 holds three things, in this order:
  1. `67c761f`: a unique `<title>` on every page, so GA4 can tell the pages apart.
  2. `0e9077d`: click tracking appended to `scripts/burgermenu_script.js`. It sends `shop_click`, `pdf_download` and `blog_click` with `link_url` and `link_text`.
  3. `906f08e`: a first build of the new `index.html`, with inline CSS. It does not have the V2 cards yet. The commit also adds `scripts/front_search.js` (cross-index search) and a `?q=` prefill in `scripts/list_script.js`.
- Approved mockups in this folder:
  - `FrontV2.html` and `Inside.html`: plain HTML. Open them over a local server from the repo root (`python3 -m http.server`).
  - `*.dc.html`: the canvas sources.
- Samuel's rule: **nothing goes to main until he says it's done.** PR #13 is a draft for that reason.

## Design values

### Fonts

Use only Roboto, National Park and Caprasimo.
- Roboto: reading text.
- National Park 700 caps: card titles.
- Caprasimo: page and section headings.

### Brand palette

`#3399CC #9ECEE6 #FFF9F5 #FA8072 #F73B26`. Tints of these are allowed.
- Do not use `#F73B26` for buttons. Samuel said red buttons felt "aggressive".

### Background

Graph paper: `#fff9f5` with a uniform 1px grid in `rgba(158,206,230,.7)` every 24px. It has no heavier major lines.

### Header

- Salmon `#fa8072`.
- Logo `/files/3_1_Banner_White.png`.
- Nav in National Park 700 caps, `#262626`.
- Caprasimo h1 in dark text.
- Inside pages use the same header, with a breadcrumb, an h1, a one-line lede, and the controls restyled.

### Section guide cards (front page)

- Tab: Caprasimo 28px `#3399cc` on `#eaf5fa`, with a 1.5px `#9ecee6` border and radius `10px 10px 0 0`.
- Panel: the same fill and border, radius `0 10px 10px 10px`.
- The tabs step across the page, one position per section: 0, 12, 24, 36%.
- No text sits directly on the graph paper.

### Cards: the middle ground between the live site and the mockup

- **Base card:** `#fff9f5`, 1px `#9ecee6` border, radius 4px, padding `0 20px 20px`.
- **Title:**
  - National Park 700, 16px, uppercase, letter-spacing .02em, `#262626`.
  - Padding `11px 20px 13px 12px`. The title sits about one letter to the left of the body text.
  - Margin `0 -20px 14px`, so the rule runs edge to edge.
- **Header rule (sitewide, Samuel's call):** a double red line, two 1px `#fa8072` lines with a 3px gap. Draw it with two background gradients on the title:
  ```css
  background: linear-gradient(#fa8072,#fa8072) left bottom/100% 1px no-repeat,
              linear-gradient(#fa8072,#fa8072) left calc(100% - 4px)/100% 1px no-repeat;
  ```
  Use this instead of `border-style: double`, which Samuel found too thick and too tight.
- **Kicker:** under the rule. Roboto 500, 12px, caps, letter-spacing .1em, `#1f6f9c`.
- **Body text:** Roboto 16px, line-height 1.6.
- **Cards that don't open on click always look expanded (Samuel's call):** `#fffefd` with `box-shadow: 0 5px 12px rgba(0,0,0,.2)`, and no hover lift.
- **Cards that open and close keep the live site's behavior, which Samuel loves:**
  - On hover: `translateY(-1px)`, `#fffefd`, and the same shadow.
  - Collapsed cards in a stack overlap by `margin-top: -7px`.
  - An open card gets `transform: translate(2%,-2%)`, the shadow, and `margin-bottom: 15px`.
  - A collapsed card hides its rule; the rule appears when it opens.
  - The dot `●` by each title is the favorite marker: grey, or `#3399cc` when starred.
- **Bookmarks:** salmon bars in the stack (for example "Level 0"). National Park 700 in white, nudged left of the stack.
- **Buttons:**
  - Primary `.btn`: `#22729b` with white text (5.3:1 contrast). Roboto 500, 12.5px, caps, letter-spacing .14em, radius 6px. Hover `#195a80`.
  - Secondary `.btn2`: `#fff9f5` with a `#9ecee6` border and dark text.
  - Small variant: padding `6px 10px`, 11.5px.
- **Open/close animation:** this replaces the live `max-height: 1000px` trick, which Samuel called "weird css rules". The mockup uses `<details>` with:
  ```css
  :root{interpolate-size:allow-keywords}
  details.card::details-content{block-size:0;overflow:hidden;transition:block-size .3s ease-out,content-visibility .3s allow-discrete}
  details.card[open]::details-content{block-size:auto}
  ```
  The kicker needs `margin-top: 0` inside details, or its top gets clipped. The live site builds its cards in JS (`list_script.js` `addCardsToList`, `toggleCard`). Either switch the cards to `<details>`/`<summary>`, or keep the divs and animate `grid-template-rows` from 0fr to 1fr. Keep these working: favorites, the copy and print actions in `.card-actions`, and keyboard access.

## Front page content (FrontV2)

- **Hero:** a tilted "featured" card, currently Undercrawl. It is a rotating "what's new" slot that Samuel swaps by asking.
- **Look it up:** search plus 4 index cards.
- **Make a dungeon:** the Undercrawl Generator first.
- **Play my games:** a 2x2 grid, then "Also on the shelf" as a collapsible stack.
- **Read the blog:** a collapsed stack of posts, plus the subscribe card.
- **Copy:** all of it is placeholder. Samuel will do a pass so every word is his. Don't polish the copy, and don't invent post summaries.
- **Subscribe:** links to https://blog.3x5arcana.com/subscribe. The blog is on beehiiv.

## Inside page (Inside, Shadowdark Monsters)

- Same header, then search, a Level / A–Z toggle (`.btn` and `.btn2`), and a level range.
- The list is a stack of cards with bookmarks.
- An open monster card shows, in order:
  - the kicker "Level N · Alignment";
  - the flavor text in italics;
  - a 1px `#9ecee6` divider;
  - the stat lines in Roboto;
  - a divider;
  - the abilities;
  - small Copy and Print card buttons.
- A "Your stack" guide-card panel for favorites sits beside the list on desktop and above it on phones, with a "Print my stack" button. This is the existing `#favorites-list` and the jsPDF print.

## Live site code notes

- `styles.css` (about 1,800 lines) is shared by every inside page. Its card rules are around lines 440–800. The front page in PR #13 does **not** load `styles.css`; it inlines its own CSS.
- Pages that use `list_script.js`: monsters, spells, magic-items, OSE-monsters, OSE-spells, knave_spells, stacks and `stacks/*.html`. Each index also has its own `*_script.js` renderer.
- `undercrawl.html`, `dungeon.html` and `game.html` have their own scripts.
- **Load order:**
  - The burger menu loads from `main-menu.html` via `burgermenu_script.js`.
  - Printing uses `card_print.js` and jsPDF from the cdnjs CDN.
  - Stacks read a Google Sheet through opensheet.elk.sh.
- The dungeon generator is mid-refactor in PR #12, on another branch, which splits `scripts/dungeon_script.js`. Avoid editing that file here.
- **Analytics:** GA4 is `G-PFMKRV8VBN`. Keep the gtag snippet and `burgermenu_script.js` on every page, so the click tracking keeps working.
- **Testing:** this cloud session can't reach cdnjs, googletagmanager or opensheet. Test locally over `http.server`.

## Open questions for Samuel

1. Should "Also on the shelf" start fully collapsed? The blog stack does now. On the shelf, Solocrawl currently starts open.
2. RPG Trader storefront URL: there's a TODO comment in `index.html`.
3. Should the titles and click tracking split out of PR #13, so they can merge before the redesign is done?
4. The Undercrawl page needs the final player-facing PDFs that the Kickstarter promised, for about 800 backers. Samuel was asked for the final book PDF.
