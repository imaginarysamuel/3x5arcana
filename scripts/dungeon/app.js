// app.js — page wiring for dungeon.html: rolling, drawing clusters, editing,
// fullscreen map, printing. Load order (see dungeon.html):
//   tables.js → rng.js → generator.js → cards.js → map.js → storage.js → app.js
// and after the shared card_print.js / list_script.js / script.js.

// clusterId → cluster model. A cluster model is what generateCluster() returns
// plus { id, name, notes, mapOpen, dirty }.
const clusters = {};
let nextClusterId = 1;

function clusterOrder() {
  return Object.keys(clusters).map(Number).sort((a, b) => a - b).map(id => clusters[id]);
}

function clusterOf(el) {
  const block = el && el.closest('.cluster-block');
  return block ? clusters[block.dataset.clusterId] : null;
}

// ── Rolling ───────────────────────────────────────────────────────────────────

// Sparks are user text that ends up in card HTML, so escape them here.
function getSparks(id) {
  return [...document.querySelectorAll(`#${id} input`)]
    .map(i => i.value.trim()).filter(Boolean).map(escapeHTML);
}

function rollCluster() {
  const seedInput = document.getElementById('seedInput');
  const seed = seedInput ? normalizeSeed(seedInput.value) : '';
  const environment = (document.getElementById('envSelect') || { value: 'Standard' }).value;
  const sparks = {
    roomTypes: getSparks('sparkRoomTypes'),
    features:  getSparks('sparkFeatures'),
    traps:     getSparks('sparkTraps'),
    obstacles: getSparks('sparkObstacles'),
    boons:     getSparks('sparkBoons'),
    monsters:  getSparks('sparkMonsters'),
  };

  const id = nextClusterId++;
  const cluster = {
    id,
    name: document.getElementById('clusterName').value.trim() || `Cluster ${id}`,
    ...generateCluster({ seed, sparks, environment }),
    notes: defaultNotes(),
    mapOpen: true,
    dirty: false,
  };
  clusters[id] = cluster;
  if (seedInput) seedInput.value = '';   // the next roll is random again

  const block = renderCluster(cluster);
  block.scrollIntoView({ behavior: 'smooth', block: 'start' });
  scheduleAutosave();
}

// ── Drawing a cluster ─────────────────────────────────────────────────────────

const HEADER_BTN_STYLE = "background:none;border:1px solid rgba(255,255,255,0.5);border-radius:3px;color:var(--grey-lightest);font-size:0.75em;padding:2px 7px;cursor:pointer;font-family:'National Park',sans-serif;text-transform:uppercase;letter-spacing:1px";
const ZOOM_BTN_STYLE = "background:var(--grey-lightest);border:none;border-radius:3px;font-size:0.85em;padding:1px 7px;cursor:pointer;font-family:'National Park',sans-serif;color:var(--grey-darkest);line-height:1.4";

// Card label for the room a stat rolled ("3", or "4b" for a tower floor).
function statRoomLabels(cluster) {
  const labels = {};
  for (const node of cluster.rooms) {
    if (node.kind === 'tower') node.floors.forEach((f, fi) => { labels[f.stat] = `${node.roomNum}${FLOOR_LETTERS[fi]}`; });
    else for (const s of nodeSections(node)) labels[s.stat] = String(node.roomNum);
  }
  return labels;
}

// The dungeon's six scores, in stat order: the "person" the rooms come from.
function statsStripHTML(cluster) {
  const labels = statRoomLabels(cluster);
  const chips = (cluster.stats || []).map(s =>
    `<button class="cluster-stat" onclick="scrollToStat(${cluster.id}, '${s.stat}')" title="Room ${escapeHTML(labels[s.stat] || '?')}">`
    + `${escapeHTML(s.stat)} <b>${toInt(s.sum)}</b></button>`).join('');
  const seed = cluster.seed
    ? `<span class="cluster-seed">Seed ${escapeHTML(cluster.seed)} <button onclick="copySeedLink(${cluster.id}, this)" title="Copy a link that rolls this dungeon again (sparks aren't included)">Copy link</button></span>`
    : '';
  return `<div class="cluster-stats">${chips}${seed}</div>`;
}

function renderCluster(cluster, { before = null } = {}) {
  const id = cluster.id;
  const block = document.createElement('div');
  block.className = 'cluster-block';
  block.id = `block-${id}`;
  block.dataset.clusterId = id;

  const hdr = document.createElement('div');
  hdr.className = 'cluster-header';
  hdr.innerHTML = `
    <span contenteditable="true" class="cluster-name-edit" spellcheck="false">${escapeHTML(cluster.name)}</span>
    <span style="display:flex;align-items:center;gap:8px">
      <button class="cluster-print-btn" onclick="printCluster(${id})" style="${HEADER_BTN_STYLE}">⎙ Print</button>
      <button onclick="confirmDeleteCluster(${id})" style="${HEADER_BTN_STYLE}">✕</button>
    </span>`;
  block.appendChild(hdr);

  block.insertAdjacentHTML('beforeend', statsStripHTML(cluster));

  const mapCardId = `mapcard-${id}`;
  const mapCard = document.createElement('div');
  mapCard.className = 'map-card';
  mapCard.id = mapCardId;
  mapCard.innerHTML = `
    <div class="map-card-header" onclick="toggleMapCard('${mapCardId}')">
      <span style="cursor:pointer;flex:1">Map</span>
      <span style="display:flex;align-items:center;gap:4px" onclick="event.stopPropagation()">
        <button onclick="zoomSVG(${id}, false, -0.2)" style="${ZOOM_BTN_STYLE}">−</button>
        <button onclick="zoomSVG(${id}, false, 0.2)" style="${ZOOM_BTN_STYLE}">+</button>
        <button onclick="openFullscreen(${id})" style="background:none;border:1px solid var(--blue-light);border-radius:3px;font-size:0.75em;padding:2px 8px;cursor:pointer;font-family:'National Park',sans-serif;text-transform:uppercase;letter-spacing:1px;color:var(--grey-darkest);">⛶ Fullscreen</button>
      </span>
    </div>
    <div class="map-card-body"><div class="map-tile-wrap"></div></div>`;
  mapCard.querySelector('.map-tile-wrap').appendChild(buildSVGMap(cluster, false));
  block.appendChild(mapCard);

  block.appendChild(renderNotesCard(cluster));

  const order = cluster.rooms.map((node, idx) => ({ node, idx }))
    .sort((a, b) => (a.node.roomNum || 99) - (b.node.roomNum || 99));
  for (const { node, idx } of order) {
    if (node.kind === 'tower') {
      node.floors.forEach((f, fi) => block.appendChild(renderCard(cluster, `${id}-${idx}-f${fi}`, {
        card: f.card, sections: [f], titleNum: `${node.roomNum}${FLOOR_LETTERS[fi]}`,
        isEntrance: fi === 0 && node.isEntrance,
      })));
    } else {
      block.appendChild(renderCard(cluster, `${id}-${idx}`, {
        card: node.card, sections: nodeSections(node), titleNum: node.roomNum, isEntrance: node.isEntrance,
      }));
    }
  }

  const out = document.getElementById('output');
  const empty = out.querySelector('.empty-state');
  if (empty) empty.remove();
  out.insertBefore(block, before);
  // The map card sizes itself from scrollHeight, so open it once attached.
  if (cluster.mapOpen) { cluster.mapOpen = false; toggleMapCard(mapCardId); }
  return block;
}

function redrawInlineMap(cluster) {
  const wrap = document.querySelector(`#mapcard-${cluster.id} .map-tile-wrap`);
  if (!wrap) return;
  wrap.innerHTML = '';
  wrap.appendChild(buildSVGMap(cluster, false));
}

// Called by map.js after any change to doors, connections or positions.
function onMapChanged(cluster) {
  cluster.dirty = true;
  scheduleAutosave();
}

function forgetCluster(id) {
  abortMapListeners(id);
  for (const key of [...cardRefs.keys()]) if (cardRefs.get(key).cluster.id === id) cardRefs.delete(key);
  delete clusters[id];
}

function replaceAllClusters(list, { dirty = false } = {}) {
  closeFullscreen();
  for (const c of clusterOrder()) forgetCluster(c.id);
  document.getElementById('output').innerHTML = '';
  nextClusterId = 1;
  for (const c of list) {
    c.id = nextClusterId++;
    c.dirty = dirty;
    clusters[c.id] = c;
    renderCluster(c);
  }
}

function confirmDeleteCluster(id) {
  const cluster = clusters[id];
  if (cluster && cluster.dirty && !confirm('Are you sure you want to delete this dungeon? You will lose your work.')) return;
  deleteCluster(id);
}

function deleteCluster(id) {
  const block = document.getElementById(`block-${id}`);
  if (block) block.remove();
  forgetCluster(id);
  scheduleAutosave();
}

// ── Editing ───────────────────────────────────────────────────────────────────

// Typing in a card updates that card's model; typing in the header renames.
document.addEventListener('input', (e) => {
  if (!e.target.matches('[contenteditable]')) return;
  const cluster = clusterOf(e.target);
  if (!cluster) return;
  if (e.target.classList.contains('cluster-name-edit')) {
    cluster.name = e.target.textContent.trim();
  } else {
    const card = e.target.closest('.card');
    if (card) readCardFromDOM(card);
    if (e.target.classList.contains('room-type-edit')) redrawInlineMap(cluster);
  }
  cluster.dirty = true;
  scheduleAutosave();
});

// Clicking a bullet cycles it through the TOMB states.
document.addEventListener('mousedown', (e) => {
  const bullet = e.target.closest('.key-bullet');
  if (!bullet) return;
  e.preventDefault();
  const line = bullet.closest('.key-line');
  const card = line && line.closest('.card');
  if (!card) return;

  const current = line.dataset.bullet || 'arrow';
  const cycle = line.dataset.bulletCycle === 'none' ? BULLET_CYCLE_FROM_NONE : BULLET_CYCLE;
  const next = cycle[(cycle.indexOf(current) + 1) % cycle.length];
  line.dataset.bullet = next;
  line.dataset.tags = BULLET_TAGS[next] || '';
  bullet.textContent = BULLET_DISPLAY[next] || '';
  bullet.className = 'key-bullet ' + (BULLET_CLASSES[next] || '');

  const ref = readCardFromDOM(card);
  if (ref) {
    ref.cluster.dirty = true;
    redrawInlineMap(ref.cluster);
    scheduleAutosave();
  }
});

// Backspace/Delete on an empty line removes the line.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Backspace' && e.key !== 'Delete') return;
  const el = e.target;
  if (!el.classList || !el.classList.contains('editable') || el.classList.contains('desc-input')) return;
  const line = el.closest('.key-line');
  const card = line && line.closest('.card');
  if (!card || el.textContent.trim() !== '') return;
  e.preventDefault();
  line.remove();
  const ref = readCardFromDOM(card);
  if (ref) { ref.cluster.dirty = true; redrawInlineMap(ref.cluster); scheduleAutosave(); }
}, true);

function addBullet(domId) {
  const card = document.getElementById(domId);
  if (!card) return;
  const body = card.querySelector('.card-body');
  body.querySelector('.add-bullet-btn').insertAdjacentHTML('beforebegin', lineHTML({ bullet: 'arrow', cls: '', text: '' }));
  const lines = body.querySelectorAll('.key-line:not(.key-desc)');
  lines[lines.length - 1].querySelector('.editable').focus();
  readCardFromDOM(card);
  scheduleAutosave();
}

// ── Seeds ─────────────────────────────────────────────────────────────────────

function seedLink(seed) {
  return `${location.origin}${location.pathname}?seed=${encodeURIComponent(seed)}`;
}

async function copySeedLink(id, btn) {
  const cluster = clusters[id];
  if (!cluster || !cluster.seed) return;
  const url = seedLink(cluster.seed);
  try {
    await navigator.clipboard.writeText(url);
    if (btn) { btn.textContent = 'Copied!'; setTimeout(() => { btn.textContent = 'Copy link'; }, 1500); }
  } catch (e) {
    prompt('Copy this link:', url);
  }
}

function scrollToStat(id, stat) {
  const cluster = clusters[id];
  if (!cluster) return;
  cluster.rooms.forEach((node, idx) => {
    if (node.kind === 'tower') {
      node.floors.forEach((f, fi) => { if (f.stat === stat) scrollToCard(`card-${id}-${idx}-f${fi}`); });
    } else if (nodeSections(node).some(s => s.stat === stat)) {
      scrollToCard(`card-${id}-${idx}`);
    }
  });
}

// ── Fullscreen map ────────────────────────────────────────────────────────────

let fullscreenClusterIdx = null;

function openFullscreen(id) {
  const cluster = clusters[id];
  if (!cluster) return;
  const isMobile = window.innerWidth < 700;
  const body = document.getElementById('map-fullscreen-body');
  document.getElementById('map-fullscreen-title').textContent = cluster.name || 'Map';

  body.innerHTML = '';
  const svg = buildSVGMap(cluster, !isMobile);
  svg.style.width = '100%';
  svg.style.height = '100%';
  body.appendChild(svg);
  fullscreenClusterIdx = id;
  document.getElementById('map-fullscreen-overlay').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeFullscreen() {
  const overlay = document.getElementById('map-fullscreen-overlay');
  if (!overlay) return;
  overlay.classList.remove('active');
  document.body.style.overflow = '';
  if (fullscreenClusterIdx !== null) {
    const cluster = clusters[fullscreenClusterIdx];
    const viewKey = `${fullscreenClusterIdx}-fs`;
    if (mapControllers[viewKey]) { mapControllers[viewKey].abort(); delete mapControllers[viewKey]; }
    document.getElementById('map-fullscreen-body').innerHTML = '';
    fullscreenClusterIdx = null;
    if (cluster) redrawInlineMap(cluster);   // pick up moves made in fullscreen
  }
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFullscreen(); });

function scrollToCard(cardId) {
  closeFullscreen();
  const card = document.getElementById(cardId);
  if (!card) return;
  card.classList.add('expanded');
  setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
}

// ── Toggles ───────────────────────────────────────────────────────────────────

function toggleSpark(id) {
  const group = document.getElementById(id);
  const plus = group.querySelector('.spark-plus');
  const isOpen = group.classList.contains('open');
  plus.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(45deg)';
  plus.textContent = isOpen ? '+' : '−';
  group.classList.toggle('open');
}

// toggleCard: shadows list_script.js's version on dungeon.html (this file loads
// last), so BOTH calling conventions land here and both must work:
//   - a string 'clusterId-roomKey', from card header onclick attributes
//   - a DOM element, from list_script.js's initStaticCards — which binds every
//     .card[data-static], including the License card injected by script.js
// Dungeon cards toggle the class only (their height comes from CSS); static
// cards get the scrollHeight sizing list_script applies elsewhere.
function toggleCard(idOrCard) {
  if (typeof idOrCard === 'string' || typeof idOrCard === 'number') {
    const card = document.getElementById(`card-${idOrCard}`);
    if (card) card.classList.toggle('expanded');
    return;
  }
  const card = idOrCard;
  if (!card || typeof card.querySelector !== 'function') return;
  const body = card.querySelector('.card-body');
  if (!body) return;
  if (card.classList.contains('expanded')) {
    body.style.maxHeight = null;
    card.classList.remove('expanded');
  } else {
    body.style.maxHeight = body.scrollHeight + 'px';
    card.classList.add('expanded');
  }
}

function toggleNotesCard(domId) {
  const card = document.getElementById(domId);
  if (!card) return;
  const open = card.classList.toggle('expanded');
  const cluster = clusterOf(card);
  if (cluster) { cluster.notes.open = open; scheduleAutosave(); }
}

function toggleMapCard(id) {
  const card = document.getElementById(id);
  const body = card && card.querySelector('.map-card-body');
  if (!body) return;
  if (card.classList.contains('expanded')) {
    body.style.maxHeight = null;
    card.classList.remove('expanded');
  } else {
    const h = body.scrollHeight;
    body.style.maxHeight = (h > 50 ? h : 2000) + 'px';
    card.classList.add('expanded');
  }
  const cluster = clusterOf(card);
  if (cluster) { cluster.mapOpen = card.classList.contains('expanded'); scheduleAutosave(); }
}

// ── Printing ──────────────────────────────────────────────────────────────────
// Prints all dungeon cards in a cluster to a single PDF.
// extraCards is reserved for the future Favorites panel feature (see roadmap).
async function printCluster(id, extraCards = []) {
  if (typeof jspdf === 'undefined') {
    alert('jsPDF library not loaded. Please refresh and try again.');
    return;
  }
  const block = document.getElementById(`block-${id}`);
  if (!block) return;
  const allCards = [...block.querySelectorAll('.card[data-card-type="dungeon"]'), ...extraCards];
  if (allCards.length === 0) { alert('No cards to print in this cluster.'); return; }

  const btn = block.querySelector('.cluster-print-btn');
  const originalHTML = btn ? btn.innerHTML : '';
  if (btn) { btn.innerHTML = 'generating...'; btn.disabled = true; }
  try {
    await window.printCardsToPDF(allCards, `dungeon-cluster-${id}.pdf`);
  } catch (error) {
    console.error('printCluster error:', error);
    alert('Failed to generate PDF. Check console for details.');
  } finally {
    if (btn) { btn.innerHTML = originalHTML; btn.disabled = false; }
  }
}

// ── Start-up ──────────────────────────────────────────────────────────────────

window.addEventListener('pagehide', writeAutosave);

(function init() {
  const saved = readAutosave();
  if (saved.length) replaceAllClusters(saved, { dirty: true });

  const seed = new URLSearchParams(location.search).get('seed');
  const seedInput = document.getElementById('seedInput');
  if (seed && seedInput) {
    seedInput.value = seed;
    rollCluster();
    // Drop ?seed= so a reload doesn't roll the same dungeon again (autosave keeps it).
    history.replaceState(null, '', location.pathname + location.hash);
  }
})();
