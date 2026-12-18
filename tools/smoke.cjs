const { JSDOM } = require('jsdom');
const { createCanvas } = require('@napi-rs/canvas');
const fs = require('fs');
const G = require('path').resolve(__dirname, '..');
const html = fs.readFileSync(G + '/index.html', 'utf8').replace(/<script src="([^"]+)"><\/script>/g, (m, src) => `<script>${fs.readFileSync(G + '/' + src, 'utf8')}</script>`);
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(win) {
    win.HTMLCanvasElement.prototype.getContext = function () { if (!this._c) this._c = createCanvas(400, 500); return this._c.getContext('2d'); };
    win.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, width: 400, height: 500, right: 400, bottom: 500 }; };
    win.HTMLElement.prototype.setPointerCapture = function () {};
    win.addEventListener('error', e => errors.push(e.message));
    win.performance.now = () => win.__t || 0;
    let q = [];
    win.requestAnimationFrame = f => q.push(f);
    win.__step = (ms) => { win.__t = (win.__t || 0) + ms; const qq = q; q = []; qq.forEach(f => { try { f(win.__t); } catch (e) { errors.push(e.stack); } }); };
  } });
const w = dom.window, d = w.document;
const run = (n, ms) => { for (let i = 0; i < n; i++) w.__step(ms || 16); };
const key = k => d.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true }));
run(5);
d.getElementById('playBtn').click(); run(5);
console.log('screen game?', d.getElementById('game').classList.contains('active'), d.getElementById('lvName').textContent);
const SOL = require(G + '/tools/solutions.json');
const LEVELS = require(G + '/src/levels.js');
let wins = 0;
(async () => {
for (let n = 0; n < LEVELS.length; n++) {
  // pick level via level grid
  d.getElementById('menuBtn').click(); run(2);
  d.querySelectorAll('#levelGrid button')[n].click(); run(3);
  for (const a of SOL[n]) {
    // select lantern a.i with number key, then act
    key(String(a.i + 1));
    if (a.type === 'turn') key(' '); else key({U:'ArrowUp',R:'ArrowRight',D:'ArrowDown',L:'ArrowLeft'}[a.dir]);
    run(40, 16);
  }
  run(60, 16);
  await new Promise(r => setTimeout(r, 600));
  const ov = d.getElementById('overlay');
  const t = d.getElementById('ovTitle').textContent;
  if (!ov.classList.contains('hidden') && t === 'Bloom!') wins++; else console.log('level', n + 1, 'not won:', t, d.getElementById('moves').textContent);
}
console.log('wins', wins, '/', LEVELS.length, 'errors', errors.length, errors.slice(0, 3));
})();
