// rng.js — seeded dice.
//
// Every roll in a cluster comes from one seeded generator, so the same seed (and
// the same sparks) always gives the same rooms, layout and starting map. That is
// what makes ?seed=… links shareable and bug reports reproducible.

// Short, readable seed: 6 base-36 characters.
function randomSeed() {
  let s = '';
  for (let i = 0; i < 6; i++) s += Math.floor(Math.random() * 36).toString(36);
  return s;
}

// Normalise whatever the user typed into a seed string (trimmed, lower-case).
function normalizeSeed(seed) {
  return String(seed == null ? '' : seed).trim().toLowerCase();
}

// cyrb53-style string hash → 32-bit integer, used to seed mulberry32.
function hashSeed(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  return h1 >>> 0;
}

// makeRng(seed) → { seed, next(), d6(), shuffle(array) }
function makeRng(seed) {
  const s = normalizeSeed(seed) || randomSeed();
  let a = hashSeed(s);
  function next() {
    // mulberry32
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    seed: s,
    next,
    d6() { return Math.floor(next() * 6) + 1; },
    // Unbiased Fisher–Yates shuffle; returns a new array.
    shuffle(arr) {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}
