const { createCanvas } = require('@napi-rs/canvas');
const fs = require('fs');
const G = require('path').resolve(__dirname, '..');
const E = require(G + '/src/engine.js'), R = require(G + '/src/render.js'), LEVELS = require(G + '/src/levels.js');
const SOL = require(G + '/tools/solutions.json');
// cover: solved level 28 behind the title
function solved(n) { const p = E.parse(LEVELS[n]); let s = p.state; for (const a of SOL[n]) s = E.apply(p.board, s, a); const lit = E.beams(p.board, s).lit; const b = {}; for (const k in lit) b[k] = 1; return { p, s, b }; }
{
  const W = 1280, H = 720, c = createCanvas(W, H), ctx = c.getContext('2d');
  const { p, s, b } = solved(27);
  R.draw(ctx, W, H, { board: p.board, state: s, sel: -1, t: 2, bloom: b, showGhosts: false, pad: 30 });
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(8,12,30,0.75)'); g.addColorStop(0.5, 'rgba(8,12,30,0.35)'); g.addColorStop(1, 'rgba(8,12,30,0.75)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.font = 'bold 110px Georgia, serif'; ctx.shadowColor = 'rgba(255,170,60,0.9)'; ctx.shadowBlur = 36; ctx.fillStyle = '#ffd27a';
  ctx.fillText('Lantern Tide', W / 2, H / 2 + 10); ctx.shadowBlur = 0; ctx.font = '36px sans-serif'; ctx.fillStyle = '#ffe9c7';
  ctx.fillText('Light every lotus before the tide rises.', W / 2, H / 2 + 75);
  fs.writeFileSync(G + '/assets/cover.png', c.toBuffer('image/png'));
}
{
  const S = 512, c = createCanvas(S, S), ctx = c.getContext('2d');
  const board = { w: 1, h: 1, tide: 0, cells: ['.'], flowers: [] };
  R.draw(ctx, S, S, { board, state: { lanterns: [{ x: 0, y: 0, d: 'R' }], moves: 0 }, sel: -1, t: 0.3, showGhosts: false, pad: 40 });
  fs.writeFileSync(G + '/assets/icon.png', c.toBuffer('image/png'));
}
console.log('ok');
