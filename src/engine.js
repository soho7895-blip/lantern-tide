/* Lantern Tide - game rules. Pure functions, shared by the game and the tools. */
(function (root) {
  'use strict';

  var DIRS = ['U', 'R', 'D', 'L'];
  var DX = { U: 0, R: 1, D: 0, L: -1 };
  var DY = { U: -1, R: 0, D: 1, L: 0 };
  var MIRROR = {
    '/': { R: 'U', U: 'R', L: 'D', D: 'L' },
    '\\': { R: 'D', D: 'R', L: 'U', U: 'L' }
  };

  // Parse a level definition into a static board + initial state.
  // rows: strings, top to bottom.
  //   .  floor        #  rock         *  flower
  //   /  \  mirrors   U R D L  lantern (on floor) facing that way
  function parse(level) {
    var rows = level.grid;
    var h = rows.length;
    var w = rows[0].length;
    var cells = [];
    var flowers = [];
    var lanterns = [];
    for (var y = 0; y < h; y++) {
      if (rows[y].length !== w) throw new Error('ragged row ' + y + ' in ' + level.name);
      for (var x = 0; x < w; x++) {
        var c = rows[y][x];
        if (DIRS.indexOf(c) >= 0) {
          lanterns.push({ x: x, y: y, d: c });
          c = '.';
        }
        if (c === '*') flowers.push({ x: x, y: y });
        if ('.#*/\\'.indexOf(c) < 0) throw new Error('bad cell ' + c + ' in ' + level.name);
        cells.push(c);
      }
    }
    var board = {
      name: level.name,
      w: w,
      h: h,
      tide: level.tide || 0,
      cells: cells,
      flowers: flowers
    };
    return { board: board, state: { lanterns: lanterns, moves: 0 } };
  }

  function cellAt(board, x, y) {
    if (x < 0 || y < 0 || x >= board.w || y >= board.h) return null;
    return board.cells[y * board.w + x];
  }

  // Number of flooded rows, counted from the bottom.
  function waterLevel(board, moves) {
    if (!board.tide) return 0;
    return Math.min(board.h, Math.floor(moves / board.tide));
  }

  function isFlooded(board, moves, y) {
    return y >= board.h - waterLevel(board, moves);
  }

  // Moves left before the tide rises again (null when there is no tide).
  function movesUntilRise(board, moves) {
    if (!board.tide) return null;
    return board.tide - (moves % board.tide);
  }

  function lanternIndexAt(state, x, y) {
    for (var i = 0; i < state.lanterns.length; i++) {
      if (state.lanterns[i].x === x && state.lanterns[i].y === y) return i;
    }
    return -1;
  }

  function canAct(board, state, i) {
    var l = state.lanterns[i];
    return !isFlooded(board, state.moves, l.y);
  }

  // Where a lantern would stop when pushed in a direction (null if it can't move).
  function slideTarget(board, state, i, dir) {
    var l = state.lanterns[i];
    var x = l.x, y = l.y;
    var moved = false;
    for (;;) {
      var nx = x + DX[dir], ny = y + DY[dir];
      var c = cellAt(board, nx, ny);
      if (c !== '.') break; // edge, rock, flower, mirror
      if (isFlooded(board, state.moves, ny)) break;
      if (lanternIndexAt(state, nx, ny) >= 0) break;
      x = nx;
      y = ny;
      moved = true;
    }
    return moved ? { x: x, y: y } : null;
  }

  function cloneState(state) {
    return {
      lanterns: state.lanterns.map(function (l) { return { x: l.x, y: l.y, d: l.d }; }),
      moves: state.moves
    };
  }

  // action: {i, type:'slide', dir} | {i, type:'turn'} (clockwise)
  // Returns the new state, or null if the action isn't allowed.
  function apply(board, state, action) {
    if (!canAct(board, state, action.i)) return null;
    var next = cloneState(state);
    var l = next.lanterns[action.i];
    if (action.type === 'slide') {
      var t = slideTarget(board, state, action.i, action.dir);
      if (!t) return null;
      l.x = t.x;
      l.y = t.y;
    } else if (action.type === 'turn') {
      l.d = DIRS[(DIRS.indexOf(l.d) + 1) % 4];
    } else {
      return null;
    }
    next.moves = state.moves + 1;
    return next;
  }

  // Trace every lit lantern's beam. Returns {segments, lit:Set of "x,y"}.
  // segments: [{x1,y1,x2,y2,lantern}] in cell units, from cell centre to cell centre / edge.
  function beams(board, state) {
    var lit = {};
    var segments = [];
    for (var i = 0; i < state.lanterns.length; i++) {
      var l = state.lanterns[i];
      if (isFlooded(board, state.moves, l.y)) continue;
      var x = l.x, y = l.y, d = l.d;
      var sx = x, sy = y;
      var guard = 0;
      for (;;) {
        if (++guard > 400) break;
        var nx = x + DX[d], ny = y + DY[d];
        var c = cellAt(board, nx, ny);
        var blocked = c === null || c === '#' || isFlooded(board, state.moves, ny) ||
          lanternIndexAt(state, nx, ny) >= 0;
        if (blocked) {
          // stop at the edge of the current cell
          segments.push({ x1: sx, y1: sy, x2: x + DX[d] * 0.5, y2: y + DY[d] * 0.5, lantern: i });
          break;
        }
        x = nx;
        y = ny;
        if (c === '*') lit[x + ',' + y] = true;
        if (c === '/' || c === '\\') {
          segments.push({ x1: sx, y1: sy, x2: x, y2: y, lantern: i });
          sx = x;
          sy = y;
          d = MIRROR[c][d];
        }
      }
    }
    return { segments: segments, lit: lit };
  }

  // 'win' | 'lose' | 'play'
  function status(board, state) {
    var b = beams(board, state);
    var allLit = true;
    for (var k = 0; k < board.flowers.length; k++) {
      var f = board.flowers[k];
      if (isFlooded(board, state.moves, f.y)) return 'lose';
      if (!b.lit[f.x + ',' + f.y]) allLit = false;
    }
    if (allLit) return 'win';
    for (var i = 0; i < state.lanterns.length; i++) {
      if (!isFlooded(board, state.moves, state.lanterns[i].y)) return 'play';
    }
    return 'lose'; // every lantern is under water
  }

  // Why the game is lost: 'flower' | 'lanterns' | null
  function loseReason(board, state) {
    for (var k = 0; k < board.flowers.length; k++) {
      if (isFlooded(board, state.moves, board.flowers[k].y)) return 'flower';
    }
    return status(board, state) === 'lose' ? 'lanterns' : null;
  }

  // Last move count that still leaves every flower dry.
  function deadline(board) {
    if (!board.tide) return Infinity;
    var lowest = 0;
    board.flowers.forEach(function (f) { if (f.y > lowest) lowest = f.y; });
    return board.tide * (board.h - lowest) - 1;
  }

  function allActions(board, state) {
    var out = [];
    for (var i = 0; i < state.lanterns.length; i++) {
      if (!canAct(board, state, i)) continue;
      out.push({ i: i, type: 'turn' });
      for (var k = 0; k < 4; k++) {
        if (slideTarget(board, state, i, DIRS[k])) out.push({ i: i, type: 'slide', dir: DIRS[k] });
      }
    }
    return out;
  }

  function stateKey(board, state) {
    var parts = state.lanterns.map(function (l) { return l.x + '.' + l.y + l.d; });
    parts.sort();
    return parts.join('|') + (board.tide ? '@' + state.moves : '');
  }

  // Breadth-first search for a shortest solution.
  // Returns {length, path:[actions], explored, solutions:number of shortest solutions (capped)}
  function solve(board, start, opts) {
    opts = opts || {};
    var maxDepth = Math.min(opts.maxDepth || 30, deadline(board));
    var maxStates = opts.maxStates || 400000;
    if (status(board, start) === 'win') return { length: 0, path: [], explored: 1, solutions: 1 };
    var frontier = [{ s: start, path: [] }];
    var seen = {};
    seen[stateKey(board, start)] = true;
    var explored = 1;
    for (var depth = 1; depth <= maxDepth; depth++) {
      var next = [];
      var found = null;
      var count = 0;
      for (var f = 0; f < frontier.length; f++) {
        var node = frontier[f];
        var acts = allActions(board, node.s);
        for (var a = 0; a < acts.length; a++) {
          var ns = apply(board, node.s, acts[a]);
          if (!ns) continue;
          var st = status(board, ns);
          if (st === 'lose') continue;
          var key = stateKey(board, ns);
          if (st === 'win') {
            count++;
            if (!found) found = node.path.concat([acts[a]]);
            continue;
          }
          if (seen[key]) continue;
          seen[key] = true;
          explored++;
          if (explored > maxStates) return { length: -1, path: null, explored: explored, solutions: 0, capped: true };
          next.push({ s: ns, path: node.path.concat([acts[a]]) });
        }
      }
      if (found) return { length: depth, path: found, explored: explored, solutions: count };
      frontier = next;
      if (!frontier.length) break;
    }
    return { length: -1, path: null, explored: explored, solutions: 0 };
  }

  var api = {
    DIRS: DIRS, DX: DX, DY: DY,
    parse: parse, cellAt: cellAt, waterLevel: waterLevel, isFlooded: isFlooded,
    movesUntilRise: movesUntilRise, lanternIndexAt: lanternIndexAt, canAct: canAct,
    slideTarget: slideTarget, apply: apply, beams: beams, status: status, loseReason: loseReason,
    deadline: deadline, allActions: allActions, solve: solve, cloneState: cloneState
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LTEngine = api;
})(this);
