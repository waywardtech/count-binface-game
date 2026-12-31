/* Count Binface: The Unfair Race to Westminster
   audit.js - the browser counterpart to spectrum/verify.py

   The Spectrum build is checked by running the whole machine and asserting on
   what comes out of it. This does the same for the cabinet: it stops the real
   clock, steps the game a frame at a time through every scene, records every
   primitive the renderer puts on the canvas, and checks the invariants after
   each frame. It found three bugs the first time it was run - a missing
   charset that turned every pound sign into mojibake, a missing viewport that
   gave phones a 980px layout, and an UP button wired to an action no part of
   the game ever read.

   Open audit.html. Nothing here is loaded by the game itself. */
(function () {
  'use strict';
  var CB = window.CB;
  var D = CB.Draw, In = CB.Input, G = CB.Game, P = CB.P;
  var W = CB.W;

  /* ------------------------------------------------------- results ---- */
  var results = [];
  function pass(name) { results.push({ name: name, ok: true }); }
  function fail(name, detail) { results.push({ name: name, ok: false, detail: detail }); }
  function check(name, got, want) {
    if (got === want) pass(name);
    else fail(name, 'got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want));
  }
  function ok(name, cond, detail) {
    if (cond) pass(name); else fail(name, detail || 'false');
  }
  /* an invariant can break on any of ten thousand frames: report it once */
  var reported = {};
  function broke(name, detail) {
    var k = name + '|' + detail;
    if (reported[k]) return;
    reported[k] = true;
    fail(name, detail + ' (scene ' + G.scene + ')');
  }

  /* ---------------------------------------------------- the harness --- */
  var draws = [], recording = false;

  function instrument() {
    ['sprite', 'text', 'teletext', 'rect', 'circle'].forEach(function (name) {
      var orig = D[name];
      D[name] = function () {
        if (recording) {
          var a = arguments, box;
          if (name === 'sprite' && a[0]) box = { x: a[1], y: a[2], w: a[0].w, h: a[0].h };
          else if (name === 'rect') box = { x: a[0], y: a[1], w: a[2], h: a[3] };
          else if (name === 'circle') box = { x: a[0] - a[2], y: a[1] - a[2], w: a[2] * 2, h: a[2] * 2 };
          else {
            /* measure each string in the font it is actually drawn in: the
               first run of this audit flagged four lines as overflowing
               because it measured VT323 text with the arcade font */
            var size = a[4] || (name === 'text' ? 8 : 16);
            var s = String(a[0]);
            var al = a[5] || 'left';
            var w = measureIn(s, size, name === 'teletext' ? FONT_TELE : FONT_ARCADE);
            box = { x: a[1] - (al === 'center' ? w / 2 : al === 'right' ? w : 0), y: a[2], w: w, h: size, s: s };
          }
          box.what = name; box.scene = G.scene; box.i = draws.length;
          draws.push(box);
        }
        return orig.apply(D, arguments);
      };
    });
  }
  var FONT_ARCADE = '"Press Start 2P", "Courier New", monospace';
  var FONT_TELE = '"VT323", "Courier New", monospace';
  function measureIn(s, size, font) {
    D.ctx.font = size + 'px ' + font;
    return D.ctx.measureText(s).width;
  }

  function invariants() {
    var r = G.run;
    if (!r) return;
    var n = { x: P.x, y: P.y, vx: P.vx, vy: P.vy, meter: r.meter, health: r.health };
    for (var k in n) if (!isFinite(n[k])) broke('every number stays finite', k + '=' + n[k]);
    if (r.health > r.maxHealth) broke('health never exceeds the maximum', r.health + '/' + r.maxHealth);
    if (r.meter < -0.001 || r.meter > 100.001) broke('the meter stays in range', String(r.meter));
    r.bosses.forEach(function (b, i) {
      if (b.chest < 0) broke('no war chest goes negative', 'boss ' + i + ' = ' + b.chest);
      if (b.chest > b.max) broke('no war chest refills itself', 'boss ' + i + ' = ' + b.chest);
    });
  }

  function step(n, keys) {
    for (var i = 0; i < n; i++) {
      if (keys) for (var k = 0; k < keys.length; k++) In.set(keys[k], true);
      CB.Loop.tick(1);
      invariants();
    }
    if (keys) for (var j = 0; j < keys.length; j++) In.set(keys[j], false);
  }
  function tap(act, hold) {
    In.set(act, true); CB.Loop.tick(hold || 1);
    In.set(act, false); CB.Loop.tick(1);
    invariants();
  }
  /* The pledge, a death and the Wheelie Bin Dash each take the player update
     down a branch of its own that returns early, so a test that pokes at him
     has to wait until he is his own man again. */
  function settle(cap) {
    var n = 0;
    while ((P.pledgeT > 0 || P.dead || P.wheelieT > 0) && n++ < (cap || 600)) step(1);
    return n;
  }

  function until(scene, cap, keys) {
    var n = 0;
    while (G.scene !== scene && n < (cap || 6000)) {
      step(1, keys); n++;
      if (n % 240 === 0) auditFrame();
    }
    return G.scene === scene;
  }

  /* Render one frame and check where everything landed. */
  function auditFrame() {
    draws.length = 0;
    recording = true;
    try { CB.Loop.renderFn(); } catch (e) { broke('the renderer does not throw', e.message); }
    recording = false;

    /* The status line is text in the top band. What matters is not that a
       sprite is drawn up there - the backdrop and a figure on a high platform
       legitimately are - but that one lands on top of the words. */
    var hudBoxes = [];
    for (var i = 0; i < draws.length; i++) {
      var d0 = draws[i];
      if (d0.what === 'text' && d0.y < 40 && d0.s && d0.s.trim()) hudBoxes.push(d0);
    }
    var hudText = hudBoxes.length ? hudBoxes[0].i : null;
    function hits(a, b) {
      return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }
    /* in a stage the world scrolls, so a sprite or a headline legitimately
       sits outside the viewport; the screen-space scenes have no such excuse */
    var world = (G.scene === 'stage' || G.scene === 'parliament');
    draws.forEach(function (d) {
      if (d.s && d.s.length > 1 && !world && (d.x < -1 || d.x + d.w > W + 1))
        broke('no text crosses the screen edge',
              JSON.stringify(d.s.slice(0, 28)) + ' at x=' + Math.round(d.x) + ' w=' + Math.round(d.w));
      if (d.what === 'sprite' && hudText != null && d.i > hudText) {
        for (var h = 0; h < hudBoxes.length; h++) {
          if (hudBoxes[h].i < d.i && hits(d, hudBoxes[h])) {
            broke('nothing is drawn over the status line',
                  'a sprite at y=' + Math.round(d.y) + ' covers ' +
                  JSON.stringify(hudBoxes[h].s.slice(0, 24)));
            break;
          }
        }
      }
    });
    return draws.length;
  }

  /* ------------------------------------------------- what the page ---- */
  /*                                                     promises         */
  /* The legend names these keys and the pad offers these buttons. Both are
     promises to the player, and both are checked against the game itself. */
  var LEGEND = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down',
    KeyZ: 'jump', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
    KeyX: 'lid', KeyC: 'bridge', Enter: 'pledge',
    KeyP: 'pause', KeyM: 'mute'
  };
  /* every action the game actually reads, from In.held / In.hit / In.off */
  var READ_BY_GAME = ['left', 'right', 'down', 'jump', 'lid', 'bridge', 'pledge', 'pause', 'mute'];

  /* A synthetic keydown leaves `pressed` set until the next endFrame, and the
     next test's first tick consumes it: a stray KeyP pauses the game and every
     control after it looks dead. Clear the board between tests. */
  function clearInput() {
    READ_BY_GAME.forEach(function (a) { In.set(a, false); });
    In.endFrame();
  }

  function auditControls(pageDoc) {
    results.push({ name: 'controls tested in scene: ' + G.scene, ok: true, note: true });
    Object.keys(LEGEND).forEach(function (code) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: code, bubbles: true }));
      var reached = In.held(LEGEND[code]);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: code, bubbles: true }));
      ok(code + ' reaches the game as ' + LEGEND[code], reached, 'the key is bound to nothing the game reads');
    });
    clearInput();

    var pads = (pageDoc || document).querySelectorAll('[data-act]');
    ok('the cabinet page has touch controls', pads.length > 0, 'no [data-act] buttons');
    Array.prototype.forEach.call(pads, function (el) {
      var act = el.getAttribute('data-act');
      var label = (el.textContent || '').trim() || act;
      ok('the ' + label + ' button sends an action the game reads',
         READ_BY_GAME.indexOf(act) >= 0, 'it sends "' + act + '", which nothing reads');
    });

    /* and the other direction: hold each action and see the game move. This
       is the check that caught UP - bound, labelled, and completely inert. */
    var snapshot = function () {
      return JSON.stringify([Math.round(P.x), Math.round(P.y), P.crouch, P.shield,
                             P.lidT, P.bridgeT, G.paused, CB.Audio.muted,
                             Math.round(G.run.meter), CB.planks.length]);
    };
    READ_BY_GAME.forEach(function (act) {
      if (act === 'pledge') G.run.meter = 100;
      clearInput();
      var before = snapshot();
      In.set(act, true); CB.Loop.tick(6); In.set(act, false); CB.Loop.tick(2);
      ok('holding ' + act + ' changes something', snapshot() !== before, 'the game did not react');
      if (act === 'pause' && G.paused) tap('pause');
      if (act === 'mute' && CB.Audio.muted) tap('mute');
      ok('the game is left unpaused after testing ' + act, !G.paused, 'still paused');
    });
    clearInput();
  }

  /* ------------------------------------------------------ the page ---- */
  /* The cabinet is index.html, not this one, and claude.ai wraps a published
     artifact in a <head> of its own - so a page that leaves out its charset or
     its viewport looks perfect on the artifact URL and breaks the moment the
     same folder is served anywhere else. These checks read the real page, in a
     frame of a fixed phone width so the answer does not depend on the window
     this audit happens to be open in. */
  function auditPage(pageDoc, pageHtml) {
    check('sterling renders as sterling', CB.money(4000000).charCodeAt(0), 0x00A3);
    check('and so does a four-figure sum', CB.money(4000).charCodeAt(0), 0x00A3);
    check('the Freddo is priced in sterling', CB.FREDDO_PRICE[3].charCodeAt(0), 0x00A3);

    /* The encoding has to be read off the page's own bytes. A framed document
       with no charset of its own inherits the frame parent's, so the cabinet
       looks correctly declared from in here however badly it is written - the
       same inheritance that let the artifact host's skeleton hide this bug. */
    if (pageHtml) {
      var head = pageHtml.slice(0, 1024);
      var m = head.match(/<meta[^>]+charset\s*=\s*["']?([\w-]+)/i);
      ok('the cabinet declares its encoding in its own first 1024 bytes', !!m,
         'no charset: served on its own, a browser falls back to windows-1252 and every pound sign becomes mojibake');
      if (m) ok('and declares it as UTF-8', /^utf-?8$/i.test(m[1]), m[1]);
    }

    if (!pageDoc) {
      results.push({ name: 'the cabinet page was not loaded for inspection', ok: true, note: true });
      return;
    }
    check('its money is sterling too',
          (pageDoc.defaultView.CB ? pageDoc.defaultView.CB.money(4000000).charCodeAt(0) : 0), 0x00A3);

    var vp = pageDoc.querySelector('meta[name="viewport"]');
    ok('the cabinet declares a viewport', !!vp,
       'no viewport meta: a phone lays this out at 980px and crops it');
    if (vp) ok('its viewport follows the device width',
               /width\s*=\s*device-width/.test(vp.getAttribute('content') || ''),
               vp.getAttribute('content'));

    var el = pageDoc.documentElement;
    if (el.clientWidth > 0) {
      ok('it does not scroll sideways on a phone',
         el.scrollWidth <= el.clientWidth + 1, el.scrollWidth + ' > ' + el.clientWidth);
    } else {
      /* a hidden browser pane reports a zero-width viewport, which would fail
         this for reasons that have nothing to do with the page */
      results.push({ name: 'phone width not measurable here (the window reports zero)', ok: true, note: true });
    }
  }

  /* --------------------------------------------------- a whole run ---- */
  function playthrough() {
    var chain = [];
    function arrive(scene) { if (chain[chain.length - 1] !== scene) chain.push(scene); }

    ok('it boots to the title', G.scene === 'title', 'scene is ' + G.scene);
    auditFrame();
    tap('jump'); step(40); arrive(G.scene);
    tap('jump'); step(40); arrive(G.scene);
    ok('the title leads to the first stage', G.scene === 'stage', 'scene is ' + G.scene);

    /* The rules get tested first, on a board nobody has touched: the bot that
       follows is not deterministic, and a run where it happens to bankrupt the
       rival ends the stage and leaves every later check in the wrong scene. */
    var b0 = G.run.bosses[0], reflect = b0.def.reflect;
    var boss = CB.bosses[0];

    /* The Policy Pledge is three reflects, which is the one place the spec was
       deliberately departed from - but a staggered rival pays double, and so
       does one hit while the rosette is up. */
    settle();
    CB.shots.length = 0;
    boss.chest = boss.max; boss.staggerT = 0; P.rosetteT = 0;
    G.run.meter = 100;
    var pledgeFrom = boss.chest;
    tap('pledge'); settle();
    check('the Policy Pledge costs three reflects', pledgeFrom - boss.chest, reflect * 3);
    check('the pledge spends the meter', Math.round(G.run.meter), 0);

    CB.shots.length = 0;
    boss.chest = boss.max; boss.staggerT = 2.4; P.rosetteT = 0;
    G.run.meter = 100;
    pledgeFrom = boss.chest;
    tap('pledge'); settle();
    check('a staggered rival pays double for it', pledgeFrom - boss.chest, reflect * 6);
    boss.staggerT = 0;

    /* the Thames takes a life point and remembers it. A plank is solid, so the
       gap has to be clear or he lands on his own footbridge. */
    settle();
    var health = G.run.health, drowned = G.run.stats.drowned;
    CB.planks.length = 0;
    var gap = G.lvl.ground[0][1] + 20;        /* just past the first bank */
    P.invuln = 0; P.x = gap; P.y = G.lvl.waterY + 40; P.vy = 40;
    step(4);
    check('a soaking costs one life point', G.run.health, health - 1);
    check('and is counted', G.run.stats.drowned, drowned + 1);

    /* now let the bot play, and watch the screen while it does */
    settle();
    boss.chest = boss.max;
    var maxChest = boss.chest;
    for (var i = 0; i < 1500 && G.scene === 'stage'; i++) {
      var keys = ['right'];
      var near = null, nd = 1e9;
      for (var s = 0; s < CB.shots.length; s++) {
        var sh = CB.shots[s];
        if (sh.from === 'player') continue;
        var d = Math.abs(sh.x - P.x);
        if (d < nd) { nd = d; near = sh; }
      }
      if (near && nd < 30) keys.push('lid');
      if (i % 24 === 0) keys.push('jump');
      if (!P.onGround && P.vy > 0) keys.push('bridge');
      step(1, keys);
      if (i % 200 === 0) auditFrame();
    }
    /* Nothing but a parry or a pledge takes money off a chest in a stage, and
       both come in whole multiples of the reflect value - doubled for a
       stagger, which is still a multiple. The last hit is the exception: it is
       clamped at zero, so a bankrupted rival has paid a part-multiple. */
    var left = CB.bosses.length ? CB.bosses[0].chest : 0;
    var taken = maxChest - left;
    if (left > 0) {
      ok('every pound taken in a stage is a multiple of the reflect value',
         taken % reflect === 0, taken + ' is not a multiple of ' + reflect);
    } else {
      results.push({ name: 'the bot bankrupted the rival outright this run', ok: true, note: true });
    }

    /* Walk the rest of the chain. Bankrupting the rival by hand is a shortcut
       to the scene change, not a claim about skill: it ends the stage through
       the game's own route. The bot may well have got there first. */
    for (var stage = 0; stage < 3; stage++) {
      if (G.scene === 'stage') {
        CB.bosses[0].chest = 0; CB.bosses[0].y = -60;
        ok('bankrupting the rival ends stage ' + stage, until('media', 900), 'stuck in ' + G.scene);
      } else if (G.scene !== 'media') {
        ok('stage ' + stage + ' hands over to the Media Blitz', until('media', 900), 'stuck in ' + G.scene);
      }
      arrive('media');
      auditFrame();
      var lives = G.run.lives;
      /* play the blitz badly on purpose: this is the lost-deposit path */
      for (var m = 0; m < 2600 && G.scene === 'media'; m++) {
        if (m % 41 === 0) tap(['jump', 'lid', 'bridge'][m % 3]);
        step(1);
        if (m % 300 === 0) auditFrame();
      }
      /* the rule is "a round below a quarter costs a deposit", so read the
         round's own score rather than trusting the bot to flub it */
      if (stage === 0) {
        var frac = G.run.stats.media / Math.max(1, G.run.stats.mediaMax);
        if (frac < 0.25 && lives > 0) {
          ok('a collapsed Media Blitz costs a deposit', G.run.lives === lives - 1,
             'scored ' + Math.round(frac * 100) + '%, lives went ' + lives + ' -> ' + G.run.lives);
        } else {
          ok('a Media Blitz above a quarter keeps the deposit', G.run.lives === lives,
             'scored ' + Math.round(frac * 100) + '%, lives went ' + lives + ' -> ' + G.run.lives);
        }
      }
      if (stage < 2) {
        ok('the blitz hands over to the briefing', until('brief', 3000), 'stuck in ' + G.scene);
        arrive('brief'); auditFrame();
        tap('jump'); step(40);
        arrive(G.scene);
      }
    }

    ok('the last stage leads to Parliament', until('parliament', 4000), 'stuck in ' + G.scene);
    arrive('parliament');
    for (var c = 0; c < 1800 && G.scene === 'parliament'; c++) {
      var k = (c % 50 < 25) ? ['left'] : ['right'];
      if (c % 20 === 0) k.push('jump');
      if (c % 11 === 0) k.push('lid');
      step(1, k);
      if (c % 300 === 0) auditFrame();
    }
    ok('the Commons leads to the ballot', until('ballot', 4000), 'stuck in ' + G.scene);
    arrive('ballot'); auditFrame();
    ok('the count declares a result', until('result', 4000), 'stuck in ' + G.scene);
    arrive('result'); auditFrame();

    for (var j = 0; j < 40 && G.scene !== 'title'; j++) { tap('jump'); step(20); auditFrame(); }
    ok('and the result returns to the title', G.scene === 'title', 'scene is ' + G.scene);
    arrive('title');
    return chain;
  }

  /* --------------------------------------------- nothing leaks out ---- */
  function auditReplay(before) {
    /* one honest failure beats five derived ones */
    if (G.scene !== 'title') {
      fail('the replay check needs to start from the title', 'scene is ' + G.scene);
      return;
    }
    var after = snapshotContent();
    check('the level data is untouched by a run', after.levels, before.levels);
    check('the boss data is untouched by a run', after.bosses, before.bosses);

    tap('jump'); step(40); tap('jump'); step(40);
    ok('a second run reaches the stage', G.scene === 'stage', 'scene is ' + G.scene);
    var r = G.run;
    check('it starts with every deposit', r.lives, 3);
    check('and full health', r.health, r.maxHealth);
    check('and the war chests full', JSON.stringify(r.bosses.map(function (b) { return b.chest; })),
          JSON.stringify(CB.BOSSES.map(function (b) { return b.chest; })));
    check('and nothing banked', r.banked, 0);
    check('and a clean sheet', JSON.stringify(r.stats),
          JSON.stringify({ parries: 0, tries: 0, hits: 0, media: 0, mediaMax: 0, planks: 0, drowned: 0, pledges: 0 }));
    check('and no planks left standing', CB.planks.length, 0);
    check('and the ballot boxes back', CB.boxes.filter(function (b) { return b.alive; }).length,
          (CB.LEVELS[0].boxes || []).length);
  }
  function snapshotContent() {
    return {
      levels: JSON.stringify(CB.LEVELS),
      bosses: JSON.stringify(CB.BOSSES.map(function (b) { return [b.name, b.chest, b.reflect]; }))
    };
  }

  /* ------------------------------------------------------- the run ---- */
  function run(pageDoc, pageHtml) {
    results.length = 0;
    reported = {};
    CB.Loop.running = false;          /* the real clock stops here */
    instrument();

    auditPage(pageDoc, pageHtml);
    /* get into a stage first: the controls can only be tested where they do
       something */
    tap('jump'); step(40); tap('jump'); step(40);
    auditControls(pageDoc);

    var before = snapshotContent();
    /* back to the title for a clean run */
    G.run.lives = -1; P.dead = true; P.respawnT = 0;
    until('gameover', 2000);
    ok('spending every deposit ends the run', G.scene === 'gameover', 'scene is ' + G.scene);
    for (var i = 0; i < 40 && G.scene !== 'title'; i++) { tap('jump'); step(20); }
    ok('game over returns to the title', G.scene === 'title', 'scene is ' + G.scene);

    var chain = playthrough();
    results.push({ name: 'scene chain: ' + chain.join(' -> '), ok: true, note: true });
    auditReplay(before);

    var failed = results.filter(function (r) { return !r.ok; });
    return { results: results, passed: results.length - failed.length, failed: failed };
  }

  CB.audit = { run: run, results: results, auditFrame: auditFrame, step: step, tap: tap, until: until };
})();
