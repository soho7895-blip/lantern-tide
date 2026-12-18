/* Lantern Tide - game screens, input and animation. */
(function () {
  'use strict';
  var E = window.LTEngine, R = window.LTRender, A = window.LTAudio, LEVELS = window.LTLevels;
  var $ = function (id) { return document.getElementById(id); };
  var SAVE_KEY = 'lanterntide.v1';

  var save = { stars: {}, last: 0, muted: false };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* no storage */ }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
  A.setMuted(!!save.muted);

  // ---------- screens ----------
  function show(id) {
    ['title', 'levels', 'game'].forEach(function (s) { $(s).classList.toggle('active', s === id); });
    if (id === 'levels') buildLevelGrid();
  }

  function starsFor(moves, par) { return moves <= par ? 3 : moves <= par + 2 ? 2 : 1; }
  function starText(n) { return '\u2605\u2605\u2605'.slice(0, n) + '\u2606\u2606\u2606'.slice(0, 3 - n); }

  function buildLevelGrid() {
    var g = $('levelGrid');
    g.innerHTML = '';
    var total = 0;
    LEVELS.forEach(function (lv, i) {
      var b = document.createElement('button');
      var st = save.stars[i] || 0;
      total += st;
      if (st) b.className = 'done';
      b.innerHTML = '<span class="n">' + (i + 1) + '</span><span class="s">' + (st ? starText(st) : '&nbsp;') + '</span>';
      b.title = lv.name;
      b.onclick = function () { A.unlock(); startLevel(i); };
      g.appendChild(b);
    });
    $('starTotal').textContent = '\u2605 ' + total + '/' + LEVELS.length * 3;
  }

  // ---------- game state ----------
  var cur = { idx: 0, board: null, state: null, history: [], sel: -1, over: null };
  var fx = { anim: null, water: 0, beamAlpha: 1, bloom: {}, lit: {} };

  function startLevel(i) {
    cur.idx = i;
    save.last = i;
    persist();
    var p = E.parse(LEVELS[i]);
    cur.board = p.board;
    cur.state = p.state;
    cur.history = [];
    cur.over = null;
    cur.sel = firstActive();
    fx.anim = null;
    fx.water = 0;
    fx.beamAlpha = 1;
    fx.bloom = {};
    fx.lit = E.beams(cur.board, cur.state).lit;
    Object.keys(fx.lit).forEach(function (k) { fx.bloom[k] = 1; });
    $('lvNum').textContent = 'Level ' + (i + 1) + ' of ' + LEVELS.length;
    $('lvName').textContent = LEVELS[i].name;
    $('par').textContent = LEVELS[i].par;
    $('hint').textContent = LEVELS[i].hint || '';
    hideOverlay();
    updateHud();
    show('game');
    resize();
  }

  function firstActive() {
    for (var i = 0; i < cur.state.lanterns.length; i++) if (E.canAct(cur.board, cur.state, i)) return i;
    return -1;
  }

  function updateHud() {
    $('moves').textContent = cur.state.moves;
    var box = $('tideBox');
    var n = E.movesUntilRise(cur.board, cur.state.moves);
    box.classList.toggle('hidden', n === null);
    if (n !== null) {
      $('tideIn').textContent = n + (n === 1 ? ' move' : ' moves');
      box.classList.toggle('soon', n === 1);
    }
  }

  function act(action) {
    if (cur.over || fx.anim) return false;
    var before = cur.state;
    var next = E.apply(cur.board, before, action);
    if (!next) { A.bump(); return false; }
    cur.history.push(before);
    var l0 = before.lanterns[action.i], l1 = next.lanterns[action.i];
    var now = performance.now();
    if (action.type === 'slide') {
      var cells = Math.abs(l1.x - l0.x) + Math.abs(l1.y - l0.y);
      fx.anim = { i: action.i, x0: l0.x, y0: l0.y, x1: l1.x, y1: l1.y, a0: R.ANG[l0.d], a1: R.ANG[l1.d],
        t0: now, dur: 70 + cells * 70 };
      A.slide(cells);
    } else {
      var a1 = R.ANG[l0.d] + Math.PI / 2;
      fx.anim = { i: action.i, x0: l0.x, y0: l0.y, x1: l0.x, y1: l0.y, a0: R.ANG[l0.d], a1: a1, t0: now, dur: 150 };
      A.turn();
    }
    fx.beamAlpha = 0;
    var wasWater = E.waterLevel(cur.board, before.moves);
    cur.state = next;
    if (E.waterLevel(cur.board, next.moves) > wasWater) setTimeout(A.tide, fx.anim.dur);
    updateHud();
    return true;
  }

  function afterMove() {
    var st = E.status(cur.board, cur.state);
    // chime for each newly lit flower
    var lit = E.beams(cur.board, cur.state).lit;
    var n = 0;
    Object.keys(lit).forEach(function (k) {
      if (fx.lit[k]) return;
      var note = n++;
      setTimeout(function () { A.bloom(note); }, note * 90);
    });
    fx.lit = lit;
    if (!E.canAct(cur.board, cur.state, cur.sel)) cur.sel = firstActive();
    if (st === 'win') {
      cur.over = 'win';
      var stars = starsFor(cur.state.moves, LEVELS[cur.idx].par);
      if (!save.stars[cur.idx] || stars > save.stars[cur.idx]) save.stars[cur.idx] = stars;
      persist();
      setTimeout(function () {
        A.win();
        var last = cur.idx === LEVELS.length - 1;
        showOverlay('Bloom!', starText(stars),
          'Solved in ' + cur.state.moves + (cur.state.moves === 1 ? ' move' : ' moves') + '. Best possible: ' + LEVELS[cur.idx].par + '.' +
          (last ? ' You lit the whole harbor. Thank you for playing!' : ''),
          'Replay', function () { startLevel(cur.idx); },
          last ? 'Levels' : 'Next', function () { if (last) show('levels'); else startLevel(cur.idx + 1); });
      }, 450);
    } else if (st === 'lose') {
      cur.over = 'lose';
      var why = E.loseReason(cur.board, cur.state) === 'flower'
        ? 'The tide reached a flower.' : 'Every lantern is under water.';
      setTimeout(function () {
        A.lose();
        showOverlay('Washed out', '', why, 'Undo', undo, 'Retry', function () { startLevel(cur.idx); });
      }, 500);
    }
  }

  function undo() {
    if (fx.anim || !cur.history.length) return;
    cur.state = cur.history.pop();
    cur.over = null;
    hideOverlay();
    fx.lit = E.beams(cur.board, cur.state).lit;
    if (cur.sel < 0 || !E.canAct(cur.board, cur.state, cur.sel)) cur.sel = firstActive();
    updateHud();
  }

  function showOverlay(title, stars, text, aLabel, aFn, bLabel, bFn) {
    $('ovTitle').textContent = title;
    $('ovStars').textContent = stars;
    $('ovText').textContent = text;
    $('ovA').textContent = aLabel;
    $('ovA').onclick = aFn;
    $('ovB').textContent = bLabel;
    $('ovB').onclick = bFn;
    $('overlay').classList.remove('hidden');
    $('ovB').focus();
  }
  function hideOverlay() { $('overlay').classList.add('hidden'); }

  // ---------- canvas ----------
  var canvas = $('board'), ctx = canvas.getContext('2d');
  var W = 0, H = 0, dpr = 1, lay = null;
  function resize() {
    var r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = r.width;
    H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    tcanvas.width = Math.round(tcanvas.clientWidth * dpr);
    tcanvas.height = Math.round(tcanvas.clientHeight * dpr);
  }
  window.addEventListener('resize', resize);

  function ease(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }

  function frame(now) {
    requestAnimationFrame(frame);
    try { step(now); } catch (e) { if (window.console) console.error(e); }
  }

  function step(now) {
    var t = now / 1000;
    if ($('game').classList.contains('active') && cur.board) {
      var view = { board: cur.board, state: cur.state, sel: cur.over ? -1 : cur.sel, t: t };
      if (fx.anim) {
        var k = Math.min(1, (now - fx.anim.t0) / fx.anim.dur);
        var e = ease(k);
        view.anim = { i: fx.anim.i, x: fx.anim.x0 + (fx.anim.x1 - fx.anim.x0) * e,
          y: fx.anim.y0 + (fx.anim.y1 - fx.anim.y0) * e, ang: fx.anim.a0 + (fx.anim.a1 - fx.anim.a0) * e };
        if (k >= 1) { fx.anim = null; afterMove(); }
      }
      fx.beamAlpha = fx.anim ? 0 : Math.min(1, fx.beamAlpha + 0.12);
      view.beamAlpha = fx.beamAlpha;
      var target = E.waterLevel(cur.board, cur.state.moves);
      if (!fx.anim) fx.water += (target - fx.water) * 0.08;
      view.water = fx.water;
      var lit = fx.anim ? {} : fx.lit;
      cur.board.flowers.forEach(function (f) {
        var key = f.x + ',' + f.y;
        var b = fx.bloom[key] || 0;
        fx.bloom[key] = b + ((lit[key] ? 1 : 0) - b) * (lit[key] ? 0.12 : 0.2);
      });
      view.bloom = fx.bloom;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lay = R.draw(ctx, W, H, view);
    }
    if ($('title').classList.contains('active')) drawTitle(t);
  }

  // ---------- input ----------
  var drag = null;
  function cellFromEvent(ev) {
    var r = canvas.getBoundingClientRect();
    var px = ev.clientX - r.left, py = ev.clientY - r.top;
    if (!lay) return null;
    return { px: px, py: py, x: Math.floor((px - lay.ox) / lay.cs), y: Math.floor((py - lay.oy) / lay.cs) };
  }
  canvas.addEventListener('pointerdown', function (ev) {
    A.unlock();
    var c = cellFromEvent(ev);
    if (!c) return;
    drag = { c: c, i: E.lanternIndexAt(cur.state, c.x, c.y) };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointerup', function (ev) {
    if (!drag || cur.over) { drag = null; return; }
    var c = cellFromEvent(ev);
    var d = drag;
    drag = null;
    var dx = c.px - d.c.px, dy = c.py - d.c.py;
    var far = Math.max(Math.abs(dx), Math.abs(dy)) > lay.cs * 0.35;
    if (far) {
      var i = d.i >= 0 ? d.i : cur.sel;
      if (i < 0) return;
      var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U');
      cur.sel = i;
      act({ i: i, type: 'slide', dir: dir });
      return;
    }
    if (d.i >= 0) {
      if (d.i === cur.sel) act({ i: d.i, type: 'turn' });
      else if (E.canAct(cur.board, cur.state, d.i)) { cur.sel = d.i; A.select(); }
      else A.bump();
      return;
    }
    // tap on an empty cell: slide the picked lantern toward it if it is in line
    if (cur.sel >= 0) {
      var l = cur.state.lanterns[cur.sel];
      var sdir = null;
      if (c.x === l.x && c.y !== l.y) sdir = c.y < l.y ? 'U' : 'D';
      else if (c.y === l.y && c.x !== l.x) sdir = c.x < l.x ? 'L' : 'R';
      if (sdir) act({ i: cur.sel, type: 'slide', dir: sdir });
    }
  });

  var KEY_DIR = { ArrowUp: 'U', ArrowRight: 'R', ArrowDown: 'D', ArrowLeft: 'L', w: 'U', d: 'R', s: 'D', a: 'L' };
  window.addEventListener('keydown', function (ev) {
    if (!$('game').classList.contains('active')) {
      if ((ev.key === 'Enter' || ev.key === ' ') && $('title').classList.contains('active')) { A.unlock(); startLevel(save.last || 0); }
      return;
    }
    A.unlock();
    if (cur.over === 'win' && (ev.key === 'Enter' || ev.key === ' ')) { $('ovB').click(); ev.preventDefault(); return; }
    var k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
    if (KEY_DIR[k] && cur.sel >= 0) { act({ i: cur.sel, type: 'slide', dir: KEY_DIR[k] }); ev.preventDefault(); }
    else if (k === ' ' || k === 'Enter' || k === 'e') { if (cur.sel >= 0) act({ i: cur.sel, type: 'turn' }); ev.preventDefault(); }
    else if (k === 'Tab' || k === 'q') { cycleSel(); ev.preventDefault(); }
    else if (k === 'z' || k === 'Backspace') { undo(); ev.preventDefault(); }
    else if (k === 'r') startLevel(cur.idx);
    else if (k === 'Escape') show('levels');
    else if (/^[1-9]$/.test(k)) {
      var n = +k - 1;
      if (n < cur.state.lanterns.length && E.canAct(cur.board, cur.state, n)) { cur.sel = n; A.select(); }
    }
  });
  function cycleSel() {
    var n = cur.state.lanterns.length;
    for (var s = 1; s <= n; s++) {
      var j = (cur.sel + s) % n;
      if (E.canAct(cur.board, cur.state, j)) { cur.sel = j; A.select(); return; }
    }
  }

  $('undoBtn').onclick = undo;
  $('restartBtn').onclick = function () { startLevel(cur.idx); };
  $('turnBtn').onclick = function () { if (cur.sel >= 0) act({ i: cur.sel, type: 'turn' }); };
  $('menuBtn').onclick = function () { show('levels'); };
  $('levelsBack').onclick = function () { show(cur.board ? 'game' : 'title'); };
  $('playBtn').onclick = function () { A.unlock(); startLevel(firstUnsolved()); };
  $('levelsBtn').onclick = function () { A.unlock(); show('levels'); };
  function setSoundLabel() { $('soundBtn').style.opacity = A.isMuted() ? 0.35 : 1; }
  $('soundBtn').onclick = function () { A.setMuted(!A.isMuted()); save.muted = A.isMuted(); persist(); setSoundLabel(); };
  setSoundLabel();

  function firstUnsolved() {
    for (var i = 0; i < LEVELS.length; i++) if (!save.stars[i]) return i;
    return save.last || 0;
  }

  // ---------- title backdrop: a level that plays itself ----------
  var tcanvas = $('titleCanvas'), tctx = tcanvas.getContext('2d');
  var demo = E.parse(LEVELS[9]);
  var demoBloom = {};
  Object.keys(E.beams(demo.board, demo.state).lit).forEach(function (k) { demoBloom[k] = 1; });
  function drawTitle(t) {
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var tw = tcanvas.clientWidth, th = tcanvas.clientHeight;
    R.draw(tctx, tw, th, { board: demo.board, state: demo.state, sel: -1, t: t, showGhosts: false,
      bloom: demoBloom, beamAlpha: 0.6 + 0.4 * Math.sin(t * 0.8), pad: 40 });
  }

  resize();
  requestAnimationFrame(frame);
})();
