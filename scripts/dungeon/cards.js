// cards.js — draws room cards from the card model, and reads edits back into it.
//
// The model (generator.js) is the source of truth. Each card on the page is drawn
// from its model by renderCard(); when the user edits a card, readCardFromDOM()
// copies that one card's text back into its model. Save, load, print and the map
// all work from the model, so there is a single rendering path.

const BULLET_CYCLE = ['arrow', 'T', 'O', 'M', 'B', 'blank'];
const BULLET_CYCLE_FROM_NONE = ['none', 'arrow', 'T', 'O', 'M', 'B', 'blank'];
const BULLET_DISPLAY = { arrow: '▶︎', T: 'T', O: 'O', M: 'M', B: 'B', blank: '·', none: '' };
const BULLET_CLASSES = { arrow: 'bullet-arrow', T: 'bullet-t', O: 'bullet-o', M: 'bullet-m', B: 'bullet-b', blank: 'bullet-blank', none: 'bullet-none' };
const BULLET_TAGS = { T: 'trap', O: 'obstacle', M: 'monster', B: 'boon' };
const ENC_CLASSES = ['enc-obstacle', 'enc-trap', 'enc-boon', 'enc-threat', 'enc-opportunity'];
const TOMB_COLORS = { T: '#fa8072', O: '#262626', M: '#fa8072', B: '#3fb5cc' };
const TOMB_ORDER = { T: 0, O: 1, M: 2, B: 3 };
const FLOOR_LETTERS = 'abcdefghij';
const MONSTER_TAG_STYLE = ' style="color:var(--red);border-color:var(--red);background:rgba(250,128,114,0.12)"';

// ── Sanitising ────────────────────────────────────────────────────────────────
// Card text may contain <b>, <strong>, <em>, <i> and <br>. Everything else —
// tags from a loaded file, pasted markup, attributes — is dropped, keeping text.

const ALLOWED_TAGS = new Set(['B', 'STRONG', 'EM', 'I', 'BR']);

function sanitizeHTML(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html == null ? '' : html);
  function walk(node) {
    let out = '';
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) { out += escapeHTML(child.nodeValue); continue; }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE') continue;
      if (tag === 'BR') { out += '<br>'; continue; }
      const inner = walk(child);
      if (ALLOWED_TAGS.has(tag)) out += `<${tag.toLowerCase()}>${inner}</${tag.toLowerCase()}>`;
      else if ((tag === 'DIV' || tag === 'P') && out) out += '<br>' + inner;  // Enter in contenteditable
      else out += inner;
    }
    return out;
  }
  return walk(tpl.content).trim();
}

function htmlToText(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html == null ? '' : html).replace(/<br\s*\/?>/gi, ' ');
  return (tpl.content.textContent || '').replace(/\s+/g, ' ').trim();
}

// ── Model → DOM ───────────────────────────────────────────────────────────────

// domId → { cluster, card } so an edited card can find its model.
const cardRefs = new Map();

function lineHTML(line, extraCls) {
  const bullet = line.bullet || 'arrow';
  const tags = BULLET_TAGS[bullet] || '';
  const cls = ['editable', line.cls, extraCls].filter(Boolean).join(' ');
  return `<div class="key-line${bullet === 'M' ? ' monster-line' : ''}" data-bullet="${bullet}" data-tags="${tags}"`
    + `${line.bulletCycle ? ` data-bullet-cycle="${escapeHTML(line.bulletCycle)}"` : ''}>`
    + `<span class="key-bullet ${BULLET_CLASSES[bullet] || ''}">${BULLET_DISPLAY[bullet] || ''}</span>`
    + `<div class="${cls}" contenteditable="true">${sanitizeHTML(line.text)}</div>`
    + `${line.stat ? `<span class="stat-tag">${escapeHTML(line.stat)}</span>` : ''}</div>`;
}

function cardBodyHTML(card, domId, { descCls = '', lineCls = '' } = {}) {
  return `<div class="key-line key-desc"${descCls ? ' style="margin-top:4px"' : ''}>`
    + `<div class="editable desc-input${descCls ? ' ' + descCls : ''}" contenteditable="true">${sanitizeHTML(card.desc)}</div></div>`
    + card.lines.map(l => lineHTML(l, lineCls)).join('')
    + `<button class="add-bullet-btn" onclick="addBullet('${domId}')"><span class="add-icon">▶︎</span></button>`;
}

function diceHTML(sections) {
  const one = s => `<div class="card-dice"${sections.length > 1 ? ' style="gap:3px"' : ''}>`
    + `<div class="die-pip">${s.d1}</div><div class="die-pip">${s.d2}</div><div class="die-pip">${s.d3}</div>`
    + `<span class="die-sum">=${s.sum}</span>`
    + `<span class="stat-tag"${s.monster ? MONSTER_TAG_STYLE : ''}>${escapeHTML(s.stat || '')}</span></div>`;
  if (sections.length === 1) return one(sections[0]);
  return `<div style="display:flex;flex-direction:column;align-items:flex-end;gap:3px">${sections.map(one).join('')}</div>`;
}

// A room, hall or tower-floor card. `key` is "<clusterId>-<roomIdx>[-f<floor>]".
function renderCard(cluster, key, { card, sections, titleNum, isEntrance }) {
  const domId = `card-${key}`;
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.cardType = 'dungeon';
  el.id = domId;
  el.innerHTML = `
    <div class="card-header" onclick="toggleCard('${key}')" style="cursor:pointer">
      <span class="card-title">${titleNum}. <span class="editable room-type-edit" contenteditable="true" spellcheck="false" onclick="event.stopPropagation()">${escapeHTML(card.title)}</span>${isEntrance ? ' ▲' : ''}</span>
      ${diceHTML(sections)}
    </div>
    <div class="card-body">${cardBodyHTML(card, domId)}</div>`;
  cardRefs.set(domId, { cluster, card });
  return el;
}

function renderNotesCard(cluster) {
  const domId = `notescard-${cluster.id}`;
  const el = document.createElement('div');
  el.className = 'card' + (cluster.notes.open ? ' expanded' : '');
  el.dataset.cardType = 'dungeon';
  el.id = domId;
  el.innerHTML = `
    <div class="card-header" onclick="toggleNotesCard('${domId}')" style="cursor:pointer"><span class="card-title">Notes</span></div>
    <div class="card-body">${cardBodyHTML(cluster.notes, domId, { descCls: 'notes-desc', lineCls: 'notes-line' })}</div>`;
  cardRefs.set(domId, { cluster, card: cluster.notes });
  return el;
}

function defaultNotes() {
  return {
    open: false,
    desc: 'This dungeon is like a <em>[choose an archetype based on your stat rolls].</em>',
    lines: ['It wants', 'It believes', '<b>Unless otherwise noted, it is dark. Also…</b> ',
            'Ceilings are', 'Rooms are', 'Hallways are'].map(text => ({ bullet: 'none', cls: '', text })),
  };
}

// ── DOM → model ───────────────────────────────────────────────────────────────

function readCardFromDOM(el) {
  const ref = cardRefs.get(el.id);
  if (!ref) return null;
  const { card } = ref;
  const titleEl = el.querySelector('.card-header .room-type-edit');
  if (titleEl) card.title = titleEl.textContent.trim();
  const descEl = el.querySelector('.card-body .desc-input');
  if (descEl) card.desc = sanitizeHTML(descEl.innerHTML);
  card.lines = [...el.querySelectorAll('.card-body .key-line:not(.key-desc)')].map(lineEl => {
    const ed = lineEl.querySelector('.editable');
    const statEl = lineEl.querySelector(':scope > .stat-tag');
    const line = {
      bullet: lineEl.dataset.bullet || 'arrow',
      cls: ed ? (ENC_CLASSES.find(c => ed.classList.contains(c)) || '') : '',
      text: ed ? sanitizeHTML(ed.innerHTML) : '',
    };
    if (statEl) line.stat = statEl.textContent.trim();
    if (lineEl.dataset.bulletCycle) line.bulletCycle = lineEl.dataset.bulletCycle;
    return line;
  });
  return ref;
}

// ── Derived views for the map ─────────────────────────────────────────────────

function tombIcons(card) {
  return card.lines
    .filter(l => TOMB_COLORS[l.bullet])
    .map(l => ({ tombIcon: l.bullet, color: TOMB_COLORS[l.bullet] }))
    .sort((a, b) => TOMB_ORDER[a.tombIcon] - TOMB_ORDER[b.tombIcon]);
}

function cardDetailLines(card) {
  const out = [];
  const desc = htmlToText(card.desc);
  if (desc) out.push({ text: desc, isDesc: true });
  for (const l of card.lines) if (htmlToText(l.text)) out.push({ text: l.text, bullet: l.bullet });
  return out;
}

// Cards for a node, in the order they appear on the page.
function nodeCards(node) {
  if (node.kind === 'tower') return node.floors.map(f => f.card);
  return [node.card];
}
