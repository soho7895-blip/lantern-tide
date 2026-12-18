/* Lantern Tide - all sound is synthesized with Web Audio, no files. */
(function (root) {
  'use strict';
  var ctx = null, master = null, muted = false, ambient = null;
  // pentatonic scale for the flower chimes
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function ensure() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(freq, start, dur, type, vol, attack) {
    var c = ensure();
    if (!c) return;
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    var t0 = c.currentTime + (start || 0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + (attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function noise(start, dur, freq, vol) {
    var c = ensure();
    if (!c) return;
    var len = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 1.2;
    var g = c.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(c.currentTime + (start || 0));
  }

  var api = {
    unlock: function () {
      var c = ensure();
      if (c && c.state === 'suspended') c.resume();
      if (c && !ambient) api.startAmbient();
    },
    setMuted: function (m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.7;
    },
    isMuted: function () { return muted; },
    select: function () { tone(880, 0, 0.08, 'triangle', 0.08); },
    turn: function () { tone(330, 0, 0.09, 'square', 0.04); tone(495, 0.03, 0.1, 'triangle', 0.06); },
    slide: function (cells) { noise(0, 0.12 + cells * 0.05, 600, 0.25); },
    bump: function () { tone(140, 0, 0.12, 'sine', 0.12); },
    bloom: function (n) { tone(SCALE[n % SCALE.length], 0, 1.2, 'sine', 0.12, 0.02); tone(SCALE[n % SCALE.length] * 2, 0.01, 0.8, 'sine', 0.03); },
    tide: function () { noise(0, 0.9, 220, 0.35); tone(98, 0, 0.9, 'sine', 0.1, 0.2); },
    win: function () {
      [0, 2, 4, 5, 7].forEach(function (k, i) { tone(SCALE[k], i * 0.11, 1.4, 'sine', 0.13, 0.02); });
    },
    lose: function () { tone(220, 0, 0.5, 'triangle', 0.1); tone(185, 0.2, 0.7, 'triangle', 0.1); },
    startAmbient: function () {
      var c = ensure();
      if (!c || ambient) return;
      ambient = [];
      [130.81, 196.0, 261.63].forEach(function (f, i) {
        var o = c.createOscillator();
        var g = c.createGain();
        var lfo = c.createOscillator();
        var lg = c.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.value = 0.012;
        lfo.frequency.value = 0.05 + i * 0.03;
        lg.gain.value = 0.008;
        lfo.connect(lg);
        lg.connect(g.gain);
        o.connect(g);
        g.connect(master);
        o.start();
        lfo.start();
        ambient.push(o, lfo);
      });
    }
  };
  root.LTAudio = api;
})(this);
