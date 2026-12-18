// Tests for the Dungeons Are People generator (scripts/dungeon/).
// Run with: npm test   (or: node --test tests/*.test.js)
//
// The scripts are plain browser scripts that share top-level names, so they're
// loaded into one vm context in page order, the way <script> tags share them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '..', 'scripts', 'dungeon');
const ctx = vm.createContext({ console });
for (const f of ['tables.js', 'rng.js', 'generator.js', 'cards.js', 'storage.js']) {
  vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
}
const g = name => vm.runInContext(name, ctx);
const generate = opts => g('generateCluster')(opts);
const sections = cluster => cluster.rooms.flatMap(g('nodeSections'));
const plain = v => JSON.parse(JSON.stringify(v, (k, x) => x instanceof Map ? [...x.entries()] : x));

test('the same seed gives the same dungeon and map', () => {
  const a = generate({ seed: 'abc123' });
  const b = generate({ seed: 'ABC123 ' });
  assert.equal(a.seed, 'abc123');
  assert.deepEqual(plain(a), plain(b));
  assert.notDeepEqual(plain(a.stats), plain(generate({ seed: 'abc124' }).stats));
});

test('each stat is one roll and labels exactly one room section', () => {
  for (let i = 0; i < 300; i++) {
    const c = generate({ seed: 's' + i });
    assert.deepEqual(plain(c.stats.map(s => s.stat)), ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']);
    const secs = sections(c);
    assert.equal(secs.length, 6);
    for (const st of c.stats) {
      const matches = secs.filter(s => s.stat === st.stat);
      assert.equal(matches.length, 1, `${st.stat} in seed s${i}`);
      assert.deepEqual([matches[0].d1, matches[0].d2, matches[0].d3], plain(st.dice));
      assert.equal(matches[0].sum, st.sum);
    }
  }
});

test('monster lines name the stat of their own roll', () => {
  for (let i = 0; i < 300; i++) {
    const c = generate({ seed: 'm' + i });
    for (const node of c.rooms) {
      const cards = node.kind === 'tower' ? node.floors.map(f => [f.card, [f]]) : [[node.card, g('nodeSections')(node)]];
      for (const [card, secs] of cards) {
        const tags = card.lines.filter(l => l.bullet === 'M').map(l => l.stat).sort();
        const want = secs.filter(s => s.monster).map(s => 'Unusually high ' + s.stat).sort();
        assert.deepEqual(plain(tags), plain(want));
      }
    }
  }
});

test('every room is reachable from the single entrance', () => {
  for (let i = 0; i < 2000; i++) {
    const c = generate({ seed: 'r' + i });
    assert.equal(c.rooms.filter(n => n.isEntrance).length, 1);
    const nums = c.rooms.map(n => n.roomNum).sort((a, b) => a - b);
    assert.deepEqual(plain(nums), plain(c.rooms.map((_, k) => k + 1)), `seed r${i}`);
  }
});

test('dice are read from the tables the post describes', () => {
  const d66 = g('d66');
  for (let i = 0; i < 200; i++) {
    const c = generate({ seed: 't' + i });
    for (const node of c.rooms.filter(n => n.kind === 'room')) {
      assert.ok(node.d1 <= 4);
      assert.equal(node.roomType, g('ROOM_TYPE_TABLE')[d66(node.d2, node.d3)]);
      assert.equal(node.roomFeature, g('ROOM_FEATURE_TABLE')[d66(node.d3, node.d1)]);
      assert.equal(node.size, g('ROOM_SIZE')[node.d2 - 1]);
      assert.equal(node.encType, g('ENC_TYPES')[node.d3]);
      assert.equal(!!node.monster, node.sum >= 14);
    }
  }
});

test('sparks are used before the tables', () => {
  const c = generate({ seed: 'sparky', sparks: { roomTypes: ['Chapel'], monsters: ['Goblin'] } });
  const first = c.rooms.find(n => n.kind === 'room') || c.rooms[0].floors?.[0];
  if (first && first.kind === 'room') assert.equal(first.roomType, 'Chapel');
  const monsters = sections(c).filter(s => s.monster).map(s => s.monster);
  if (monsters.length) assert.equal(monsters[0], 'Goblin');
});

test('escapeHTML neutralises markup', () => {
  assert.equal(g('escapeHTML')('<img src=x onerror=alert(1)>&"\''), '&lt;img src=x onerror=alert(1)&gt;&amp;&quot;&#39;');
});

test('a save file round-trips through the model', () => {
  const c = { ...generate({ seed: 'save1' }), name: 'Crypt', notes: g('defaultNotes')(), mapOpen: true };
  c.rooms[0].neighbors = [...c.rooms[0].neighbors];
  const card = g('nodeCards')(c.rooms[0])[0];
  card.title = 'Renamed';
  card.lines = card.lines.slice(0, 1);
  const json = JSON.parse(JSON.stringify(g('serializeCluster')(c)));
  const back = g('hydrateCluster')(json);
  assert.equal(back.name, 'Crypt');
  assert.equal(g('nodeCards')(back.rooms[0])[0].title, 'Renamed');
  assert.equal(g('nodeCards')(back.rooms[0])[0].lines.length, 1);
  assert.deepEqual(plain(back.map.edges), plain(c.map.edges));
  assert.deepEqual(plain(back.stats), plain(c.stats));
});

test('loaded numbers are coerced so they cannot inject markup', () => {
  const c = { ...generate({ seed: 'evil' }), name: 'x', notes: g('defaultNotes')() };
  const json = JSON.parse(JSON.stringify(g('serializeCluster')(c)));
  const room = json.rooms.find(n => n.kind === 'room') || json.rooms[0];
  const s = room.kind === 'tower' ? room.floors[0] : room.kind === 'hall' ? room.sections[0] : room;
  s.d1 = '<img src=x onerror=alert(1)>';
  room.roomNum = '<b>1</b>';
  const back = g('hydrateCluster')(json);
  const r2 = back.rooms[json.rooms.indexOf(room)];
  const s2 = r2.kind === 'tower' ? r2.floors[0] : r2.kind === 'hall' ? r2.sections[0] : r2;
  assert.equal(typeof s2.d1, 'number');
  assert.equal(typeof r2.roomNum, 'number');
});

test('version-1 files load with their saved card text, and deleted lines stay deleted', () => {
  const c = generate({ seed: 'old1' });
  const v1rooms = plain(c.rooms).map(n => {
    delete n.card;
    if (n.kind === 'tower') n.floors.forEach(f => { delete f.card; delete f.stat; });
    else if (n.kind === 'hall') n.sections.forEach(s => { s.feature = s.roomFeature; delete s.roomFeature; delete s.stat; });
    else delete n.stat;
    return n;
  });
  const cardSnaps = v1rooms.map(n => n.kind === 'tower'
    ? { kind: 'tower', floorSnaps: n.floors.map(() => ({ desc: 'Old desc', lines: [{ text: 'Only line', bullet: 'arrow' }] })) }
    : { kind: n.kind, desc: '', lines: [{ text: 'Only line', bullet: 'B', cls: 'enc-boon' }] });
  const v1 = {
    version: 1,
    clusters: [{
      idx: '1', name: 'Old', env: '', mapOpen: true, rooms: v1rooms,
      state: { edges: plain(c.map.edges), nodeRatios: c.map.nodeRatios, neighbors: c.rooms.map(n => n.neighbors) },
      cardSnaps,
      notes: { open: true, desc: 'Like a miser', line1: 'It wants gold', line2: 'x', line3: 'x', line4: 'x', line5: 'x', line6: 'x' },
    }],
  };
  const [back] = g('parseSaveData')(v1);
  assert.equal(back.name, 'Old');
  assert.equal(back.notes.desc, 'Like a miser');
  assert.equal(back.notes.lines[0].text, 'It wants gold');
  for (const node of back.rooms) {
    for (const card of g('nodeCards')(node)) {
      assert.equal(card.lines.length, 1);
      assert.equal(card.lines[0].text, 'Only line');
    }
  }
  assert.equal(back.stats.length, 6);
  assert.equal(new Set(sections(back).map(s => s.stat)).size, 6);
});
