// storage.js — save files, loading (including old version-1 files) and autosave.
//
// A save file is the cluster model itself ({ version: 2, clusters: [...] }), so
// loading draws exactly what was saved through the same renderer as a new roll.

const SAVE_VERSION = 2;
const AUTOSAVE_KEY = '3x5-dungeons-autosave';

// ── Model ⇄ JSON ──────────────────────────────────────────────────────────────

function serializeCluster(c) {
  return {
    name: c.name, seed: c.seed, environment: c.environment, stats: c.stats,
    rooms: c.rooms,
    map: { edges: [...c.map.edges.entries()], nodeRatios: c.map.nodeRatios },
    notes: c.notes, mapOpen: !!c.mapOpen,
  };
}

function serializeAll() {
  return { version: SAVE_VERSION, clusters: clusterOrder().map(serializeCluster) };
}

const toInt = (v, fallback = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : fallback; };
const toNum = (v, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fallback; };

function cleanCard(card, fallbackTitle) {
  card = card || {};
  return {
    title: String(card.title == null ? (fallbackTitle || '') : card.title),
    desc: String(card.desc || ''),
    lines: (Array.isArray(card.lines) ? card.lines : []).map(l => {
      const line = {
        bullet: BULLET_DISPLAY.hasOwnProperty(l.bullet) ? l.bullet : 'arrow',
        cls: ENC_CLASSES.includes(l.cls) ? l.cls : '',
        text: String(l.text || ''),
      };
      if (l.stat) line.stat = String(l.stat);
      if (l.bulletCycle === 'none') line.bulletCycle = 'none';
      return line;
    }),
  };
}

// Numbers from a file end up in markup, so coerce them before they're drawn.
function cleanSection(s) {
  for (const k of ['d1', 'd2', 'd3', 'sum', 'face']) s[k] = toInt(s[k]);
  s.stat = STATS.includes(s.stat) ? s.stat : '';
  s.encType = ENC_TYPES[s.d3] || ENC_TYPES[1];
  return s;
}

// Turn parsed JSON (version 2) into a live cluster model.
function hydrateCluster(saved) {
  const rooms = (saved.rooms || []).map(node => {
    node.face = toInt(node.face);
    node.roomNum = node.roomNum == null ? null : toInt(node.roomNum);
    node.neighbors = (node.neighbors || []).map(n => toInt(n));
    node.pos = { col: toInt(node.pos && node.pos.col), row: toInt(node.pos && node.pos.row) };
    node.fp = nodeFootprint(node);
    if (node.kind === 'tower') {
      node.floors = (node.floors || []).map(f => { cleanSection(f); f.card = cleanCard(f.card, 'Tower'); return f; });
    } else if (node.kind === 'hall') {
      node.sections = (node.sections || []).map(cleanSection);
      node.card = cleanCard(node.card, 'Hall');
    } else {
      node.kind = 'room';
      cleanSection(node);
      node.card = cleanCard(node.card, node.roomType);
    }
    return node;
  });
  const map = saved.map || {};
  const edges = new Map((Array.isArray(map.edges) ? map.edges : Object.entries(map.edges || {}))
    .map(([k, e]) => [String(k), { i: toInt(e.i), j: toInt(e.j), level: Math.max(0, Math.min(6, toInt(e.level))) }]));
  const nodeRatios = rooms.map((_, i) => {
    const r = (map.nodeRatios || [])[i] || {};
    return { rx: toNum(r.rx, 0.5), ry: toNum(r.ry, 0.5) };
  });
  const notes = saved.notes ? cleanCard(saved.notes) : defaultNotes();
  notes.open = !!(saved.notes && saved.notes.open);
  return {
    name: String(saved.name || ''),
    seed: saved.seed ? normalizeSeed(saved.seed).replace(/[^a-z0-9_-]/g, '') : '',
    environment: saved.environment || 'Standard',
    stats: (saved.stats || []).map(s => ({ stat: STATS.includes(s.stat) ? s.stat : '', dice: (s.dice || []).map(d => toInt(d)), sum: toInt(s.sum) })),
    rooms, map: { edges, nodeRatios }, notes, mapOpen: !!saved.mapOpen,
  };
}

// ── Version-1 files (saved before the model rewrite) ──────────────────────────
// Those saved the old room objects plus a snapshot of each card's text, but not
// stats or titles. Stats are re-labelled the way v1 showed them (STR, DEX, … in
// card order); card text comes from the snapshots.

function migrateV1(saved) {
  const rooms = saved.rooms || [];
  for (const node of rooms) {
    if (node.kind === 'hall') for (const s of node.sections) { if (s.roomFeature == null) s.roomFeature = s.feature; delete s.feature; }
    delete node._detailLines; delete node._floorDetailLines; delete node._tombTags;
  }
  const state = saved.state || {};
  if (Array.isArray(state.neighbors)) rooms.forEach((n, i) => { n.neighbors = state.neighbors[i] || n.neighbors || []; });

  const ordered = [...rooms].sort((a, b) => (a.roomNum || 99) - (b.roomNum || 99));
  let k = 0;
  for (const node of ordered) for (const s of nodeSections(node)) { cleanSection(s); s.stat = STATS[k++ % 6]; }

  const applySnap = (card, snap) => {
    if (!snap) return card;
    if (typeof snap.desc === 'string') card.desc = snap.desc;
    if (Array.isArray(snap.lines)) card.lines = snap.lines;
    return card;
  };
  const snaps = saved.cardSnaps || [];
  rooms.forEach((node, idx) => {
    if (node.kind === 'tower') {
      node.floors.forEach((f, fi) => { f.card = applySnap(sectionCard(f, f.roomType || 'Tower'), ((snaps[idx] || {}).floorSnaps || [])[fi]); });
    } else if (node.kind === 'hall') {
      node.card = applySnap(hallCard(node), snaps[idx]);
    } else {
      node.card = applySnap(sectionCard(node, node.roomType), snaps[idx]);
    }
  });

  let notes = null;
  if (saved.notes) {
    const d = defaultNotes();
    notes = {
      open: !!saved.notes.open,
      desc: saved.notes.desc != null ? saved.notes.desc : d.desc,
      lines: [1, 2, 3, 4, 5, 6].map((n, i) => ({ bullet: 'none', cls: '', text: saved.notes['line' + n] != null ? saved.notes['line' + n] : d.lines[i].text })),
    };
  }

  const sections = rooms.flatMap(nodeSections);
  const stats = STATS.map(stat => sections.find(s => s.stat === stat)).filter(Boolean)
    .map(s => ({ stat: s.stat, dice: [s.d1, s.d2, s.d3], sum: s.sum }));

  return hydrateCluster({
    name: saved.name, seed: '', stats, rooms, notes, mapOpen: saved.mapOpen,
    map: { edges: state.edges || [], nodeRatios: state.nodeRatios || [] },
  });
}

function parseSaveData(data) {
  if (!data || !Array.isArray(data.clusters)) throw new Error('Invalid file');
  if (data.version === SAVE_VERSION) return data.clusters.map(hydrateCluster);
  if (!data.version || data.version === 1) return data.clusters.map(migrateV1);
  throw new Error(`This file was saved by a newer version (${data.version}) of the generator`);
}

// ── Save / load files ─────────────────────────────────────────────────────────

async function saveDungeons() {
  if (!clusterOrder().length) { alert('No dungeons to save!'); return; }
  const json = JSON.stringify(serializeAll(), null, 2);
  const defaultName = `3x5Dungeon-${new Date().toISOString().slice(0, 10)}.json`;

  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: defaultName,
        types: [{ description: '3x5 Dungeon File', accept: { 'application/json': ['.json'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }

  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = defaultName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 0);
}

function loadDungeons(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    let loaded;
    try {
      loaded = parseSaveData(JSON.parse(e.target.result));
    } catch (err) {
      alert('Could not load file: ' + err.message);
      return;
    }
    const onScreen = clusterOrder().length;
    if (onScreen && !confirm(`Loading this file will replace the ${onScreen} dungeon${onScreen === 1 ? '' : 's'} on screen. Continue?`)) return;
    replaceAllClusters(loaded, { dirty: true });
    scheduleAutosave();
  };
  reader.readAsText(file);
}

// ── Autosave ──────────────────────────────────────────────────────────────────

let autosaveTimer = null;

function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(writeAutosave, 400);
}

function writeAutosave() {
  try {
    if (clusterOrder().length) localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(serializeAll()));
    else localStorage.removeItem(AUTOSAVE_KEY);
  } catch (e) {
    console.warn('Autosave failed:', e);
  }
}

function readAutosave() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    return raw ? parseSaveData(JSON.parse(raw)) : [];
  } catch (e) {
    console.warn('Could not restore autosave:', e);
    return [];
  }
}
