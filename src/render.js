/* Lantern Tide - drawing. Works with a browser canvas or a Node canvas. */
(function (root) {
  'use strict';
  var E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.LTEngine;

  var ANG = { U: -Math.PI / 2, R: 0, D: Math.PI / 2, L: Math.PI };

  function hash(x, y) {
    var h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Board geometry inside a canvas of (W,H) css pixels.
  function layout(board, W, H, pad) {
    pad = pad == null ? 16 : pad;
    var cs = Math.floor(Math.min((W - pad * 2) / board.w, (H - pad * 2) / board.h));
    var bw = cs * board.w, bh = cs * board.h;
    return { cs: cs, ox: Math.floor((W - bw) / 2), oy: Math.floor((H - bh) / 2), bw: bw, bh: bh };
  }

  function drawBackground(ctx, W, H, t) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0d1530');
    g.addColorStop(0.6, '#152248');
    g.addColorStop(1, '#0b2a3a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 60; i++) {
      var sx = hash(i, 7) * W, sy = hash(i, 13) * H * 0.9;
      var tw = 0.35 + 0.35 * Math.sin(t * 1.3 + i * 1.7);
      ctx.fillStyle = 'rgba(255,240,210,' + (tw * 0.6).toFixed(3) + ')';
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
  }

  function drawTiles(ctx, board, L) {
    var cs = L.cs;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    rr(ctx, L.ox - 8, L.oy - 8, L.bw + 16, L.bh + 16, 16);
    ctx.fill();
    for (var y = 0; y < board.h; y++) {
      for (var x = 0; x < board.w; x++) {
        var v = hash(x, y);
        var px = L.ox + x * cs, py = L.oy + y * cs;
        var base = 34 + Math.floor(v * 10);
        ctx.fillStyle = 'rgb(' + (base + 18) + ',' + (base + 30) + ',' + (base + 62) + ')';
        rr(ctx, px + 2, py + 2, cs - 4, cs - 4, cs * 0.14);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        rr(ctx, px + 2, py + 2, cs - 4, (cs - 4) * 0.45, cs * 0.14);
        ctx.fill();
      }
    }
  }

  function drawRock(ctx, px, py, cs, v) {
    var cx = px + cs / 2, cy = py + cs / 2;
    ctx.fillStyle = '#1a2036';
    ctx.beginPath();
    for (var k = 0; k < 9; k++) {
      var a = (k / 9) * Math.PI * 2;
      var r = cs * (0.36 + 0.06 * hash(k, Math.floor(v * 1000)));
      var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.9;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(150,170,210,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx - cs * 0.08, cy - cs * 0.12, cs * 0.18, cs * 0.1, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMirror(ctx, px, py, cs, kind) {
    var cx = px + cs / 2, cy = py + cs / 2, r = cs * 0.34;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(kind === '/' ? -Math.PI / 4 : Math.PI / 4);
    ctx.fillStyle = '#5b6b8c';
    rr(ctx, -r - 3, -cs * 0.09, r * 2 + 6, cs * 0.18, 4);
    ctx.fill();
    var g = ctx.createLinearGradient(-r, 0, r, 0);
    g.addColorStop(0, '#cfe3ff');
    g.addColorStop(0.5, '#ffffff');
    g.addColorStop(1, '#9fb6dd');
    ctx.fillStyle = g;
    rr(ctx, -r, -cs * 0.05, r * 2, cs * 0.1, 3);
    ctx.fill();
    ctx.restore();
  }

  function drawFlower(ctx, px, py, cs, bloom, t) {
    var cx = px + cs / 2, cy = py + cs / 2;
    var petals = 7;
    var open = 0.25 + 0.75 * bloom;
    if (bloom > 0.01) {
      var gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, cs * 0.6);
      gl.addColorStop(0, 'rgba(255,190,220,' + (0.45 * bloom).toFixed(3) + ')');
      gl.addColorStop(1, 'rgba(255,190,220,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(px - cs * 0.2, py - cs * 0.2, cs * 1.4, cs * 1.4);
    }
    // leaves
    ctx.fillStyle = '#2f6b55';
    ctx.beginPath();
    ctx.ellipse(cx, cy + cs * 0.16, cs * 0.34, cs * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    for (var k = 0; k < petals; k++) {
      var a = -Math.PI / 2 + (k - (petals - 1) / 2) * 0.42 * open + Math.sin(t * 2 + k) * 0.02 * bloom;
      ctx.save();
      ctx.translate(cx, cy + cs * 0.12);
      ctx.rotate(a + Math.PI / 2);
      var len = cs * (0.2 + 0.14 * open);
      ctx.fillStyle = bloom > 0.5 ? (k % 2 ? '#ffb3cf' : '#ffd1e2') : (k % 2 ? '#c9879f' : '#d99fb4');
      ctx.beginPath();
      ctx.ellipse(0, -len * 0.55, cs * 0.07 + cs * 0.03 * open, len * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = bloom > 0.5 ? '#ffe58a' : '#9a8a5a';
    ctx.beginPath();
    ctx.arc(cx, cy + cs * 0.05, cs * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLantern(ctx, x, y, ang, cs, L, lit, selected, t, idx) {
    var cx = L.ox + (x + 0.5) * cs, cy = L.oy + (y + 0.5) * cs;
    if (lit) {
      var flick = 0.85 + 0.15 * Math.sin(t * 9 + idx * 2.1) * Math.sin(t * 5.3 + idx);
      var gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, cs * 0.9);
      gl.addColorStop(0, 'rgba(255,200,100,' + (0.5 * flick).toFixed(3) + ')');
      gl.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(cx - cs, cy - cs, cs * 2, cs * 2);
    }
    if (selected) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 + 0.3 * Math.sin(t * 6)).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, cs * 0.46, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    // spout showing the beam direction
    ctx.fillStyle = lit ? '#ffd27a' : '#4a5468';
    ctx.beginPath();
    ctx.moveTo(cs * 0.44, 0);
    ctx.lineTo(cs * 0.22, -cs * 0.13);
    ctx.lineTo(cs * 0.22, cs * 0.13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // body
    var bodyW = cs * 0.42, bodyH = cs * 0.5;
    ctx.fillStyle = lit ? '#7a2e1c' : '#30384a';
    rr(ctx, cx - bodyW * 0.42, cy - bodyH * 0.62, bodyW * 0.84, bodyH * 0.14, 3);
    ctx.fill();
    rr(ctx, cx - bodyW * 0.42, cy + bodyH * 0.48, bodyW * 0.84, bodyH * 0.14, 3);
    ctx.fill();
    var g = ctx.createLinearGradient(cx - bodyW / 2, 0, cx + bodyW / 2, 0);
    if (lit) {
      g.addColorStop(0, '#e0582c');
      g.addColorStop(0.5, '#ffb347');
      g.addColorStop(1, '#d9492a');
    } else {
      g.addColorStop(0, '#3a4256');
      g.addColorStop(0.5, '#59627a');
      g.addColorStop(1, '#353c50');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, bodyW / 2, bodyH * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = lit ? 'rgba(120,40,20,0.6)' : 'rgba(20,25,35,0.6)';
    ctx.lineWidth = 1.2;
    for (var k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.abs(bodyW / 2 * (k * 0.55)), bodyH * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBeams(ctx, segs, L, alpha, t) {
    if (alpha <= 0) return;
    var cs = L.cs;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var widths = [cs * 0.34, cs * 0.18, cs * 0.06];
    var cols = ['rgba(255,170,60,', 'rgba(255,210,120,', 'rgba(255,250,220,'];
    var alp = [0.14, 0.28, 0.9];
    for (var p = 0; p < 3; p++) {
      ctx.strokeStyle = cols[p] + (alp[p] * alpha * (0.9 + 0.1 * Math.sin(t * 7))).toFixed(3) + ')';
      ctx.lineWidth = widths[p];
      for (var i = 0; i < segs.length; i++) {
        var s = segs[i];
        ctx.beginPath();
        ctx.moveTo(L.ox + (s.x1 + 0.5) * cs, L.oy + (s.y1 + 0.5) * cs);
        ctx.lineTo(L.ox + (s.x2 + 0.5) * cs, L.oy + (s.y2 + 0.5) * cs);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawWater(ctx, board, L, level, t) {
    if (level <= 0.001) return;
    var cs = L.cs;
    var top = L.oy + (board.h - level) * cs;
    var bottom = L.oy + L.bh + 8;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(L.ox - 8, bottom);
    for (var x = 0; x <= L.bw + 16; x += 6) {
      var wy = top + Math.sin(x * 0.05 + t * 2.2) * 3 + Math.sin(x * 0.11 - t * 1.4) * 2;
      ctx.lineTo(L.ox - 8 + x, wy);
    }
    ctx.lineTo(L.ox + L.bw + 8, bottom);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, 'rgba(70,190,210,0.55)');
    g.addColorStop(1, 'rgba(20,80,120,0.75)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,250,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var x2 = 0; x2 <= L.bw + 16; x2 += 6) {
      var wy2 = top + Math.sin(x2 * 0.05 + t * 2.2) * 3 + Math.sin(x2 * 0.11 - t * 1.4) * 2;
      if (x2 === 0) ctx.moveTo(L.ox - 8 + x2, wy2); else ctx.lineTo(L.ox - 8 + x2, wy2);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawGhosts(ctx, board, state, sel, L, t) {
    if (sel < 0 || !E.canAct(board, state, sel)) return;
    var cs = L.cs;
    for (var k = 0; k < 4; k++) {
      var d = E.DIRS[k];
      var tg = E.slideTarget(board, state, sel, d);
      if (!tg) continue;
      var cx = L.ox + (tg.x + 0.5) * cs, cy = L.oy + (tg.y + 0.5) * cs;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ANG[d]);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.12 * Math.sin(t * 5)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(cs * 0.18, 0);
      ctx.lineTo(-cs * 0.1, -cs * 0.16);
      ctx.lineTo(-cs * 0.1, cs * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // view: {board, state, sel, t, anim:{i,x,y,ang}|null, water (float rows), beamAlpha, bloom:{key:0..1}}
  function draw(ctx, W, H, view) {
    var board = view.board, state = view.state, t = view.t || 0;
    var L = layout(board, W, H, view.pad);
    if (!(W > 0 && H > 0)) return L;
    drawBackground(ctx, W, H, t);
    if (L.cs < 6) return L;
    drawTiles(ctx, board, L);
    var cs = L.cs;
    for (var y = 0; y < board.h; y++) {
      for (var x = 0; x < board.w; x++) {
        var c = board.cells[y * board.w + x];
        var px = L.ox + x * cs, py = L.oy + y * cs;
        if (c === '#') drawRock(ctx, px, py, cs, hash(x, y));
        else if (c === '/' || c === '\\') drawMirror(ctx, px, py, cs, c);
        else if (c === '*') {
          var b = view.bloom && view.bloom[x + ',' + y];
          drawFlower(ctx, px, py, cs, b || 0, t);
        }
      }
    }
    var bm = E.beams(board, state);
    drawBeams(ctx, bm.segments, L, view.beamAlpha == null ? 1 : view.beamAlpha, t);
    if (view.showGhosts !== false && !view.anim) drawGhosts(ctx, board, state, view.sel, L, t);
    for (var i = 0; i < state.lanterns.length; i++) {
      var l = state.lanterns[i];
      var lx = l.x, ly = l.y, ang = ANG[l.d];
      if (view.anim && view.anim.i === i) { lx = view.anim.x; ly = view.anim.y; ang = view.anim.ang; }
      var lit = !E.isFlooded(board, state.moves, l.y);
      drawLantern(ctx, lx, ly, ang, cs, L, lit, view.sel === i, t, i);
    }
    drawWater(ctx, board, L, view.water == null ? E.waterLevel(board, state.moves) : view.water, t);
    return L;
  }

  var api = { draw: draw, layout: layout, ANG: ANG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LTRender = api;
})(this);
