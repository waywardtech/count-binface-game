/* Count Binface: The Unfair Race to Westminster
   core.js - engine: scaler, input, audio, sprites, draw primitives */
(function () {
  'use strict';
  var CB = (window.CB = window.CB || {});

  /* ---------------------------------------------------------- util ---- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  function approach(v, t, s) { return v < t ? Math.min(v + s, t) : Math.max(v - s, t); }
  CB.util = { clamp: clamp, lerp: lerp, rand: rand, randi: randi, pick: pick, aabb: aabb, approach: approach };

  /* Pounds formatter - every number in this game is sterling. The sign is
     written as an escape so the cabinet reads the same wherever it is served:
     a classic script inherits the document's encoding, and a host that sends
     no charset leaves the browser on windows-1252. */
  var POUND = '\u00A3';
  CB.money = function (n) {
    n = Math.max(0, Math.round(n));
    if (n >= 1000000) {
      var m = n / 1000000;
      return POUND + (m >= 10 ? m.toFixed(2) : m.toFixed(3)) + 'M';
    }
    return POUND + n.toLocaleString('en-GB');
  };
  CB.commas = function (n) { return Math.round(n).toLocaleString('en-GB'); };

  /* ------------------------------------------------------- display ---- */
  var W = 384, H = 224;
  CB.W = W; CB.H = H;

  var Display = {
    canvas: null, ctx: null, scale: 1,
    init: function (canvas) {
      this.canvas = canvas;
      canvas.width = W; canvas.height = H;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.ctx.imageSmoothingEnabled = false;
      this.resize();
      window.addEventListener('resize', this.resize.bind(this));
      window.addEventListener('orientationchange', this.resize.bind(this));
    },
    /* Integer scaling where it fits, fractional below 1x so phones still get
       the whole arena rather than a cropped one. */
    resize: function () {
      var host = this.canvas.parentElement;
      if (!host) return;
      var aw = host.clientWidth, ah = host.clientHeight;
      if (aw <= 0 || ah <= 0) return;
      var s = Math.min(aw / W, ah / H);
      s = s >= 1 ? Math.floor(s) : s;
      this.scale = s;
      this.canvas.style.width = Math.round(W * s) + 'px';
      this.canvas.style.height = Math.round(H * s) + 'px';
    }
  };
  CB.Display = Display;

  /* --------------------------------------------------------- input ---- */
  var KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowDown: 'down', KeyS: 'down',
    ArrowUp: 'jump', KeyW: 'jump',
    Space: 'jump', KeyZ: 'jump',
    KeyX: 'lid', KeyK: 'lid',
    KeyC: 'bridge', KeyL: 'bridge',
    Enter: 'pledge', KeyV: 'pledge',
    KeyP: 'pause', Escape: 'pause',
    KeyM: 'mute'
  };

  var Input = {
    down: {}, pressed: {}, released: {},
    init: function () {
      var self = this;
      window.addEventListener('keydown', function (e) {
        var a = KEYMAP[e.code];
        if (!a) return;
        e.preventDefault();
        if (e.repeat) return;
        self.set(a, true);
      });
      window.addEventListener('keyup', function (e) {
        var a = KEYMAP[e.code];
        if (!a) return;
        e.preventDefault();
        self.set(a, false);
      });
      window.addEventListener('blur', function () { self.down = {}; });
      this.bindTouch();
    },
    set: function (a, v) {
      if (v) {
        if (!this.down[a]) this.pressed[a] = true;
        this.down[a] = true;
      } else {
        if (this.down[a]) this.released[a] = true;
        this.down[a] = false;
      }
    },
    bindTouch: function () {
      var self = this;
      var pads = document.querySelectorAll('[data-act]');
      Array.prototype.forEach.call(pads, function (el) {
        var act = el.getAttribute('data-act');
        var on = function (e) { e.preventDefault(); el.classList.add('on'); self.set(act, true); };
        var off = function (e) { e.preventDefault(); el.classList.remove('on'); self.set(act, false); };
        el.addEventListener('pointerdown', on);
        el.addEventListener('pointerup', off);
        el.addEventListener('pointercancel', off);
        el.addEventListener('pointerleave', off);
        el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      });
    },
    held: function (a) { return !!this.down[a]; },
    hit: function (a) { return !!this.pressed[a]; },
    off: function (a) { return !!this.released[a]; },
    anyHit: function () {
      for (var k in this.pressed) { if (this.pressed[k]) return true; }
      return false;
    },
    endFrame: function () { this.pressed = {}; this.released = {}; }
  };
  CB.Input = Input;

  /* --------------------------------------------------------- audio ---- */
  /* FM-ish two-operator voices over a step sequencer. No samples: a YM2612
     impression built from oscillators, which is all this needs. */
  var Audio = {
    ctx: null, master: null, muted: false, ready: false,
    musGain: null, sfxGain: null,
    track: null, step: 0, nextTime: 0, stepDur: 0.125,

    init: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { return; }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      this.musGain = this.ctx.createGain(); this.musGain.gain.value = 0.42;
      this.musGain.connect(this.master);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.master);
      this.ready = true;
    },
    setMuted: function (m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.55;
    },
    ntof: function (n) { return 440 * Math.pow(2, (n - 69) / 12); },

    /* one pulse / FM voice */
    voice: function (o) {
      if (!this.ready || this.muted) return;
      var c = this.ctx, t = o.when || c.currentTime;
      var dur = o.dur || 0.12;
      var osc = c.createOscillator();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(o.f, t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + dur);
      var g = c.createGain();
      var peak = (o.g == null ? 0.2 : o.g);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + (o.atk || 0.005));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      /* modulator gives the gritty FM edge on bass and stings */
      if (o.fm) {
        var m = c.createOscillator(), mg = c.createGain();
        m.type = 'sine';
        m.frequency.value = o.f * (o.ratio || 2);
        mg.gain.value = o.f * o.fm;
        m.connect(mg); mg.connect(osc.frequency);
        m.start(t); m.stop(t + dur);
      }
      osc.connect(g);
      g.connect(o.bus === 'mus' ? this.musGain : this.sfxGain);
      osc.start(t); osc.stop(t + dur + 0.02);
    },

    noise: function (o) {
      o = o || {};
      if (!this.ready || this.muted) return;
      var c = this.ctx, t = o.when || c.currentTime;
      var dur = o.dur || 0.08;
      var len = Math.max(1, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(); src.buffer = buf;
      var bp = c.createBiquadFilter();
      bp.type = o.filter || 'bandpass';
      bp.frequency.value = o.f || 1400;
      bp.Q.value = o.q || 0.8;
      var g = c.createGain(); g.gain.value = o.g || 0.18;
      src.connect(bp); bp.connect(g);
      g.connect(o.bus === 'mus' ? this.musGain : this.sfxGain);
      src.start(t);
    },

    /* -------- named effects -------- */
    sfx: function (name) {
      if (!this.ready || this.muted) return;
      var t = this.ctx.currentTime;
      var n = this.ntof.bind(this);
      var self = this;
      switch (name) {
        case 'jump': this.voice({ f: 320, f2: 660, dur: 0.1, type: 'square', g: 0.16 }); break;
        case 'land': this.noise({ f: 300, dur: 0.05, g: 0.1, filter: 'lowpass' }); break;
        case 'plank':
          this.voice({ f: 190, f2: 150, dur: 0.06, type: 'triangle', g: 0.14 });
          this.noise({ f: 2600, dur: 0.03, g: 0.06 }); break;
        case 'shield': this.voice({ f: 520, f2: 300, dur: 0.09, type: 'sawtooth', g: 0.12 }); break;
        case 'parry':
          this.voice({ f: 1250, f2: 2100, dur: 0.07, type: 'square', g: 0.2 });
          this.voice({ f: 1870, dur: 0.12, type: 'triangle', g: 0.12, when: t + 0.04 }); break;
        case 'block': this.noise({ f: 900, dur: 0.07, g: 0.14, filter: 'lowpass' }); break;
        case 'coin':
          /* the primary dopamine loop: the sound of money leaving */
          this.voice({ f: n(95), dur: 0.05, type: 'square', g: 0.09 });
          this.voice({ f: n(100), dur: 0.09, type: 'square', g: 0.09, when: t + 0.045 }); break;
        case 'hurt':
          this.voice({ f: 300, f2: 90, dur: 0.22, type: 'sawtooth', g: 0.22, fm: 0.8 });
          this.noise({ f: 500, dur: 0.16, g: 0.12 }); break;
        case 'splash': this.noise({ f: 700, dur: 0.3, g: 0.18, filter: 'lowpass', q: 0.4 }); break;
        case 'pickup':
          [76, 83, 88].forEach(function (p, i) {
            self.voice({ f: n(p), dur: i === 2 ? 0.1 : 0.06, type: 'square', g: 0.16, when: t + i * 0.06 });
          }); break;
        case 'pledge':
          [60, 64, 67, 72].forEach(function (p, i) {
            self.voice({ f: n(p), dur: 0.5, type: 'square', g: 0.17, when: t + i * 0.05, fm: 0.3 });
          }); break;
        case 'stagger': this.voice({ f: 160, f2: 70, dur: 0.4, type: 'triangle', g: 0.2, fm: 1.2 }); break;
        case 'order':
          this.voice({ f: 120, f2: 60, dur: 0.5, type: 'sawtooth', g: 0.3, fm: 1.6 });
          this.noise({ f: 260, dur: 0.3, g: 0.22, filter: 'lowpass' }); break;
        case 'perfect':
          [72, 76, 79, 84].forEach(function (p, i) {
            self.voice({ f: n(p), dur: 0.12, type: 'square', g: 0.15, when: t + i * 0.035 });
          }); break;
        case 'good': this.voice({ f: n(72), dur: 0.1, type: 'square', g: 0.14 }); break;
        case 'miss': this.voice({ f: 180, f2: 110, dur: 0.18, type: 'sawtooth', g: 0.14 }); break;
        case 'select': this.voice({ f: 880, dur: 0.05, type: 'square', g: 0.14 }); break;
        case 'chime':
          /* Westminster quarters, roughly. Title sting. */
          [[64, 0], [67, 0.42], [62, 0.84], [55, 1.26]].forEach(function (p) {
            self.voice({ f: n(p[0]), dur: 1.5, type: 'triangle', g: 0.17, when: t + p[1], fm: 0.12, ratio: 3 });
          }); break;
        case 'tick': this.noise({ f: 3000, dur: 0.02, g: 0.06 }); break;
        case 'defeat':
          [60, 58, 56, 53].forEach(function (p, i) {
            self.voice({ f: n(p), dur: 0.6, type: 'triangle', g: 0.16, when: t + i * 0.28, fm: 0.2 });
          }); break;
      }
    },

    /* -------- sequencer -------- */
    play: function (track) {
      if (this.track === track) return;
      this.track = track; this.step = 0;
      this.nextTime = this.ctx ? this.ctx.currentTime : 0;
      if (track) this.stepDur = 60 / (track.bpm * 4);
    },
    stop: function () { this.track = null; },
    update: function () {
      if (!this.ready || this.muted || !this.track) return;
      var c = this.ctx, tr = this.track;
      if (this.nextTime < c.currentTime) this.nextTime = c.currentTime;
      while (this.nextTime < c.currentTime + 0.12) {
        var s = this.step;
        var lead = tr.lead[s % tr.lead.length];
        var bass = tr.bass[s % tr.bass.length];
        var drum = tr.drum[s % tr.drum.length];
        if (lead) this.voice({ f: this.ntof(lead + (tr.lo || 0)), dur: this.stepDur * (tr.leadLen || 0.9), type: tr.leadType || 'square', g: 0.08, when: this.nextTime, bus: 'mus' });
        if (bass) this.voice({ f: this.ntof(bass + (tr.lo || 0)), dur: this.stepDur * 1.6, type: 'triangle', g: 0.13, when: this.nextTime, bus: 'mus', fm: tr.fm || 0.35, ratio: 1 });
        if (drum === 1) this.noise({ f: 150, dur: 0.09, g: 0.15, filter: 'lowpass', when: this.nextTime, bus: 'mus' });
        else if (drum === 2) this.noise({ f: 2400, dur: 0.045, g: 0.06, when: this.nextTime, bus: 'mus' });
        else if (drum === 3) this.noise({ f: 1100, dur: 0.1, g: 0.1, when: this.nextTime, bus: 'mus' });
        this.step = (s + 1) % 64;
        this.nextTime += this.stepDur;
      }
    }
  };
  CB.Audio = Audio;

  /* ------------------------------------------------------- sprites ---- */
  var spriteCache = {};
  function makeSprite(rows, pal, key) {
    if (key && spriteCache[key]) return spriteCache[key];
    var h = rows.length, w = rows[0].length;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d');
    for (var j = 0; j < h; j++) {
      var row = rows[j];
      for (var i = 0; i < w; i++) {
        var col = pal[row[i]];
        if (!col) continue;
        x.fillStyle = col;
        x.fillRect(i, j, 1, 1);
      }
    }
    var f = document.createElement('canvas');
    f.width = w; f.height = h;
    var fx = f.getContext('2d');
    fx.imageSmoothingEnabled = false;
    fx.translate(w, 0); fx.scale(-1, 1);
    fx.drawImage(c, 0, 0);
    var spr = { c: c, f: f, w: w, h: h };
    if (key) spriteCache[key] = spr;
    return spr;
  }
  CB.makeSprite = makeSprite;

  /* Flat silhouette in one colour, for hit flashes. */
  function tintSprite(spr, colour) {
    var c = document.createElement('canvas');
    c.width = spr.w; c.height = spr.h;
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(spr.c, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = colour;
    x.fillRect(0, 0, spr.w, spr.h);
    var f = document.createElement('canvas');
    f.width = spr.w; f.height = spr.h;
    var fx = f.getContext('2d');
    fx.imageSmoothingEnabled = false;
    fx.translate(spr.w, 0); fx.scale(-1, 1);
    fx.drawImage(c, 0, 0);
    return { c: c, f: f, w: spr.w, h: spr.h };
  }
  CB.tintSprite = tintSprite;

  /* Nearest-neighbour pixel doubling. Keeps the art chunky instead of
     blurring it, which is the point. */
  function scaleSprite(spr, f) {
    var w = spr.w * f, h = spr.h * f;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(spr.c, 0, 0, w, h);
    var fl = document.createElement('canvas');
    fl.width = w; fl.height = h;
    var fx = fl.getContext('2d');
    fx.imageSmoothingEnabled = false;
    fx.translate(w, 0); fx.scale(-1, 1);
    fx.drawImage(c, 0, 0);
    return { c: c, f: fl, w: w, h: h };
  }
  CB.scaleSprite = scaleSprite;

  /* ---------------------------------------------------------- draw ---- */
  var Draw = {
    ctx: null,
    use: function (ctx) { this.ctx = ctx; return this; },
    clear: function (col) {
      var x = this.ctx; x.fillStyle = col; x.fillRect(0, 0, W, H);
    },
    rect: function (x0, y0, w, h, col) {
      var x = this.ctx; x.fillStyle = col;
      x.fillRect(Math.round(x0), Math.round(y0), Math.round(w), Math.round(h));
    },
    frame: function (x0, y0, w, h, col) {
      this.rect(x0, y0, w, 1, col); this.rect(x0, y0 + h - 1, w, 1, col);
      this.rect(x0, y0, 1, h, col); this.rect(x0 + w - 1, y0, 1, h, col);
    },
    circle: function (cx, cy, r, col) {
      var x = this.ctx; x.fillStyle = col;
      x.beginPath(); x.arc(Math.round(cx), Math.round(cy), r, 0, Math.PI * 2); x.fill();
    },
    poly: function (pts, col) {
      var x = this.ctx; x.fillStyle = col;
      x.beginPath();
      x.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
      x.closePath(); x.fill();
    },
    sprite: function (spr, x0, y0, flip) {
      if (!spr) return;
      this.ctx.drawImage(flip ? spr.f : spr.c, Math.round(x0), Math.round(y0));
    },
    /* Press Start 2P at 8px lands on the pixel grid exactly. */
    text: function (s, x0, y0, col, size, align) {
      var x = this.ctx;
      x.font = (size || 8) + 'px "Press Start 2P", "Courier New", monospace';
      x.textAlign = align || 'left';
      x.textBaseline = 'top';
      x.fillStyle = col;
      x.fillText(s, Math.round(x0), Math.round(y0));
      x.textAlign = 'left';
    },
    textShadow: function (s, x0, y0, col, shadow, size, align) {
      this.text(s, x0 + 1, y0 + 1, shadow, size, align);
      this.text(s, x0, y0, col, size, align);
    },
    teletext: function (s, x0, y0, col, size, align) {
      var x = this.ctx;
      x.font = (size || 16) + 'px "VT323", "Courier New", monospace';
      x.textAlign = align || 'left';
      x.textBaseline = 'top';
      x.fillStyle = col;
      x.fillText(s, Math.round(x0), Math.round(y0));
      x.textAlign = 'left';
    },
    measure: function (s, size) {
      var x = this.ctx;
      x.font = (size || 8) + 'px "Press Start 2P", "Courier New", monospace';
      return x.measureText(s).width;
    },
    wrap: function (s, maxW, size) {
      var words = s.split(' '), lines = [], cur = '';
      for (var i = 0; i < words.length; i++) {
        var t = cur ? cur + ' ' + words[i] : words[i];
        if (this.measure(t, size) > maxW && cur) { lines.push(cur); cur = words[i]; }
        else cur = t;
      }
      if (cur) lines.push(cur);
      return lines;
    }
  };
  CB.Draw = Draw;

  /* ---------------------------------------------------- game clock ---- */
  CB.Loop = {
    acc: 0, last: 0, running: false, step: 1 / 60,
    updateFn: null, renderFn: null,
    /* Advance n fixed steps without waiting on rAF. Used when the host
       throttles animation frames, and for stepping through a bug. */
    tick: function (n) {
      for (var i = 0; i < (n || 1); i++) {
        this.updateFn(this.step);
        CB.Input.endFrame();
      }
    },
    start: function (update, render) {
      var self = this;
      this.updateFn = update; this.renderFn = render;
      this.running = true;
      this.last = performance.now();
      function frame(now) {
        if (!self.running) return;
        var dt = (now - self.last) / 1000;
        self.last = now;
        if (dt > 0.25) dt = 0.25;        /* tab was hidden; do not fast-forward */
        self.acc += dt;
        var guard = 0;
        while (self.acc >= self.step && guard < 6) {
          update(self.step);
          CB.Input.endFrame();
          self.acc -= self.step; guard++;
        }
        if (guard >= 6) self.acc = 0;
        CB.Audio.update();
        render();
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }
  };
})();
