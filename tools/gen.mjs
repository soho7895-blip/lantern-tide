// Level generator: makes random boards, solves them, keeps the interesting ones.
// usage: node tools/gen.mjs <tier> <tries> <seed>
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js');

const tier = process.argv[2] || 'A';
const tries = +(process.argv[3] || 2000);
let seed = +(process.argv[4] || 1);
function rnd() { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }

const TIERS = {
  A0: { w: [5, 5], h: [5, 6], lan: [1, 1], flo: [2, 2], rock: [0.1, 0.2], mir: [0, 0], tide: 0, L: [3, 4] },
  A1: { w: [5, 6], h: [5, 6], lan: [1, 2], flo: [2, 3], rock: [0.1, 0.2], mir: [0, 0], tide: 0, L: [4, 5] },
  B0: { w: [5, 6], h: [5, 6], lan: [1, 1], flo: [2, 2], rock: [0.08, 0.18], mir: [1, 2], tide: 0, L: [3, 5] },
  A: { w: [5, 6], h: [5, 6], lan: [1, 2], flo: [2, 3], rock: [0.1, 0.22], mir: [0, 0], tide: 0, L: [4, 7] },
  B: { w: [5, 6], h: [5, 6], lan: [1, 2], flo: [2, 3], rock: [0.08, 0.18], mir: [1, 2], tide: 0, L: [5, 8] },
  C: { w: [5, 6], h: [6, 7], lan: [2, 2], flo: [2, 3], rock: [0.08, 0.18], mir: [0, 1], tide: [2, 4], L: [5, 9] },
  D: { w: [6, 7], h: [6, 7], lan: [2, 3], flo: [3, 4], rock: [0.08, 0.16], mir: [1, 3], tide: [0, 4], L: [8, 13] },
  E: { w: [6, 7], h: [7, 7], lan: [2, 3], flo: [3, 4], rock: [0.08, 0.16], mir: [1, 3], tide: [3, 4], L: [9, 14] }
};
const T = TIERS[tier];

function makeBoard() {
  const w = ri(T.w[0], T.w[1]), h = ri(T.h[0], T.h[1]);
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  const free = () => {
    for (let k = 0; k < 200; k++) {
      const x = ri(0, w - 1), y = ri(0, h - 1);
      if (g[y][x] === '.') return [x, y];
    }
    return null;
  };
  const pr = T.rock[0] + rnd() * (T.rock[1] - T.rock[0]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rnd() < pr) g[y][x] = '#';
  const nm = ri(T.mir[0], T.mir[1]);
  for (let k = 0; k < nm; k++) { const p = free(); if (p) g[p[1]][p[0]] = pick(['/', '\\']); }
  let tide = 0;
  if (Array.isArray(T.tide)) tide = ri(T.tide[0], T.tide[1]);
  const nf = ri(T.flo[0], T.flo[1]);
  for (let k = 0; k < nf; k++) {
    let p = null;
    for (let t = 0; t < 50; t++) {
      p = free();
      if (!p) break;
      if (!tide || p[1] <= Math.floor(h / 2)) break; // flowers stay high when the tide comes
    }
    if (p) g[p[1]][p[0]] = '*';
  }
  const nl = ri(T.lan[0], T.lan[1]);
  for (let k = 0; k < nl; k++) {
    let p = null;
    for (let t = 0; t < 50; t++) {
      p = free();
      if (!p) break;
      if (!tide || p[1] >= h - 2 || k > 0) break; // first lantern starts low on tide boards
    }
    if (p) g[p[1]][p[0]] = pick(['U', 'R', 'D', 'L']);
  }
  return { name: 'gen', tide, grid: g.map(r => r.join('')) };
}

function lanternsUsed(path, n) {
  const used = new Set(path.map(a => a.i));
  return used.size === n;
}

const out = [];
const seenGrids = new Set();
for (let t = 0; t < tries; t++) {
  const lvl = makeBoard();
  const key = lvl.grid.join('/');
  if (seenGrids.has(key)) continue;
  seenGrids.add(key);
  let p;
  try { p = E.parse(lvl); } catch (e) { continue; }
  if (p.board.flowers.length < T.flo[0] || p.state.lanterns.length < T.lan[0]) continue;
  if (E.status(p.board, p.state) !== 'play') continue;
  const r = E.solve(p.board, p.state, { maxDepth: T.L[1], maxStates: 80000 });
  if (r.length < T.L[0]) continue;
  if (!lanternsUsed(r.path, p.state.lanterns.length)) continue;
  const kinds = new Set(r.path.map(a => a.type));
  if (kinds.size < 2) continue; // needs both turning and sliding
  let tideTight = 0;
  if (lvl.tide) {
    const dl = E.deadline(p.board);
    tideTight = dl - r.length;
    if (tideTight > 2) continue;
    // the tide must change the answer: without it there is a shorter way, or more ways
    const free = E.parse({ ...lvl, tide: 0 });
    const r0 = E.solve(free.board, free.state, { maxDepth: r.length, maxStates: 80000 });
    if (r0.length === r.length && r0.solutions <= r.solutions) continue;
  }
  const score = r.length * 2 + Math.log(r.explored + 1) - 2 * Math.log(r.solutions + 1) - tideTight;
  out.push({ score: +score.toFixed(2), L: r.length, sols: r.solutions, explored: r.explored, level: lvl });
}
out.sort((a, b) => b.score - a.score);
console.log(JSON.stringify(out.slice(0, 300), null, 0));
