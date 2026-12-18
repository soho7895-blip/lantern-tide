// Renders a gameplay video of Lantern Tide (frames + synthesized audio) with ffmpeg.
const { createCanvas } = require('@napi-rs/canvas');
const { spawn } = require('child_process');
const fs = require('fs');
const G = require('path').resolve(__dirname, '..');
const E = require(G + '/src/engine.js');
const R = require(G + '/src/render.js');
const LEVELS = require(G + '/src/levels.js');
const SOL = require(G + '/tools/solutions.json');
const OUT = process.argv[2] || 'lantern-tide-gameplay.mp4';

const W = 1280, H = 720, FPS = 30, SR = 44100;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
const events = []; // {t, kind, arg}

const SHOW = [0, 1, 3, 4, 12, 20, 29];
const BOARD_W = 780;

function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }

const frames = [];
let T = 0;
function emit(draw) { frames.push(draw); T += 1 / FPS; }

function wrap(txt, maxW) {
  const words = txt.split(' '), out = [];
  let line = '';
  for (const w of words) {
    const tryLine = line ? line + ' ' + w : w;
    if (ctx.measureText(tryLine).width > maxW && line) { out.push(line); line = w; } else line = tryLine;
  }
  if (line) out.push(line);
  return out;
}
function textPanel(lines) {
  ctx.save();
  ctx.textAlign = 'left';
  let y = 150;
  for (const [txt, font, color] of lines) {
    const size = parseInt(font.match(/(\d+)px/)[1], 10);
    ctx.font = font;
    ctx.fillStyle = color;
    for (const part of wrap(txt, W - BOARD_W - 50)) {
      y += size * 1.35;
      ctx.fillText(part, BOARD_W + 20, y);
    }
    y += size * 0.3;
  }
  ctx.restore();
  return y;
}
function star(cx, cy, r, color) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function titleCard(seconds, big, small, bgLevel) {
  const p = E.parse(LEVELS[bgLevel]);
  const lit = E.beams(p.board, p.state).lit;
  const bloom = {};
  for (const k in lit) bloom[k] = 1;
  const n = Math.round(seconds * FPS);
  for (let f = 0; f < n; f++) {
    const t = T;
    const a = Math.min(1, f / 12, (n - f) / 12);
    emit(() => {
      R.draw(ctx, W, H, { board: p.board, state: p.state, sel: -1, t, bloom, showGhosts: false, pad: 60,
        beamAlpha: 0.6 + 0.4 * Math.sin(t) });
      ctx.fillStyle = 'rgba(8,12,30,0.6)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = 'bold 92px Georgia, serif';
      ctx.shadowColor = 'rgba(255,170,60,0.8)';
      ctx.shadowBlur = 30;
      ctx.fillStyle = '#ffd27a';
      ctx.fillText(big, W / 2, H / 2 - 10);
      ctx.shadowBlur = 0;
      ctx.font = '34px sans-serif';
      ctx.fillStyle = '#ffe9c7';
      ctx.fillText(small, W / 2, H / 2 + 60);
      ctx.globalAlpha = 1;
    });
  }
}

function playLevel(n) {
  const p = E.parse(LEVELS[n]);
  const board = p.board;
  let state = p.state;
  const lv = LEVELS[n];
  const fx = { water: 0, beamAlpha: 1, bloom: {}, lit: E.beams(board, state).lit };
  for (const k in fx.lit) fx.bloom[k] = 1;
  let sel = 0;
  let anim = null;
  let banner = 0;

  function frameView(t) {
    const target = E.waterLevel(board, state.moves);
    if (!anim) fx.water += (target - fx.water) * 0.12;
    fx.beamAlpha = anim ? 0 : Math.min(1, fx.beamAlpha + 0.15);
    const lit = anim ? {} : fx.lit;
    for (const f of board.flowers) {
      const key = f.x + ',' + f.y;
      const b = fx.bloom[key] || 0;
      fx.bloom[key] = b + ((lit[key] ? 1 : 0) - b) * (lit[key] ? 0.16 : 0.25);
    }
    const v = { board, state, sel, t, water: fx.water, beamAlpha: fx.beamAlpha, bloom: { ...fx.bloom }, pad: 40 };
    if (anim) v.anim = anim.view;
    const moves = state.moves;
    const rise = E.movesUntilRise(board, moves);
    const bannerNow = banner;
    return () => {
      ctx.fillStyle = '#0d1530';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      R.draw(ctx, BOARD_W, H, v);
      ctx.restore();
      // right panel background continues the sky
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0d1530'); g.addColorStop(0.6, '#152248'); g.addColorStop(1, '#0b2a3a');
      ctx.fillStyle = g;
      ctx.fillRect(BOARD_W, 0, W - BOARD_W, H);
      const lines = [
        ['LEVEL ' + (n + 1) + ' OF ' + LEVELS.length, '22px sans-serif', '#c9b9a0'],
        [lv.name, 'bold 46px Georgia, serif', '#ffd27a'],
        ['Moves ' + moves + '   Best ' + lv.par, '28px sans-serif', '#ffffff']
      ];
      if (rise !== null) lines.push(['Tide rises in ' + rise, '28px sans-serif', rise === 1 ? '#ff9f9f' : '#8fe3ef']);
      if (lv.hint) lines.push([lv.hint.replace(/ \(or tap an arrow\)/, ''), '22px sans-serif', '#ffe9c7']);
      const y = textPanel(lines);
      if (bannerNow > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, bannerNow);
        ctx.textAlign = 'left';
        ctx.font = 'bold 64px Georgia, serif';
        ctx.shadowColor = 'rgba(255,190,220,0.9)';
        ctx.shadowBlur = 30;
        ctx.fillStyle = '#ffd1e2';
        ctx.fillText('Bloom!', BOARD_W + 20, y + 80);
        ctx.shadowBlur = 0;
        for (let k = 0; k < 3; k++) star(BOARD_W + 48 + k * 62, y + 135, 26, '#ffd27a');
        ctx.restore();
      }
    };
  }
  function hold(sec) { const k = Math.round(sec * FPS); for (let i = 0; i < k; i++) emit(frameView(T)); }

  hold(1.0);
  for (const a of SOL[n]) {
    if (sel !== a.i) { sel = a.i; events.push({ t: T, kind: 'select' }); hold(0.3); }
    const before = state;
    const next = E.apply(board, before, a);
    const l0 = before.lanterns[a.i], l1 = next.lanterns[a.i];
    const cells = Math.abs(l1.x - l0.x) + Math.abs(l1.y - l0.y);
    const dur = a.type === 'slide' ? 0.08 + cells * 0.08 : 0.18;
    const a0 = R.ANG[l0.d], a1 = a.type === 'turn' ? a0 + Math.PI / 2 : a0;
    events.push({ t: T, kind: a.type, arg: cells });
    const waterBefore = E.waterLevel(board, before.moves);
    state = next;
    if (E.waterLevel(board, next.moves) > waterBefore) events.push({ t: T + dur, kind: 'tide' });
    const k = Math.max(2, Math.round(dur * FPS));
    for (let i = 1; i <= k; i++) {
      const e = ease(i / k);
      anim = { view: { i: a.i, x: l0.x + (l1.x - l0.x) * e, y: l0.y + (l1.y - l0.y) * e, ang: a0 + (a1 - a0) * e } };
      emit(frameView(T));
    }
    anim = null;
    const lit = E.beams(board, state).lit;
    let c = 0;
    for (const key in lit) if (!fx.lit[key]) events.push({ t: T + 0.05 + c * 0.09, kind: 'bloom', arg: c++ });
    fx.lit = lit;
    hold(0.45);
  }
  events.push({ t: T + 0.2, kind: 'win' });
  sel = -1;
  for (let i = 0; i < Math.round(1.8 * FPS); i++) { banner = Math.min(1, i / 8); emit(frameView(T)); }
}

titleCard(3.2, 'Lantern Tide', 'Light every lotus before the tide rises.', 9);
for (const n of SHOW) playLevel(n);
titleCard(4, 'Lantern Tide', '30 puzzles \u00b7 plays in any browser \u00b7 no download', 27);

const duration = T;
console.log('frames', frames.length, 'seconds', duration.toFixed(1), 'events', events.length);

// ---------- audio ----------
const N = Math.ceil(duration * SR) + SR;
const L = new Float32Array(N);
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
let rs = 7;
const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647 * 2 - 1; };
function tone(t0, f, dur, vol, type, att) {
  att = att || 0.01;
  const s0 = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n && s0 + i < N; i++) {
    const tt = i / SR;
    const env = tt < att ? tt / att : Math.exp(-(tt - att) * 4.5 / dur);
    let w = Math.sin(2 * Math.PI * f * tt);
    if (type === 'tri') w = 2 / Math.PI * Math.asin(w);
    L[s0 + i] += w * env * vol;
  }
}
function noise(t0, dur, vol, smooth) {
  const s0 = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  let y = 0;
  for (let i = 0; i < n && s0 + i < N; i++) {
    y += (rnd() - y) * smooth;
    const env = Math.sin(Math.PI * i / n);
    L[s0 + i] += y * env * vol;
  }
}
// ambient pad
for (const [f, v] of [[130.81, 0.025], [196.0, 0.02], [261.63, 0.015]]) {
  for (let i = 0; i < N; i++) {
    const tt = i / SR;
    L[i] += Math.sin(2 * Math.PI * f * tt) * v * (0.6 + 0.4 * Math.sin(tt * 0.4 + f));
  }
}
for (const ev of events) {
  if (ev.kind === 'select') tone(ev.t, 880, 0.08, 0.06, 'tri');
  if (ev.kind === 'turn') { tone(ev.t, 330, 0.1, 0.05, 'tri'); tone(ev.t + 0.03, 495, 0.1, 0.06, 'tri'); }
  if (ev.kind === 'slide') noise(ev.t, 0.12 + ev.arg * 0.06, 0.25, 0.25);
  if (ev.kind === 'bloom') { tone(ev.t, SCALE[ev.arg % 8], 1.2, 0.12, 'sine', 0.02); tone(ev.t, SCALE[ev.arg % 8] * 2, 0.8, 0.03); }
  if (ev.kind === 'tide') { noise(ev.t, 0.9, 0.35, 0.04); tone(ev.t, 98, 0.9, 0.1, 'sine', 0.2); }
  if (ev.kind === 'win') [0, 2, 4, 5, 7].forEach((k, i) => tone(ev.t + i * 0.11, SCALE[k], 1.4, 0.11, 'sine', 0.02));
}
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]));
const gain = 0.85 / Math.max(peak, 0.01);
const wav = Buffer.alloc(44 + N * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + N * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(SR, 24);
wav.writeUInt32LE(SR * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
wav.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * gain * 32767))), 44 + i * 2);
fs.writeFileSync(require('os').tmpdir() + '/lt-audio.wav', wav);

// ---------- video ----------
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', W + 'x' + H, '-r', String(FPS),
  '-i', '-', '-i', require('os').tmpdir() + '/lt-audio.wav', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium',
  '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
(async () => {
  for (let i = 0; i < frames.length; i++) {
    frames[i]();
    const buf = Buffer.from(ctx.getImageData(0, 0, W, H).data.buffer);
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i === 150) fs.writeFileSync('' + require('os').tmpdir() + '/vframe.png', canvas.toBuffer('image/png'));
    if (i === Math.floor(frames.length * 0.8)) fs.writeFileSync('' + require('os').tmpdir() + '/vframe2.png', canvas.toBuffer('image/png'));
  }
  ff.stdin.end();
  ff.on('close', code => console.log('ffmpeg exit', code, OUT));
})();
