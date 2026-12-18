// generator.js — turns six 3d6 stat rolls into a cluster of rooms.
//
// Pure logic: no DOM access, all randomness from the seeded rng (rng.js), so it
// runs the same in the browser and in the Node tests (tests/dungeon.test.js).
//
// How the dice are read, following "Dungeons are People":
//   - Each stat (STR … CHA) is one 3d6 roll, and each roll is one room.
//   - Single dice:  d1 → connections (shape: 1 Dead End … 4 Crossroads, 5 Tower, 6 Hall)
//                   d2 → size
//                   d3 → encounter type (Social, Clue, Trap, Obstacle, Obstacle & Boon, Trap & Boon)
//   - Pairs, read as d66:  d2d3 → room type
//                          d3d1 → room feature
//                          d1d2 → interaction / spoor / trap / obstacle / boon, and the monster
//   - The 3d6 sum → the "Something …" descriptor, and a monster on 14+.

// ── Text helpers ─────────────────────────────────────────────────────────────

function escapeHTML(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// fmtContent: bolds the item name up to the first period.
// If no period exists, bolds the whole string and appends one.
function fmtContent(str) {
  if (!str) return '';
  const s = str.trim().replace(/^<b>[^<]*<\/b>\s*(<span[^>]*>\s*<\/span>)?\s*/, '');
  const cap = s.charAt(0).toUpperCase() + s.slice(1);
  const periodIdx = cap.indexOf('.');
  if (periodIdx === -1) return `<b>${cap}.</b> `;
  const boldPart = cap.slice(0, periodIdx + 1);
  const rest = cap.slice(periodIdx + 1).trimStart();
  return rest ? `<b>${boldPart}</b> ${rest}` : `<b>${boldPart}</b> `;
}

// ── Rolling ──────────────────────────────────────────────────────────────────

const d66 = (tens, units) => (tens - 1) * 6 + (units - 1);

function rollStats(rng) {
  return STATS.map(stat => {
    const dice = [rng.d6(), rng.d6(), rng.d6()];
    return { stat, dice, sum: dice[0] + dice[1] + dice[2] };
  });
}

// A spark typed by the user wins over the table; sparks are used up in order.
function sparkOr(list, fallback) {
  return (list && list.length) ? list.shift() : fallback;
}

// One stat roll → one room's worth of results. Rooms, tower floors and hall
// sections all come through here.
function rollSection(roll, sparks, environment) {
  const [d1, d2, d3] = roll.dice;
  const sum = roll.sum;
  const encType = ENC_TYPES[d3];
  const pick = (list, table) => sparkOr(list, table[d66(d1, d2)] || '—');

  let encContent = '', obstacleContent = '', boonContent = '';
  switch (encType.kind) {
    case 'social':      encContent = SOCIAL_TABLE[d66(d1, d2)] || '—'; break;
    case 'clue':        encContent = CLUE_TABLE[d66(d1, d2)] || '—'; break;
    case 'trap':        encContent = pick(sparks.traps, TRAP_TABLE); break;
    case 'obstacle':    encContent = pick(sparks.obstacles, OBSTACLE_TABLE); break;
    case 'opportunity':
      obstacleContent = pick(sparks.obstacles, OBSTACLE_TABLE);
      boonContent     = pick(sparks.boons, BOON_TABLE);
      break;
    case 'trapboon':
      encContent  = pick(sparks.traps, TRAP_TABLE);
      boonContent = pick(sparks.boons, BOON_TABLE);
      break;
  }

  let monster = '';
  if (sum >= 14) {
    const monTable = MONSTER_TABLES[environment] || MONSTER_TABLES['Standard'];
    monster = sparkOr(sparks.monsters, monTable[d66(d1, d2)] || '—');
  }

  return {
    stat: roll.stat, d1, d2, d3, sum, face: d1,
    scoreDesc: SCORE_TABLE[sum] || '',
    size: ROOM_SIZE[d2 - 1],
    encType, encContent, obstacleContent, boonContent, monster,
  };
}

// ── Card content (the model each room card is drawn from) ────────────────────
// A card is { title, desc, lines: [{ bullet, cls, text, stat? }] }. Text is HTML
// limited to <b>/<em>/<br>; user-typed sparks arrive already escaped.

const hasTrap     = s => s.encType.kind === 'trap' || s.encType.kind === 'trapboon';
const hasObstacle = s => s.encType.kind === 'obstacle' || s.encType.kind === 'opportunity';
const hasBoon     = s => s.encType.kind === 'opportunity' || s.encType.kind === 'trapboon';
const obstacleText = s => s.encType.kind === 'opportunity' ? s.obstacleContent : s.encContent;

const featureLine  = s => ({ bullet: 'arrow', cls: '', text: fmtContent(s.roomFeature) });
const trapLine     = s => ({ bullet: 'T', cls: 'enc-trap', text: s.encContent });
const obstacleLine = s => ({ bullet: 'O', cls: 'enc-obstacle', text: fmtContent(obstacleText(s)) });
const monsterLine  = s => ({ bullet: 'M', cls: 'enc-threat', text: fmtContent(s.monster), stat: 'Unusually high ' + s.stat });
const boonLine     = s => ({ bullet: 'B', cls: 'enc-boon', text: fmtContent(s.boonContent) });

function descText(size, scoreDesc, enc, encContent) {
  let text = size ? `Size: <em>${size}</em>.<br>` : '';
  if (scoreDesc) text += ` Something <em>${scoreDesc}</em>.<br>`;
  if (enc && enc.kind === 'social' && encContent) text += ` NPC <em>${encContent}</em>.<br>`;
  else if (enc && enc.kind === 'clue' && encContent) text += ` Spoor: <em>${encContent}</em>.`;
  return text;
}

// Card for a single room or tower floor.
function sectionCard(s, title) {
  const lines = [featureLine(s)];
  if (hasTrap(s) && s.encContent) lines.push(trapLine(s));
  if (hasObstacle(s) && obstacleText(s)) lines.push(obstacleLine(s));
  if (s.monster) lines.push(monsterLine(s));
  if (hasBoon(s) && s.boonContent) lines.push(boonLine(s));
  return { title, desc: descText(s.size, s.scoreDesc, s.encType, s.encContent), lines };
}

// One card for a whole hall, its sections' results grouped by kind.
function hallCard(hall) {
  const ss = hall.sections;
  const lines = [
    ...ss.filter(s => s.roomFeature).map(featureLine),
    ...ss.filter(s => hasObstacle(s) && obstacleText(s)).map(obstacleLine),
    ...ss.filter(s => hasTrap(s) && s.encContent).map(trapLine),
    ...ss.filter(s => s.monster).map(monsterLine),
    ...ss.filter(s => hasBoon(s) && s.boonContent).map(boonLine),
  ];
  return { title: hall.roomType, desc: descText(hall.hallSize, ss[0] ? ss[0].scoreDesc : '', null, ''), lines };
}

// ── Build rooms ──────────────────────────────────────────────────────────────
// Rolls with d1 1–4 are ordinary rooms; every 5 joins one Tower (a floor each)
// and every 6 joins one Hall (a section each).

function buildRooms(stats, sparks, environment) {
  sparks = {
    roomTypes: [], features: [], traps: [], obstacles: [], boons: [], monsters: [],
    ...sparks,
  };
  const rooms = [];
  const regular = stats.filter(r => r.dice[0] <= 4);
  const towerRolls = stats.filter(r => r.dice[0] === 5);
  const hallRolls  = stats.filter(r => r.dice[0] === 6);

  for (const roll of regular) {
    const s = rollSection(roll, sparks, environment);
    s.roomType    = sparkOr(sparks.roomTypes, ROOM_TYPE_TABLE[d66(s.d2, s.d3)] || 'Chamber');
    s.roomFeature = sparkOr(sparks.features, ROOM_FEATURE_TABLE[d66(s.d3, s.d1)] || '—');
    rooms.push({ kind: 'room', ...s, card: sectionCard(s, s.roomType) });
  }

  if (towerRolls.length) {
    const floors = towerRolls.map(roll => {
      const s = rollSection(roll, sparks, environment);
      s.roomType    = sparkOr(sparks.roomTypes, 'Tower');
      s.roomFeature = sparkOr(sparks.features, ROOM_FEATURE_TABLE[d66(s.d3, s.d1)] || '—');
      return s;
    }).sort((a, b) => a.sum - b.sum);
    floors.forEach(f => { f.card = sectionCard(f, f.roomType); });
    rooms.push({ kind: 'tower', face: 5, floors, diceCount: floors.length });
  }

  if (hallRolls.length) {
    const sections = hallRolls.map(roll => {
      const s = rollSection(roll, sparks, environment);
      s.roomFeature = sparkOr(sparks.features, ROOM_FEATURE_TABLE[d66(s.d3, s.d1)] || '—');
      return s;
    });
    const hall = {
      kind: 'hall', face: 6, sections, diceCount: sections.length,
      hallSize: sections.length >= 3 ? 'Far' : 'Double Near',
      roomType: sparkOr(sparks.roomTypes, 'Hall'),
    };
    hall.card = hallCard(hall);
    rooms.push(hall);
  }

  return rooms;
}

// ── Map layout ───────────────────────────────────────────────────────────────

const CELL_W = 280, CELL_H = 168, PAD = 2, MARGIN = 14;

// A room's die face caps its connections (wallet-dungeon logic).
function maxNeighbors(face) { return Math.min(face, 4); }
function nodeFootprint(node) {
  if (node.kind === 'hall') return { cols: Math.min(node.diceCount, 2), rows: 1 };
  return { cols: 1, rows: 1 };
}
function footprintCells(col, row, fp) {
  const cells = [];
  for (let dc = 0; dc < fp.cols; dc++)
    for (let dr = 0; dr < fp.rows; dr++)
      cells.push({ col: col + dc, row: row + dr });
  return cells;
}
function footprintEdgeCells(col, row, fp) {
  const inner = new Set(footprintCells(col, row, fp).map(c => `${c.col},${c.row}`));
  const edge = [], seen = new Set();
  for (let dc = 0; dc < fp.cols; dc++)
    for (let dr = 0; dr < fp.rows; dr++)
      for (const [nc, nr] of [[col+dc-1, row+dr], [col+dc+1, row+dr], [col+dc, row+dr-1], [col+dc, row+dr+1]]) {
        const k = `${nc},${nr}`;
        if (!inner.has(k) && !seen.has(k)) { seen.add(k); edge.push({ col: nc, row: nr }); }
      }
  return edge;
}

function placeNodes(nodes, rng) {
  const n = nodes.length;
  if (n === 0) return [];
  if (n === 1) { nodes[0].pos = { col: 0, row: 0 }; nodes[0].fp = nodeFootprint(nodes[0]); nodes[0].neighbors = []; return nodes; }
  const anchorPos = new Array(n);
  const adj = Array.from({ length: n }, () => new Set());
  const occupied = new Map();

  function placeAt(i, col, row) {
    anchorPos[i] = { col, row };
    for (const c of footprintCells(col, row, nodeFootprint(nodes[i])))
      occupied.set(`${c.col},${c.row}`, i);
  }
  function canPlace(i, col, row) {
    for (const c of footprintCells(col, row, nodeFootprint(nodes[i])))
      if (occupied.has(`${c.col},${c.row}`)) return false;
    return true;
  }
  function registerAdjacency(i) {
    const { col, row } = anchorPos[i];
    for (const ec of footprintEdgeCells(col, row, nodeFootprint(nodes[i]))) {
      const k = `${ec.col},${ec.row}`;
      if (occupied.has(k)) { const j = occupied.get(k); if (j !== i) { adj[i].add(j); adj[j].add(i); } }
    }
  }

  placeAt(0, 0, 0);
  let lastDir = null;

  for (let i = 1; i < n; i++) {
    const fpI = nodeFootprint(nodes[i]);
    const limI = maxNeighbors(nodes[i].face);
    const candidates = [];
    const anchors = rng.shuffle([...Array(i).keys()]);

    for (const j of anchors) {
      if (adj[j].size >= maxNeighbors(nodes[j].face)) continue;
      const fpJ = nodeFootprint(nodes[j]);
      const { col: jc, row: jr } = anchorPos[j];
      for (const ec of rng.shuffle(footprintEdgeCells(jc, jr, fpJ))) {
        for (let dc = 0; dc < fpI.cols; dc++) {
          for (let dr = 0; dr < fpI.rows; dr++) {
            const p = { col: ec.col - dc, row: ec.row - dr };
            if (!canPlace(i, p.col, p.row)) continue;
            const wouldNeighbor = new Set();
            let blocked = false;
            for (const te of footprintEdgeCells(p.col, p.row, fpI)) {
              const k = `${te.col},${te.row}`;
              if (occupied.has(k)) {
                const ni = occupied.get(k);
                wouldNeighbor.add(ni);
                if (adj[ni].size >= maxNeighbors(nodes[ni].face)) { blocked = true; break; }
              }
            }
            if (blocked || wouldNeighbor.size > limI) continue;
            const dir = [
              Math.sign(p.col + fpI.cols / 2 - (jc + fpJ.cols / 2)),
              Math.sign(p.row + fpI.rows / 2 - (jr + fpJ.rows / 2)),
            ];
            let score = rng.next() * 0.8;
            if (lastDir && !(dir[0] === lastDir[0] && dir[1] === lastDir[1])) score += 2.5;
            if (wouldNeighbor.size >= 2) score += 0.6;
            candidates.push({ col: p.col, row: p.row, dir, score });
          }
        }
      }
    }

    if (candidates.length === 0) {
      const prev = anchorPos[i - 1];
      let fc = prev.col + nodeFootprint(nodes[i - 1]).cols;
      const fr = prev.row;
      while (!canPlace(i, fc, fr)) fc++;
      placeAt(i, fc, fr);
    } else {
      candidates.sort((a, b) => b.score - a.score);
      placeAt(i, candidates[0].col, candidates[0].row);
      lastDir = candidates[0].dir;
    }
    registerAdjacency(i);
  }

  // Loop-closing pass: connect touching rooms that still have spare connections.
  for (let i = 0; i < n; i++) {
    const { col, row } = anchorPos[i];
    for (const ec of footprintEdgeCells(col, row, nodeFootprint(nodes[i]))) {
      const k = `${ec.col},${ec.row}`;
      if (!occupied.has(k)) continue;
      const j = occupied.get(k);
      if (j === i || adj[i].has(j)) continue;
      if (adj[i].size < maxNeighbors(nodes[i].face) && adj[j].size < maxNeighbors(nodes[j].face)) {
        adj[i].add(j); adj[j].add(i);
      }
    }
  }

  const minC = Math.min(...anchorPos.map(p => p.col));
  const minR = Math.min(...anchorPos.map(p => p.row));
  for (let i = 0; i < n; i++) {
    nodes[i].pos = { col: anchorPos[i].col - minC, row: anchorPos[i].row - minR };
    nodes[i].fp = nodeFootprint(nodes[i]);
    nodes[i].neighbors = [...adj[i]];
  }
  return nodes;
}

// Entrance = the lowest-sum dead end; rooms are numbered outward from it.
function finalizeRooms(nodes) {
  const terminals = nodes.filter(n => n.neighbors.length <= 1);
  const pool = terminals.length ? terminals : nodes;
  const score = n => n.kind === 'room' ? n.sum : 99;
  const entrance = pool.reduce((a, b) => score(a) < score(b) ? a : b);
  entrance.isEntrance = true;

  const entranceIdx = nodes.indexOf(entrance);
  const queue = [entranceIdx];
  const visited = new Set([entranceIdx]);
  let num = 1;
  while (queue.length) {
    const idx = queue.shift();
    nodes[idx].roomNum = num++;
    for (const j of nodes[idx].neighbors)
      if (!visited.has(j)) { visited.add(j); queue.push(j); }
  }
  return nodes;
}

// Starting map state: door levels from the difference in die faces, and node
// positions (as ratios of the map size) with a little jitter, nudged apart so
// cards don't overlap.
function initMapState(nodes, rng) {
  let maxC = 0, maxR = 0;
  for (const n of nodes) { maxC = Math.max(maxC, n.pos.col + n.fp.cols - 1); maxR = Math.max(maxR, n.pos.row + n.fp.rows - 1); }
  const cols = maxC + 1 + PAD * 2, rows = maxR + 1 + PAD * 2;
  const baseW = cols * CELL_W, totalH = rows * CELL_H;

  const edges = new Map();
  for (let i = 0; i < nodes.length; i++) {
    for (const j of nodes[i].neighbors) {
      const key = `${Math.min(i, j)}-${Math.max(i, j)}`;
      if (edges.has(key)) continue;
      edges.set(key, { i: Math.min(i, j), j: Math.max(i, j), level: Math.min(Math.abs(nodes[i].face - nodes[j].face), 5) });
    }
  }

  const nodeRatios = nodes.map(n => ({
    rx: ((n.pos.col + PAD + n.fp.cols / 2) * CELL_W + (rng.next() - 0.5) * CELL_W * 0.28) / baseW,
    ry: ((n.pos.row + PAD + 0.5) * CELL_H + (rng.next() - 0.5) * CELL_H * 0.28) / totalH,
  }));

  for (let iter = 0; iter < 40; iter++) {
    let moved = false;
    for (let i = 0; i < nodeRatios.length; i++) {
      for (let j = i + 1; j < nodeRatios.length; j++) {
        const minDx = (nodes[i].fp.cols * CELL_W + nodes[j].fp.cols * CELL_W) / 2 + 20;
        const minDy = CELL_H * 1.05;
        const dx = (nodeRatios[j].rx - nodeRatios[i].rx) * baseW;
        const dy = (nodeRatios[j].ry - nodeRatios[i].ry) * totalH;
        const overlapX = minDx - Math.abs(dx), overlapY = minDy - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          const pushX = overlapX < overlapY ? overlapX / 2 : 0;
          const pushY = overlapX < overlapY ? 0 : overlapY / 2;
          const signX = dx >= 0 ? 1 : -1, signY = dy >= 0 ? 1 : -1;
          nodeRatios[i].rx -= pushX * signX / baseW;
          nodeRatios[j].rx += pushX * signX / baseW;
          nodeRatios[i].ry -= pushY * signY / totalH;
          nodeRatios[j].ry += pushY * signY / totalH;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return { edges, nodeRatios };
}

// ── Whole cluster ────────────────────────────────────────────────────────────

function generateCluster({ seed, sparks, environment } = {}) {
  const rng = makeRng(seed);
  const stats = rollStats(rng);
  const rooms = finalizeRooms(placeNodes(buildRooms(stats, sparks || {}, environment || 'Standard'), rng));
  const map = initMapState(rooms, rng);
  return { seed: rng.seed, environment: environment || 'Standard', stats, rooms, map };
}

// Every per-roll section of a node (room → itself, tower → floors, hall → sections).
function nodeSections(node) {
  if (node.kind === 'tower') return node.floors;
  if (node.kind === 'hall') return node.sections;
  return [node];
}
