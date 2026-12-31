/* Count Binface: The Unfair Race to Westminster
   game.js - player, rivals, stages, media rounds, Parliament, the count */
(function () {
  'use strict';
  var CB = window.CB, U = CB.util, D = CB.Draw, A = CB.Audio, In = CB.Input;
  var C = CB.C, W = CB.W, H = CB.H;
  var S;

  var GRAV = 620, JUMP_V = -212, RUN_MAX = 96, RUN_ACC = 780, FRICTION = 820;
  var PLANK_W = 14, PLANK_H = 5, PLANK_LIFE = 4.0, PLANK_COST = 6;
  var PARRY_WIN = 0.085, SHIELD_HOLD = 0.13, SHIELD_DRAIN = 16;
  var METER_MAX = 100, PARRY_GAIN = 18, BLOCK_GAIN = 4;
  /* A slow trickle so the first water gap is never a dead end, set well
     below what one parry pays. Parrying is still how you actually fund a
     bridge; this only stops the stage soft-locking on an empty meter. */
  var METER_REGEN = 5, METER_START = 50;
  var STAGE_TIME = 75;

  var G = (CB.Game = {
    scene: 'boot', sceneT: 0, t: 0,
    run: null, lvl: null, cam: { x: 0 }, paused: false,
    shake: 0, flash: 0, wipe: 0, wipeTo: null,
    toast: null, toastT: 0
  });

  /* ================================================== run / state ==== */
  function newRun() {
    return {
      stage: 0, lives: 3, health: 4, maxHealth: 4, meter: 0,
      mediaDone: 0,
      bosses: CB.BOSSES.map(function (b) {
        return { def: b, chest: b.chest, max: b.chest, cleared: false };
      }),
      stats: { parries: 0, tries: 0, hits: 0, media: 0, mediaMax: 0, planks: 0, drowned: 0, pledges: 0 },
      banked: 0
    };
  }

  function toast(msg, sub) {
    G.toast = { msg: msg, sub: sub || '' };
    G.toastT = 2.0;
  }

  function setScene(name) {
    G.scene = name; G.sceneT = 0;
    var m = CB.MUSIC;
    if (name === 'title') A.play(m.title);
    else if (name === 'stage') A.play([m.thames, m.city, m.rally][G.run.stage] || m.thames);
    else if (name === 'media') A.play(m.media);
    else if (name === 'parliament') A.play(m.parliament);
    else if (name === 'ballot' || name === 'result') A.play(m.ballot);
    else if (name === 'brief' || name === 'gameover') A.stop();
  }
  function wipeTo(name) {
    if (G.wipeTo) return;
    G.wipeTo = name; G.wipe = 0;
  }

  /* ========================================================= player == */
  /* 16x40 hitbox under a 32x54 sprite. The cranium is the character, so it
     overhangs the box: 8px of slack each side, and 14px above his head. What
     he stands on and what he is hit on are unchanged - only the drawing is
     top-heavy. */
  var P = {
    x: 40, y: 140, vx: 0, vy: 0, w: 16, h: 40, face: 1,
    onGround: false, coyote: 0, jumpHeld: false, crouch: false,
    lidT: 0, lidHeld: false, shield: false, parryT: 0, parryCd: 0,
    bridgeT: 0, chainX: 0, chainY: 0, chaining: false,
    invuln: 0, hurtT: 0, anim: 0, animT: 0,
    pledgeT: 0, pledgeText: '', rosetteT: 0, ceefaxT: 0, wheelieT: 0,
    dead: false, respawnT: 0
  };
  CB.P = P;

  function resetPlayer(x, y) {
    P.x = x; P.y = y; P.vx = 0; P.vy = 0; P.face = 1;
    P.onGround = false; P.crouch = false; P.shield = false;
    P.lidT = 0; P.parryT = 0; P.parryCd = 0; P.bridgeT = 0; P.chaining = false;
    P.invuln = 1.0; P.hurtT = 0; P.dead = false; P.respawnT = 0;
    P.pledgeT = 0; P.rosetteT = 0; P.ceefaxT = 0; P.wheelieT = 0;
  }

  function hurt(n, kx) {
    if (P.invuln > 0 || P.wheelieT > 0 || P.pledgeT > 0) return;
    G.run.health -= n;
    G.run.stats.hits += n;
    P.invuln = 1.25; P.hurtT = 0.4;
    P.vx = (kx || -P.face) * 90; P.vy = -120;
    P.shield = false; P.lidT = 0;
    G.shake = 6; G.flash = 0.12;
    A.sfx('hurt');
    if (G.run.health <= 0) loseLife();
  }

  function loseLife() {
    G.run.lives--;
    P.dead = true; P.respawnT = 1.6;
    A.sfx('defeat');
  }

  /* --------------------------------------------------- collision ----- */
  function solids() {
    var out = [];
    var L = G.lvl;
    if (L.ground) {
      for (var i = 0; i < L.ground.length; i++) {
        var g = L.ground[i];
        out.push({ x: g[0], y: L.groundY, w: g[1] - g[0], h: H - L.groundY + 40 });
      }
    }
    if (L.platforms) for (var j = 0; j < L.platforms.length; j++) out.push(L.platforms[j]);
    for (var k = 0; k < planks.length; k++) {
      if (planks[k].life > 0) out.push(planks[k]);
    }
    return out;
  }

  function moveAndCollide(dt) {
    var sl = solids();
    var box = { x: 0, y: 0, w: P.w, h: P.h };
    /* X */
    P.x += P.vx * dt;
    box.x = P.x; box.y = P.y; box.h = P.h;
    for (var i = 0; i < sl.length; i++) {
      var s = sl[i];
      if (!U.aabb(box, s)) continue;
      if (P.vx > 0) { P.x = s.x - P.w; }
      else if (P.vx < 0) { P.x = s.x + s.w; }
      P.vx = 0; box.x = P.x;
    }
    /* Y */
    var wasAir = !P.onGround;
    P.onGround = false;
    P.y += P.vy * dt;
    box.x = P.x; box.y = P.y;
    for (var j = 0; j < sl.length; j++) {
      var t = sl[j];
      if (!U.aabb(box, t)) continue;
      if (P.vy > 0) {
        P.y = t.y - P.h; P.onGround = true;
        if (wasAir && P.vy > 180) A.sfx('land');
      } else if (P.vy < 0) {
        P.y = t.y + t.h;
      }
      P.vy = 0; box.y = P.y;
    }
    if (P.x < 0) { P.x = 0; P.vx = 0; }
    if (P.x > G.lvl.w - P.w) { P.x = G.lvl.w - P.w; P.vx = 0; }
  }

  function nearestLand() {
    var L = G.lvl, best = null, bd = 1e9;
    for (var i = 0; i < L.ground.length; i++) {
      var g = L.ground[i];
      var cx = U.clamp(P.x, g[0] + 8, g[1] - 18);
      var d = Math.abs(cx - P.x);
      if (d < bd) { bd = d; best = cx; }
    }
    return best == null ? 20 : best;
  }

  /* --------------------------------------------------- player tick --- */
  function updatePlayer(dt) {
    if (P.dead) {
      P.respawnT -= dt;
      if (P.respawnT <= 0) {
        if (G.run.lives < 0) { wipeTo('gameover'); return; }
        G.run.health = G.run.maxHealth;
        resetPlayer(nearestLand(), G.lvl.groundY - P.h - 2);
      }
      return;
    }

    /* timers */
    P.invuln = Math.max(0, P.invuln - dt);
    P.hurtT = Math.max(0, P.hurtT - dt);
    P.parryT = Math.max(0, P.parryT - dt);
    P.parryCd = Math.max(0, P.parryCd - dt);
    P.rosetteT = Math.max(0, P.rosetteT - dt);
    P.ceefaxT = Math.max(0, P.ceefaxT - dt);
    P.wheelieT = Math.max(0, P.wheelieT - dt);

    /* ---- Policy Pledge: everything stops while he announces it ---- */
    if (P.pledgeT > 0) {
      P.pledgeT -= dt;
      P.vx = 0;
      P.vy += GRAV * dt;
      moveAndCollide(dt);
      return;
    }
    if (In.hit('pledge') && G.run.meter >= METER_MAX) {
      P.pledgeT = 1.9;
      P.pledgeText = U.pick(CB.PLEDGES);
      G.run.meter = 0;
      G.run.stats.pledges++;
      A.sfx('pledge');
      G.flash = 0.2; G.shake = 4;
      var dmg = pledgeDamage();
      bosses.forEach(function (b) {
        if (b.chest > 0) { damageBoss(b, dmg, true); b.staggerT = 2.4; }
      });
      return;
    }

    /* ---- Wheelie Bin Dash: invincible, and that is all it is ---- */
    if (P.wheelieT > 0) {
      P.vx = P.face * 150;
      P.vy += GRAV * dt;
      moveAndCollide(dt);
      checkWater();
      return;
    }

    /* ---- the lid: tap to parry, hold to shield ---- */
    if (In.hit('lid') && P.parryCd <= 0) {
      P.parryT = PARRY_WIN; P.parryCd = 0.22;
      P.lidT = 0; P.lidHeld = true;
      G.run.stats.tries++;
      A.sfx('shield');
    }
    if (P.lidHeld && In.held('lid')) {
      P.lidT += dt;
      if (P.lidT > SHIELD_HOLD && G.run.meter > 0) P.shield = true;
    } else {
      P.lidHeld = false; P.shield = false; P.lidT = 0;
    }
    if (P.shield) {
      G.run.meter -= SHIELD_DRAIN * dt;
      if (G.run.meter <= 0) { G.run.meter = 0; P.shield = false; }
    } else if (!In.held('bridge')) {
      G.run.meter = Math.min(METER_MAX, G.run.meter + METER_REGEN * dt);
    }

    /* ---- movement ---- */
    var canMove = !P.shield;
    var ax = 0;
    if (canMove) {
      if (In.held('left')) { ax = -1; P.face = -1; }
      if (In.held('right')) { ax = 1; P.face = 1; }
    }
    P.crouch = canMove && P.onGround && In.held('down') && ax === 0;

    var accel = P.onGround ? RUN_ACC : RUN_ACC * 0.72;
    if (ax !== 0 && !P.crouch) {
      P.vx = U.approach(P.vx, ax * RUN_MAX, accel * dt);
    } else {
      P.vx = U.approach(P.vx, 0, (P.onGround ? FRICTION : FRICTION * 0.4) * dt);
    }

    /* ---- jump with variable height ---- */
    if (P.onGround) P.coyote = 0.1; else P.coyote = Math.max(0, P.coyote - dt);
    if (canMove && In.hit('jump') && P.coyote > 0) {
      P.vy = JUMP_V; P.coyote = 0; P.jumpHeld = true;
      A.sfx('jump');
    }
    if (In.off('jump')) P.jumpHeld = false;
    var g = GRAV;
    if (P.jumpHeld && P.vy < 0) g *= 0.55;
    if (P.vy > 0) g *= 1.08;
    P.vy = Math.min(P.vy + g * dt, 420);

    /* ---- Bridge Bolt ---- */
    if (canMove && In.held('bridge')) {
      P.bridgeT -= dt;
      if (!P.chaining) {
        P.chaining = true;
        P.chainX = P.face > 0 ? P.x + P.w : P.x - PLANK_W;
        P.chainY = P.y + P.h;          /* flush with the surface he stands on */
        P.bridgeT = 0;
      }
      if (P.bridgeT <= 0 && G.run.meter >= PLANK_COST && planks.length < 90) {
        planks.push({ x: Math.round(P.chainX), y: Math.round(P.chainY), w: PLANK_W, h: PLANK_H, life: PLANK_LIFE });
        G.run.meter -= PLANK_COST;
        G.run.stats.planks++;
        P.chainX += P.face * PLANK_W;
        P.bridgeT = 0.085;
        A.sfx('plank');
      }
    } else {
      P.chaining = false;
    }

    moveAndCollide(dt);
    checkWater();

    /* ---- animation ---- */
    P.animT += dt;
    if (!P.onGround) P.anim = 3;
    else if (P.crouch) P.anim = 4;
    else if (Math.abs(P.vx) > 8) { P.anim = (Math.floor(P.animT * 9) % 2) ? 1 : 2; }
    else P.anim = 0;
  }

  function checkWater() {
    if (P.y > G.lvl.waterY + 4) {
      A.sfx('splash');
      G.run.stats.drowned++;
      G.shake = 5;
      var lx = nearestLand();
      P.x = lx; P.y = G.lvl.groundY - P.h - 2; P.vx = 0; P.vy = 0;
      if (P.invuln <= 0) {
        G.run.health -= 1;
        G.run.stats.hits += 1;
        P.invuln = 1.2;
        if (G.run.health <= 0) loseLife();
      }
      toast('SOAKED', 'The Thames is not a policy');
    }
  }

  function playerBox() {
    var h = P.crouch ? 30 : P.h;
    return { x: P.x, y: P.y + (P.h - h), w: P.w, h: h };
  }

  /* ========================================================= bosses == */
  var bosses = [], planks = [], shots = [], pickups = [], boxes = [], fx = [];
  CB.bosses = bosses; CB.shots = shots; CB.planks = planks;
  CB.pickups = pickups; CB.boxes = boxes;

  function spawnBoss(def, chest, max, anchor) {
    var b = {
      def: def, id: def.id, name: def.name,
      x: anchor[0], y: anchor[1], tx: anchor[0], ty: anchor[1],
      w: 40, h: 52, chest: chest, max: max,
      fireT: 1.2, patIdx: 0, bob: Math.random() * 6,
      anchorT: U.rand(3.5, 5.5), hitFlash: 0, staggerT: 0,
      taunt: '', tauntT: 0, face: -1, fled: false
    };
    bosses.push(b);
    return b;
  }

  function pledgeDamage() {
    var alive = bosses.filter(function (b) { return b.chest > 0; });
    if (!alive.length) return 0;
    return alive[0].def.reflect * 3;
  }

  function damageBoss(b, amount, silent) {
    if (b.chest <= 0) return;
    if (P.rosetteT > 0) amount *= 2;
    if (b.staggerT > 0) amount *= 2;
    b.chest = Math.max(0, b.chest - amount);
    b.hitFlash = 0.16;
    G.run.banked += amount;
    if (!silent) A.sfx('coin');
    fx.push({ kind: 'money', x: b.x + 20, y: b.y, vy: -26, life: 1.1, text: '-' + CB.money(amount) });
    if (b.chest <= 0) {
      b.fled = true;
      A.sfx('stagger');
      G.flash = 0.25;
      toast(b.name + ' IS BROKE', 'War chest cancelled, pound for pound');
      fx.push({ kind: 'burst', x: b.x + 20, y: b.y + 26, life: 0.6 });
    }
  }

  function updateBoss(b, dt) {
    if (b.chest <= 0) {
      /* retreats upward and out */
      b.y -= 46 * dt; b.x += 18 * dt;
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      return;
    }
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    b.staggerT = Math.max(0, b.staggerT - dt);
    b.tauntT = Math.max(0, b.tauntT - dt);
    b.bob += dt * 2.2;

    /* reposition between anchors, which is what forces the bridges */
    b.anchorT -= dt;
    if (b.anchorT <= 0) {
      var a = U.pick(G.lvl.anchors);
      b.tx = a[0]; b.ty = a[1];
      b.anchorT = U.rand(3.6, 6.0);
      if (Math.random() < 0.5) {
        b.taunt = U.pick(b.def.taunts); b.tauntT = 2.4;
      }
    }
    var sp = b.def.speed * (b.staggerT > 0 ? 0.25 : 1);
    b.x = U.approach(b.x, b.tx, sp * dt);
    b.y = U.approach(b.y, b.ty, sp * 0.7 * dt);
    b.face = (P.x + P.w / 2) < (b.x + b.w / 2) ? -1 : 1;

    if (b.staggerT > 0) return;
    b.fireT -= dt;
    if (b.fireT <= 0) {
      var kind = b.def.patterns[b.patIdx % b.def.patterns.length];
      b.patIdx++;
      fire(b, kind);
      b.fireT = b.def.fireRate * U.rand(0.85, 1.2);
    }
  }

  /* ===================================================== projectiles = */
  function shot(o) { shots.push(o); return o; }

  function fire(b, kind) {
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    var px = P.x + P.w / 2, py = P.y + P.h / 2;
    var dx = px - cx, dy = py - cy;
    var d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    switch (kind) {
      case 'pie':
        for (var i = 0; i < 2; i++) {
          shot({ kind: 'pie', x: cx, y: cy, w: 8, h: 7, vx: U.rand(-90, -40) * (b.face < 0 ? 1 : -1), vy: U.rand(-60, 20), spin: 0, life: 7, bounce: 0.74, grav: 440, owner: b });
        }
        break;
      case 'headline':
        shot({ kind: 'headline', x: cx, y: cy - 6, w: 30, h: 12, vx: (dx / d) * 76, vy: (dy / d) * 40, spin: 0, life: 7, wob: 0, owner: b,
               head: U.pick(['SHOCK', 'FURY', 'ROW', 'PERIL', 'U-TURN', 'DENIAL']) });
        break;
      case 'cash':
        for (var j = -1; j <= 1; j++) {
          shot({ kind: 'cash', x: cx, y: cy + j * 9, w: 9, h: 6, vx: (dx / d) * 128, vy: (dy / d) * 128 + j * 12, spin: 0, life: 6, owner: b });
        }
        break;
      case 'envelope':
        shot({ kind: 'envelope', x: cx, y: cy, w: 10, h: 7, vx: (dx / d) * 70, vy: (dy / d) * 70, home: 46, life: 8, owner: b });
        break;
      case 'star':
        for (var k = -1; k <= 1; k += 2) {
          shot({ kind: 'star', x: cx, y: cy, w: 9, h: 9, vx: (dx / d) * 150, vy: (dy / d) * 150 + k * 34, spin: 0, life: 6, owner: b });
        }
        break;
      case 'lance':
        shot({ kind: 'lance', x: cx, y: P.y + 4, w: 30, h: 6, vx: (px < cx ? -1 : 1) * 185, vy: 0, spin: 0, life: 5, owner: b });
        break;
      case 'coronet':
        shot({ kind: 'coronet', x: cx, y: cy, w: 11, h: 9, vx: U.rand(-110, 110), vy: U.rand(-90, -30), life: 14, bounce: 1.0, grav: 300, wall: true, owner: b });
        break;
    }
  }

  function reflect(s) {
    var target = null, bd = 1e9;
    for (var i = 0; i < bosses.length; i++) {
      var b = bosses[i];
      if (b.chest <= 0) continue;
      var d = Math.abs(b.x - s.x) + Math.abs(b.y - s.y);
      if (d < bd) { bd = d; target = b; }
    }
    s.friendly = true;
    s.owner = null;
    s.target = target;
    s.life = 4;
    s.grav = 0;
    s.wall = false;
    var sp = 250;
    if (target) {
      var dx = (target.x + 20) - s.x, dy = (target.y + 26) - s.y;
      var d2 = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      s.vx = dx / d2 * sp; s.vy = dy / d2 * sp;
    } else { s.vx = P.face * sp; s.vy = -40; }
    G.run.stats.parries++;
    G.run.meter = Math.min(METER_MAX, G.run.meter + PARRY_GAIN);
    A.sfx('parry');
    G.shake = 3;
    fx.push({ kind: 'spark', x: s.x, y: s.y, life: 0.3 });
  }

  function updateShots(dt) {
    var frozen = P.ceefaxT > 0;
    var pb = playerBox();
    for (var i = shots.length - 1; i >= 0; i--) {
      var s = shots[i];
      s.life -= dt;
      if (s.life <= 0) { shots.splice(i, 1); continue; }

      if (!(frozen && !s.friendly)) {
        if (s.grav) s.vy += s.grav * dt;
        if (s.home && !s.friendly) {
          var hx = (P.x + P.w / 2) - s.x, hy = (P.y + P.h / 2) - s.y;
          var hd = Math.max(1, Math.sqrt(hx * hx + hy * hy));
          s.vx += (hx / hd) * s.home * dt;
          s.vy += (hy / hd) * s.home * dt;
        }
        if (s.friendly && s.target && s.target.chest > 0) {
          var tx = (s.target.x + 20) - s.x, ty = (s.target.y + 26) - s.y;
          var td = Math.max(1, Math.sqrt(tx * tx + ty * ty));
          s.vx += (tx / td) * 420 * dt;
          s.vy += (ty / td) * 420 * dt;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.spin = (s.spin || 0) + dt * 10;
      }

      /* terrain: planks and ground block or bounce enemy fire */
      if (!s.friendly && s.kind !== 'lance') {
        var sl = solids(), hitSolid = false;
        var sb = { x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h };
        for (var k = 0; k < sl.length; k++) {
          if (U.aabb(sb, sl[k])) { hitSolid = true; break; }
        }
        if (hitSolid) {
          if (s.bounce) {
            s.y -= s.vy * dt; s.x -= s.vx * dt;
            if (Math.abs(s.vy) > Math.abs(s.vx)) s.vy = -s.vy * s.bounce;
            else s.vx = -s.vx * s.bounce;
            if (Math.abs(s.vy) < 24 && s.grav) s.vy = -130;
          } else {
            fx.push({ kind: 'spark', x: s.x, y: s.y, life: 0.2 });
            shots.splice(i, 1); continue;
          }
        }
      }
      if (s.wall) {
        if (s.x < 4 || s.x > G.lvl.w - 4) s.vx = -s.vx;
        if (s.y < 14) { s.y = 14; s.vy = -s.vy; }
      }

      /* off-field */
      if (s.x < -60 || s.x > G.lvl.w + 60 || s.y > H + 60 || s.y < -80) {
        shots.splice(i, 1); continue;
      }

      var box = { x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h };

      if (s.friendly) {
        for (var bi = 0; bi < bosses.length; bi++) {
          var b = bosses[bi];
          if (b.chest <= 0) continue;
          if (U.aabb(box, { x: b.x, y: b.y, w: b.w, h: b.h })) {
            damageBoss(b, b.def.reflect);
            if (!s.pierce) { shots.splice(i, 1); }
            break;
          }
        }
        continue;
      }

      /* enemy fire vs Binface */
      if (P.dead) continue;
      if (!U.aabb(box, pb)) continue;

      if (P.parryT > 0) { reflect(s); continue; }
      if (P.shield) {
        var fromFront = (s.x > P.x + P.w / 2) === (P.face > 0);
        if (fromFront) {
          A.sfx('block');
          G.run.meter = Math.min(METER_MAX, G.run.meter + BLOCK_GAIN);
          fx.push({ kind: 'spark', x: s.x, y: s.y, life: 0.2 });
          shots.splice(i, 1);
          continue;
        }
        /* bareheaded, and flanked */
        hurt(2, s.vx > 0 ? 1 : -1);
        shots.splice(i, 1);
        toast('FLANKED', 'The lid was facing the wrong way');
        continue;
      }
      hurt(1, s.vx > 0 ? 1 : -1);
      if (s.kind !== 'lance') shots.splice(i, 1);
    }
  }

  /* ======================================================== pickups == */
  function spawnBoxes() {
    boxes.length = 0;
    (G.lvl.boxes || []).forEach(function (b) {
      boxes.push({ x: b[0], y: b[1], w: 12, h: 14, alive: true });
    });
  }

  function givePickup(id) {
    var r = G.run;
    A.sfx('pickup');
    switch (id) {
      case 'freddo':
        r.health = Math.min(r.maxHealth, r.health + 1);
        toast('FREDDO (' + CB.FREDDO_PRICE[Math.min(r.stage, 3)] + ')', 'The price index of a nation');
        break;
      case 'ceefax':
        P.ceefaxT = 3.0;
        toast('CEEFAX PAGE 302', 'Everything stops for the teletext');
        break;
      case 'stamp':
        var t = bosses.filter(function (b) { return b.chest > 0; })[0];
        shot({ kind: 'stamp', x: P.x + P.w / 2, y: P.y + 6, w: 10, h: 12,
               vx: 64, vy: -8, life: 12, friendly: true, pierce: true, target: t });
        toast('SECOND-CLASS STAMP', 'It will arrive. Eventually');
        break;
      case 'deposit':
        r.lives++;
        toast('DEPOSIT RECOVERED', 'Five hundred pounds, honestly earned');
        break;
      case 'rosette':
        P.rosetteT = 10;
        toast('ROSETTE', 'Double damage for ten seconds');
        break;
      case 'wheelie':
        P.wheelieT = 3.0;
        toast('WHEELIE BIN DASH', 'Commitment without direction');
        break;
    }
  }

  function updatePickups(dt) {
    var pb = playerBox();
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (!b.alive) continue;
      if (U.aabb(pb, b)) {
        b.alive = false;
        A.sfx('block');
        var pool = ['freddo', 'ceefax', 'stamp', 'rosette', 'wheelie'];
        if (Math.random() < 0.18) pool.push('deposit');
        pickups.push({ id: U.pick(pool), x: b.x + 2, y: b.y - 10, vy: -70, life: 14, bob: 0 });
        fx.push({ kind: 'spark', x: b.x + 6, y: b.y + 6, life: 0.3 });
      }
    }
    for (var j = pickups.length - 1; j >= 0; j--) {
      var p = pickups[j];
      p.life -= dt; p.bob += dt * 4;
      p.vy += 300 * dt;
      p.y += p.vy * dt;
      var sl = solids();
      var box = { x: p.x, y: p.y, w: 10, h: 10 };
      for (var k = 0; k < sl.length; k++) {
        if (U.aabb(box, sl[k]) && p.vy > 0) { p.y = sl[k].y - 10; p.vy = 0; }
      }
      if (p.life <= 0) { pickups.splice(j, 1); continue; }
      if (U.aabb(playerBox(), { x: p.x, y: p.y, w: 10, h: 10 })) {
        givePickup(p.id);
        pickups.splice(j, 1);
      }
    }
  }

  function updateFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var f = fx[i];
      f.life -= dt;
      if (f.vy) f.y += f.vy * dt;
      if (f.life <= 0) fx.splice(i, 1);
    }
    for (var j = planks.length - 1; j >= 0; j--) {
      planks[j].life -= dt;
      if (planks[j].life <= 0) planks.splice(j, 1);
    }
  }

  /* ========================================================== stage == */
  var stageT = 0, stageEnd = 0;

  function startStage(n) {
    G.run.stage = n;
    G.lvl = CB.LEVELS[n];
    bosses.length = 0; shots.length = 0; planks.length = 0;
    pickups.length = 0; fx.length = 0;
    var rec = G.run.bosses[n];
    spawnBoss(rec.def, rec.chest, rec.max, G.lvl.anchors[1]);
    spawnBoxes();
    resetPlayer(24, G.lvl.groundY - P.h - 2);
    G.cam.x = 0;
    G.run.meter = Math.max(G.run.meter, METER_START);
    stageT = STAGE_TIME; stageEnd = 0;
    setScene('stage');
  }

  function updateStage(dt) {
    if (stageEnd > 0) {
      stageEnd -= dt;
      updateShots(dt); updateFx(dt);
      bosses.forEach(function (b) { updateBoss(b, dt); });
      camera(dt);
      if (stageEnd <= 0) {
        var rec = G.run.bosses[G.run.stage];
        rec.chest = bosses[0].chest;
        rec.cleared = rec.chest <= 0;
        wipeTo('media');
      }
      return;
    }

    stageT -= dt;
    updatePlayer(dt);
    bosses.forEach(function (b) { updateBoss(b, dt); });
    updateShots(dt);
    updatePickups(dt);
    updateFx(dt);
    camera(dt);

    var b0 = bosses[0];
    if (b0.chest <= 0 && b0.y < -40) { stageEnd = 0.4; }
    if (stageT <= 0 && b0.chest > 0) {
      /* the division bell; he leaves with whatever is left */
      toast(b0.name + ' SLIPS AWAY', 'He takes ' + CB.money(b0.chest) + ' to Westminster');
      stageEnd = 2.2;
      b0.fled = true;
      b0.staggerT = 3;          /* he stops shooting on the way out */
      G.run.bosses[G.run.stage].chest = b0.chest;
    }
  }

  function camera(dt) {
    var target = U.clamp(P.x + P.w / 2 - W / 2, 0, Math.max(0, G.lvl.w - W));
    G.cam.x = U.lerp(G.cam.x, target, Math.min(1, dt * 7));
  }

  /* =================================================== media blitz == */
  var media = null;

  function startMedia() {
    var show = CB.SHOWS[G.run.mediaDone % CB.SHOWS.length];
    var tr = CB.MUSIC.media;
    var beat = 60 / tr.bpm;
    var cues = [];
    var t = 2.4;
    var n = 22 + G.run.stage * 3;
    for (var i = 0; i < n; i++) {
      var lane = U.randi(0, 2);
      cues.push({ t: t, lane: lane, state: 0, line: U.pick(CB.LINES[['quip', 'retort', 'zinger'][lane]]) });
      var gapChoices = G.run.stage === 0 ? [2, 2, 3, 4] : G.run.stage === 1 ? [2, 2, 2, 3] : [1, 2, 2, 2];
      t += beat * U.pick(gapChoices) * 0.5;
    }
    media = {
      show: show, cues: cues, time: 0, score: 0, max: cues.length * 3,
      combo: 0, bestCombo: 0, fb: '', fbT: 0, line: '', lineT: 0,
      done: false, endT: 0, knocked: 0, hostBob: 0
    };
    G.run.mediaDone++;
    setScene('media');
  }

  var TRAVEL = 2.2;          /* seconds a cue takes to reach the mark */
  var HIT_X = 74, SPAWN_X = 372;

  function updateMedia(dt) {
    var m = media;
    m.time += dt;
    m.hostBob += dt * 3;
    m.fbT = Math.max(0, m.fbT - dt);
    m.lineT = Math.max(0, m.lineT - dt);

    var lanes = ['jump', 'lid', 'bridge'];
    for (var L = 0; L < 3; L++) {
      if (!In.hit(lanes[L])) continue;
      /* nearest unresolved cue in this lane */
      var best = null, bd = 1e9;
      for (var i = 0; i < m.cues.length; i++) {
        var c = m.cues[i];
        if (c.state !== 0 || c.lane !== L) continue;
        var d = Math.abs(c.t - m.time);
        if (d < bd) { bd = d; best = c; }
      }
      if (best && bd < 0.2) {
        if (bd < 0.07) { best.state = 1; m.score += 3; m.combo++; A.sfx('perfect'); m.fb = 'PERFECT'; }
        else { best.state = 2; m.score += 1; m.combo++; A.sfx('good'); m.fb = 'LANDED'; }
        m.fbT = 0.7;
        m.line = best.line; m.lineT = 2.6;
        m.bestCombo = Math.max(m.bestCombo, m.combo);
      } else {
        m.combo = 0; m.fb = 'DEAD AIR'; m.fbT = 0.6; A.sfx('miss');
      }
    }
    for (var j = 0; j < m.cues.length; j++) {
      var cu = m.cues[j];
      if (cu.state === 0 && m.time - cu.t > 0.2) {
        cu.state = 3; m.combo = 0;
        m.fb = 'TALKED OVER'; m.fbT = 0.5;
      }
    }

    if (!m.done) {
      var last = m.cues[m.cues.length - 1];
      if (m.time > last.t + 1.6) {
        m.done = true; m.endT = 3.6;
        applyMediaResult();
      }
    } else {
      m.endT -= dt;
      if (m.endT <= 0) {
        if (G.run.stage >= CB.LEVELS.length - 1) wipeTo('parliament');
        else { G.run.stage++; wipeTo('brief'); }
      }
    }
  }

  function applyMediaResult() {
    var m = media;
    var frac = m.score / Math.max(1, m.max);
    G.run.stats.media += m.score;
    G.run.stats.mediaMax += m.max;
    /* a strong round takes a real bite; a bad one is simply a bad night */
    var alive = G.run.bosses.filter(function (b) { return b.chest > 0; });
    var total = 0;
    alive.forEach(function (b) {
      var cut = Math.round(b.max * 0.18 * frac);
      b.chest = Math.max(0, b.chest - cut);
      total += cut;
    });
    m.knocked = total;
    G.run.banked += total;
    if (total > 0) A.sfx('coin');
    /* lose your deposit if the round collapses */
    if (frac < 0.25 && G.run.lives > 0) {
      G.run.lives--;
      m.lostDeposit = true;
    }
  }

  /* ====================================================== parliament = */
  var parl = null;

  function startParliament() {
    G.lvl = {
      id: 'commons', w: W, groundY: 186, waterY: 400,
      ground: [[0, W]],
      platforms: [
        { x: 18, y: 150, w: 54, h: 6 },
        { x: 312, y: 150, w: 54, h: 6 },
        { x: 18, y: 116, w: 44, h: 6 },
        { x: 322, y: 116, w: 44, h: 6 }
      ],
      /* none of these sit over the Speaker's canopy (x 158-226) */
      anchors: [[28, 50], [312, 50], [112, 44], [244, 44], [66, 78], [276, 78]],
      boxes: []
    };
    bosses.length = 0; shots.length = 0; planks.length = 0;
    pickups.length = 0; fx.length = 0; boxes.length = 0;
    var ai = 0;
    G.run.bosses.forEach(function (rec) {
      if (rec.chest > 0) {
        spawnBoss(rec.def, rec.chest, rec.max, G.lvl.anchors[ai % G.lvl.anchors.length]);
        ai++;
      }
    });
    /* enter at the bar of the House, well clear of the Speaker's reach */
    resetPlayer(48, G.lvl.groundY - P.h - 2);
    G.cam.x = 0;
    G.run.meter = Math.max(G.run.meter, METER_START);
    parl = {
      speaker: { x: 174, y: 130, w: 36, h: 56, telegraph: 0, cool: 1.6, shout: 0 },
      coronetT: 2.0, endT: 0, bellT: 0,
      victoryLap: bosses.length === 0
    };
    boxes.push({ x: 40, y: 172, w: 12, h: 14, alive: true });
    boxes.push({ x: 332, y: 172, w: 12, h: 14, alive: true });
    setScene('parliament');
  }

  function updateParliament(dt) {
    var pr = parl;
    if (pr.endT > 0) {
      pr.endT -= dt;
      updateShots(dt); updateFx(dt);
      bosses.forEach(function (b) { updateBoss(b, dt); });
      if (pr.endT <= 0) wipeTo('ballot');
      return;
    }

    updatePlayer(dt);
    bosses.forEach(function (b) { updateBoss(b, dt); });
    updateShots(dt);
    updatePickups(dt);
    updateFx(dt);

    /* bouncing peerages */
    pr.coronetT -= dt;
    if (pr.coronetT <= 0) {
      pr.coronetT = U.rand(1.8, 3.4) * (pr.victoryLap ? 1.8 : 1);
      shot({
        kind: 'coronet', x: U.rand(30, W - 30), y: 20,
        w: 11, h: 9, vx: U.rand(-120, 120), vy: U.rand(20, 70),
        life: 16, bounce: 1.0, grav: 220, wall: true, owner: null
      });
    }

    /* the Speaker: harmless at range, final at arm's length */
    var sp = pr.speaker;
    sp.shout = Math.max(0, sp.shout - dt);
    var pcx = P.x + P.w / 2, scx = sp.x + sp.w / 2;
    var near = Math.abs(pcx - scx) < 44 && (P.y + P.h) > sp.y - 10;
    if (sp.telegraph > 0) {
      sp.telegraph -= dt;
      if (sp.telegraph <= 0) {
        A.sfx('order');
        G.shake = 9; G.flash = 0.22;
        sp.shout = 1.1;
        if (Math.abs((P.x + P.w / 2) - scx) < 50 && (P.y + P.h) > sp.y - 14) {
          hurt(2, pcx < scx ? -1 : 1);
          toast('ORDER!', 'The Speaker does not warn twice');
        }
        sp.cool = 1.5;
      }
    } else {
      sp.cool -= dt;
      if (near && sp.cool <= 0) { sp.telegraph = 0.46; A.sfx('select'); }
    }

    var left = bosses.filter(function (b) { return b.chest > 0; }).length;
    if (left === 0) {
      pr.bellT += dt;
      if (pr.bellT > 1.6) pr.endT = 2.0;
    } else pr.bellT = 0;
  }

  /* ========================================================== ballot = */
  var ballot = null;

  function scorePerformance() {
    var st = G.run.stats;
    var parryAcc = st.tries > 0 ? U.clamp(st.parries / st.tries, 0, 1) : 0;
    var mediaAcc = st.mediaMax > 0 ? U.clamp(st.media / st.mediaMax, 0, 1) : 0;
    var cleared = G.run.bosses.filter(function (b) { return b.chest <= 0; }).length / CB.BOSSES.length;
    var resilience = U.clamp(1 - st.hits / 40, 0, 1);
    return {
      parryAcc: parryAcc, mediaAcc: mediaAcc, cleared: cleared, resilience: resilience,
      score: 0.34 * parryAcc + 0.28 * mediaAcc + 0.24 * cleared + 0.14 * resilience
    };
  }

  function startBallot() {
    var perf = scorePerformance();
    /* Weighted, not rigged-random: mastery visibly moves the odds and never
       buys the seat. Flawless play tops out near a 40% nail-biter. */
    var closeChance = 0.40 * perf.score;
    var close = Math.random() < closeChance;
    var turnout = U.randi(46200, 51800);
    var rows;
    if (close) {
      var estab = Math.round(turnout * U.rand(0.33, 0.355));
      var gap = U.randi(74, 612);
      rows = [estab, estab - gap, Math.round(turnout * U.rand(0.16, 0.2)), 0];
    } else {
      var estab2 = Math.round(turnout * U.rand(0.55, 0.63));
      rows = [estab2, U.randi(1080, 2740), Math.round(turnout * U.rand(0.17, 0.22)), 0];
    }
    rows[3] = Math.max(240, turnout - rows[0] - rows[1] - rows[2]);
    ballot = {
      perf: perf, close: close, closeChance: closeChance,
      final: rows, shown: [0, 0, 0, 0],
      t: 0, phase: 0, officerLine: 0, bundleT: 0, declared: false
    };
    setScene('ballot');
  }

  function updateBallot(dt) {
    var b = ballot;
    b.t += dt;
    if (b.phase === 0) {
      if (b.t > 4.6) { b.phase = 1; b.t = 0; }
      return;
    }
    if (b.phase === 1) {
      /* the count, one agonising bundle at a time */
      var done = true;
      b.bundleT -= dt;
      if (b.bundleT <= 0) {
        b.bundleT = 0.055;
        for (var i = 0; i < 4; i++) {
          if (b.shown[i] < b.final[i]) {
            var stepSize = Math.max(1, Math.round(b.final[i] / 150));
            b.shown[i] = Math.min(b.final[i], b.shown[i] + stepSize);
            done = false;
          }
        }
        A.sfx('tick');
      } else {
        for (var j = 0; j < 4; j++) if (b.shown[j] < b.final[j]) done = false;
      }
      if (done) { b.phase = 2; b.t = 0; A.sfx('chime'); }
      return;
    }
    if (b.phase === 2 && b.t > 2.0) { wipeTo('result'); }
  }

  /* ============================================================ draw = */
  function skyline(scene, par, baseY, col, seedOff) {
    var x = -((G.cam.x * par) % 64) - 32;
    var seed = 1337 + seedOff;
    function nr() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed % 1000) / 1000; }
    for (var i = 0; i < 18; i++) {
      var w = 18 + Math.floor(nr() * 30);
      var h = 16 + Math.floor(nr() * 46);
      D.rect(x, baseY - h, w, h, col);
      if (scene === 'city' && nr() > 0.6) {
        D.rect(x + 2, baseY - h - 10, w - 4, 10, col);
      }
      /* a few lit windows, because a dark city reads as a black bar */
      if (nr() > 0.45) {
        for (var wy = baseY - h + 5; wy < baseY - 4; wy += 7) {
          for (var wx = x + 3; wx < x + w - 3; wx += 6) {
            if (nr() > 0.62) D.rect(wx, wy, 2, 3, C.sodiumDim);
          }
        }
      }
      x += w + 4 + Math.floor(nr() * 8);
      if (x > W + 40) break;
    }
  }

  function drawBackground() {
    var L = G.lvl, sc = L.scene;
    D.clear(C.ink);
    /* sodium-orange sky, banded rather than smooth */
    D.rect(0, 0, W, 60, C.sky1);
    D.rect(0, 60, W, 34, C.sky2);
    D.rect(0, 94, W, 22, C.sky3);
    D.rect(0, 116, W, 14, C.sodiumDim);
    /* the far bank: everything between the skyline footings and the
       embankment, which the buildings then stand on */
    D.rect(0, 130, W, L.groundY - 130, '#17111f');
    D.rect(0, 130, W, 1, '#2a1f33');

    if (sc === 'river' || sc === 'city') {
      skyline(sc, 0.35, 132, '#2e2338', 0);
      /* a clock tower and a wheel, legally vague, between the two skylines */
      var fx0 = -(G.cam.x * 0.3) % 300;
      for (var r = -1; r < 3; r++) {
        var bx = fx0 + r * 300;
        if (bx > W + 80 || bx < -200) continue;
        /* the tower */
        D.rect(bx + 36, 56, 18, 76, '#473254');
        D.rect(bx + 38, 56, 14, 76, '#3b2a42');
        for (var ty = 62; ty < 130; ty += 8) D.rect(bx + 39, ty, 12, 1, '#2e2138');
        D.rect(bx + 33, 44, 24, 13, '#473254');
        D.circle(bx + 45, 50, 5, '#f0d9a8');
        D.rect(bx + 44, 46, 1, 5, '#3b2a42');
        D.rect(bx + 45, 50, 3, 1, '#3b2a42');
        D.poly([[bx + 34, 44], [bx + 45, 26], [bx + 56, 44]], '#473254');
        D.rect(bx + 44, 20, 2, 7, '#5c4268');
        /* the wheel */
        var wx = bx + 174, wy = 94, rr = 28;
        for (var a = 0; a < 24; a++) {
          var ang = a / 24 * Math.PI * 2;
          D.rect(wx + Math.cos(ang) * rr - 1, wy + Math.sin(ang) * rr - 1, 3, 3, '#4a3350');
          if (a % 3 === 0) {
            for (var k2 = 6; k2 < rr; k2 += 5) {
              D.rect(wx + Math.cos(ang) * k2, wy + Math.sin(ang) * k2, 1, 1, '#3d2a44');
            }
          }
        }
        D.circle(wx, wy, 4, '#4a3350');
        D.rect(wx - 7, wy, 2, 38, '#3d2a44');
        D.rect(wx + 5, wy, 2, 38, '#3d2a44');
      }
      skyline(sc, 0.6, 142, '#241b2c', 7);
    } else {
      /* rally: marquee and flagpoles */
      var rx = -(G.cam.x * 0.3) % 200;
      for (var m = -1; m < 4; m++) {
        var mx = rx + m * 200;
        D.poly([[mx + 20, 132], [mx + 70, 96], [mx + 120, 132]], '#3a2a30');
        D.rect(mx + 20, 124, 100, 10, '#2e2026');
        D.rect(mx + 150, 70, 2, 62, '#4a3a40');
        D.rect(mx + 152, 72, 18, 12, '#6e2a30');
      }
      skyline('rally', 0.6, 142, '#241b2c', 3);
    }

    /* the ground mass */
    D.rect(0, L.groundY, W, H - L.groundY, C.stoneDark);
    for (var i = 0; i < L.ground.length; i++) {
      var g = L.ground[i];
      var gx = g[0] - G.cam.x, gw = g[1] - g[0];
      if (gx + gw < -20 || gx > W + 20) continue;
      D.rect(gx, L.groundY, gw, H - L.groundY, C.stone);
      D.rect(gx, L.groundY, gw, 3, C.stoneLight);
      /* embankment coursing */
      for (var bx2 = 0; bx2 < gw; bx2 += 16) {
        D.rect(gx + bx2, L.groundY + 6, 1, H - L.groundY - 6, C.stoneDark);
      }
      D.rect(gx, L.groundY + 14, gw, 1, C.stoneDark);
    }

    /* water in every gap, which is every gap you must bridge */
    drawWater();
  }

  function drawWater() {
    var L = G.lvl;
    var segs = [];
    var prev = 0;
    for (var i = 0; i < L.ground.length; i++) {
      if (L.ground[i][0] > prev) segs.push([prev, L.ground[i][0]]);
      prev = L.ground[i][1];
    }
    if (prev < L.w) segs.push([prev, L.w]);
    for (var j = 0; j < segs.length; j++) {
      var s = segs[j];
      var x0 = s[0] - G.cam.x, w = s[1] - s[0];
      if (x0 + w < -10 || x0 > W + 10) continue;
      D.rect(x0, L.groundY, w, H - L.groundY, C.water);
      for (var y = L.groundY + 4; y < H; y += 6) {
        var off = Math.sin(G.t * 1.6 + y * 0.6) * 5;
        D.rect(x0 + 4 + off, y, Math.max(0, w - 12), 1, C.waterLit);
      }
      var fo = Math.sin(G.t * 2.4) * 3;
      D.rect(x0 + 2 + fo, L.groundY + 1, Math.max(0, w - 8), 1, C.waterFoam);
    }
  }

  function drawPlanks() {
    for (var i = 0; i < planks.length; i++) {
      var p = planks[i];
      var x = p.x - G.cam.x;
      if (x < -20 || x > W + 20) continue;
      var dying = p.life < 0.9;
      if (dying && Math.floor(G.t * 14) % 2) continue;
      D.rect(x, p.y, p.w, p.h, C.plank);
      D.rect(x, p.y, p.w, 1, '#c89258');
      D.rect(x, p.y + p.h - 1, p.w, 1, C.plankDark);
      D.rect(x + p.w - 1, p.y, 1, p.h, C.plankDark);
    }
  }

  function drawShot(s) {
    var x = Math.round(s.x - G.cam.x), y = Math.round(s.y);
    switch (s.kind) {
      case 'pie':
        D.rect(x - 4, y - 2, 8, 4, '#c79a5a');
        D.rect(x - 3, y - 4, 6, 2, '#e0b878');
        D.rect(x - 4, y + 2, 8, 1, '#8a6730');
        break;
      case 'headline':
        D.rect(x - 15, y - 6, 30, 12, C.paper);
        D.rect(x - 15, y - 6, 30, 1, '#b8b2a2');
        D.text(s.head, x, y - 5, '#2a2620', 5, 'center');
        D.rect(x - 12, y + 2, 24, 1, '#8a8678');
        D.rect(x - 12, y + 4, 17, 1, '#8a8678');
        break;
      case 'cash':
        D.rect(x - 4, y - 3, 9, 6, '#7fc47a');
        D.rect(x - 3, y - 2, 7, 4, '#5aa858');
        D.text('L', x - 2, y - 3, '#d8f0d0', 5);
        break;
      case 'envelope':
        D.rect(x - 5, y - 4, 10, 7, '#efe6c8');
        D.poly([[x - 5, y - 4], [x, y + 1], [x + 5, y - 4]], C.chest);
        D.frame(x - 5, y - 4, 10, 7, '#b89a4a');
        break;
      case 'star':
        /* conjoined NF shuriken */
        var sp = s.spin || 0;
        for (var k = 0; k < 4; k++) {
          var a = sp + k * Math.PI / 2;
          D.rect(x + Math.cos(a) * 4 - 1, y + Math.sin(a) * 4 - 1, 3, 3, '#dfe4ea');
        }
        D.rect(x - 3, y - 3, 6, 6, '#b8bfc8');
        D.text('N', x - 3, y - 3, '#8c1119', 5);
        break;
      case 'lance':
        D.rect(x - 15, y - 2, 30, 4, '#b9c0c9');
        D.rect(x - 15, y - 1, 30, 1, '#e4e9ef');
        var tip = s.vx > 0 ? x + 15 : x - 15;
        D.poly([[tip, y - 4], [tip + (s.vx > 0 ? 7 : -7), y], [tip, y + 4]], '#c8202c');
        break;
      case 'coronet':
        D.rect(x - 5, y + 1, 11, 4, C.chest);
        D.poly([[x - 5, y + 1], [x - 3, y - 4], [x - 1, y + 1]], C.chest);
        D.poly([[x - 1, y + 1], [x + 1, y - 5], [x + 3, y + 1]], C.chest);
        D.poly([[x + 3, y + 1], [x + 5, y - 4], [x + 6, y + 1]], C.chest);
        D.rect(x - 5, y + 3, 11, 2, '#8c2a34');
        break;
      case 'stamp':
        D.rect(x - 5, y - 6, 10, 12, '#e8e2d2');
        D.rect(x - 3, y - 4, 6, 8, '#4a6ba8');
        D.text('2', x - 2, y - 3, '#e8e2d2', 5);
        for (var p2 = -5; p2 < 5; p2 += 2) {
          D.rect(x + p2, y - 7, 1, 1, C.ink);
          D.rect(x + p2, y + 6, 1, 1, C.ink);
        }
        break;
    }
    if (s.friendly) {
      D.rect(x - 1, y - 1, 2, 2, C.meter);
    }
  }

  function drawPickup(p) {
    var x = p.x - G.cam.x, y = p.y + Math.sin(p.bob) * 1.5;
    var fade = p.life < 2 && Math.floor(G.t * 10) % 2;
    if (fade) return;
    switch (p.id) {
      case 'freddo':
        D.rect(x, y, 10, 10, '#6b4226');
        D.rect(x + 1, y + 1, 8, 8, '#8c5a32');
        D.rect(x + 3, y + 2, 4, 3, '#d4a06a');
        D.rect(x + 2, y + 6, 6, 2, '#5a3620');
        break;
      case 'ceefax':
        D.rect(x, y, 10, 10, C.teleBlue);
        D.rect(x + 1, y + 1, 8, 2, C.teletext);
        D.rect(x + 1, y + 4, 5, 1, C.teleCyan);
        D.rect(x + 1, y + 6, 7, 1, C.teleCyan);
        D.rect(x + 1, y + 8, 4, 1, C.teleCyan);
        break;
      case 'stamp':
        D.rect(x, y, 10, 10, '#e8e2d2');
        D.rect(x + 2, y + 2, 6, 6, '#4a6ba8');
        D.text('2', x + 3, y + 2, '#e8e2d2', 5);
        break;
      case 'deposit':
        D.rect(x, y, 10, 10, C.paper);
        D.text('L', x + 1, y + 1, '#2a2620', 5);
        D.text('5', x + 5, y + 4, '#2a2620', 5);
        break;
      case 'rosette':
        D.circle(x + 5, y + 5, 5, '#d8dde3');
        D.circle(x + 5, y + 5, 3, '#2a3242');
        D.rect(x + 4, y + 8, 2, 4, '#c8323c');
        break;
      case 'wheelie':
        D.rect(x, y + 1, 10, 9, '#2f6b3a');
        D.rect(x, y, 10, 2, '#4a8c52');
        D.circle(x + 2, y + 10, 1, C.ink);
        D.circle(x + 8, y + 10, 1, C.ink);
        break;
    }
  }

  function drawPlayer() {
    if (P.dead) {
      if (Math.floor(G.t * 10) % 2) return;
    }
    if (P.invuln > 0 && P.hurtT <= 0 && Math.floor(G.t * 16) % 2) return;

    var x = P.x - G.cam.x - 8;      /* sprite is 32x54, hitbox 16x40 */
    var y = P.y - 14;               /* the bin overhangs upwards */
    var spr;
    if (P.pledgeT > 0) spr = S.binPledge;
    else if (P.shield) spr = S.binShield;
    else if (P.crouch) spr = S.binCrouch;
    else if (P.anim === 3) spr = S.binJump;
    else if (P.anim === 1) spr = S.binRunA;
    else if (P.anim === 2) spr = S.binRunB;
    else spr = S.binIdle;

    if (P.wheelieT > 0) {
      /* inside the bin, rolling */
      var rx = Math.round(x + 4), ry = Math.round(y + 26);
      D.rect(rx, ry, 24, 28, '#2f3b34');
      D.rect(rx, ry, 24, 5, '#47564c');
      D.rect(rx + 2, ry + 9, 20, 2, '#1b231e');
      var ang = G.t * 16;
      D.rect(rx + 11 + Math.cos(ang) * 7, ry + 16 + Math.sin(ang) * 7, 4, 4, C.ink);
      D.rect(rx + 11 - Math.cos(ang) * 7, ry + 16 - Math.sin(ang) * 7, 4, 4, C.ink);
      return;
    }

    if (P.hurtT > 0 && Math.floor(G.t * 20) % 2) {
      D.sprite(S.flashBin, x, y, P.face < 0);
    } else {
      D.sprite(spr, x, y, P.face < 0);
    }

    /* the lid, held out in front */
    if (P.shield) {
      var lx = P.face > 0 ? x + 22 : x - 16;
      D.sprite(S.lid, lx, y + 28, P.face < 0);
    }
    /* parry window reads as a bright ring; 5 frames is all you get */
    if (P.parryT > 0) {
      var cx = x + 16, cy = y + 28;
      D.circle(cx, cy, 26, 'rgba(127,224,255,0.2)');
      D.frame(cx - 16, cy - 26, 32, 52, C.meter);
    }
    if (P.rosetteT > 0 && Math.floor(G.t * 8) % 2) {
      /* boxes the rosette on his lapel: jacket cols 13-15, torso rows 2-3 */
      D.frame(x + 10, y + 30, 8, 8, '#f2f4f7');
    }
  }

  function drawBoss(b) {
    var x = b.x - G.cam.x, y = b.y + Math.sin(b.bob) * 2.5;
    if (x < -40 || x > W + 40) return;
    var spr = b.hitFlash > 0 ? S.flashOf[b.id] : S.bossOf[b.id];
    if (b.staggerT > 0 && Math.floor(G.t * 12) % 2) spr = S.flashOf[b.id];
    D.sprite(spr, x, y, b.face > 0);
    if (b.chest > 0 && b.staggerT > 0) {
      D.text('!', x + 18, y - 10, C.warn, 8);
    }
    if (b.tauntT > 0 && b.chest > 0) {
      var lines = D.wrap(b.taunt, 150, 5);
      var bw = 0;
      lines.forEach(function (l) { bw = Math.max(bw, D.measure(l, 5)); });
      var bx = U.clamp(x - bw / 2 + 20, 4, W - bw - 10);
      var by = Math.max((G.hudH || 26) + 6, y - 8 - lines.length * 7);
      D.rect(bx - 3, by - 3, bw + 6, lines.length * 7 + 5, 'rgba(10,12,18,0.85)');
      D.frame(bx - 3, by - 3, bw + 6, lines.length * 7 + 5, b.def.dim);
      lines.forEach(function (l, i) { D.text(l, bx, by + i * 7, b.def.hue, 5); });
    }
  }

  /* ----------------------------------------------------------- HUD --- */
  function drawHud() {
    var r = G.run;
    var live = bosses.filter(function (b) { return b.chest > 0; });
    /* the panel grows with the number of rivals, so three chests in the
       Commons never crowd the meter */
    var hudH = 26 + Math.max(0, live.length - 1) * 9;
    D.rect(0, 0, W, hudH, 'rgba(10,12,18,0.82)');
    D.rect(0, hudH, W, 1, C.dim);

    /* Freddo hearts */
    for (var i = 0; i < r.maxHealth; i++) {
      var hx = 6 + i * 11;
      if (i < r.health) {
        D.rect(hx, 5, 9, 9, '#8c5a32');
        D.rect(hx + 1, 6, 7, 7, '#b4743e');
        D.rect(hx + 2, 7, 4, 2, '#d4a06a');
      } else {
        D.frame(hx, 5, 9, 9, '#4a3828');
      }
    }
    /* manifesto meter */
    var mx = 6, my = 17;
    D.rect(mx, my, 48, 5, '#141820');
    D.rect(mx, my, Math.round(48 * (r.meter / METER_MAX)), 5, r.meter >= METER_MAX ? C.white : C.meter);
    D.frame(mx - 1, my - 1, 50, 7, r.meter >= METER_MAX ? C.white : C.meterDim);
    if (r.meter >= METER_MAX && Math.floor(G.t * 4) % 2) {
      D.text('PLEDGE', mx + 54, my - 1, C.white, 5);
    } else {
      D.text('MANIFESTO', mx + 54, my - 1, C.grey, 5);
    }

    /* deposits, at most six drawn; the rest counted */
    D.text('DEPOSITS', W - 6, 4, C.grey, 5, 'right');
    var dep = Math.max(0, r.lives), shown = Math.min(dep, 6);
    for (var j = 0; j < shown; j++) {
      D.rect(W - 10 - j * 8, 11, 6, 8, C.paper);
      D.rect(W - 9 - j * 8, 13, 4, 1, '#2a2620');
    }
    if (dep > shown) D.text('+' + (dep - shown), W - 12 - shown * 8, 12, C.grey, 5, 'right');

    /* war chests, one bar each */
    if (live.length) {
      var bw = 96, bx = 150;
      for (var k = 0; k < live.length; k++) {
        var b = live[k];
        var byy = 3 + k * 9;
        D.text(b.name.split(' ')[1] || b.name, bx - 4, byy, b.def.hue, 5, 'right');
        D.rect(bx, byy, bw, 7, '#141820');
        D.rect(bx, byy, Math.round(bw * (b.chest / b.max)), 7, b.def.hue);
        D.frame(bx - 1, byy - 1, bw + 2, 9, b.def.dim);
        D.text(CB.money(b.chest), bx + bw + 5, byy, C.white, 5);
      }
    }

    var sub = hudH + 3;
    if (G.scene === 'stage') {
      var secs = Math.max(0, Math.ceil(stageT));
      var warn = secs <= 10;
      D.text('DIVISION BELL ' + secs, W / 2, sub, warn && Math.floor(G.t * 6) % 2 ? C.warn : C.grey, 5, 'center');
    }
    if (P.rosetteT > 0) { D.text('ROSETTE x2 ' + Math.ceil(P.rosetteT), 6, sub, '#d8dde3', 5); sub += 8; }
    if (P.ceefaxT > 0) D.text('CEEFAX ' + Math.ceil(P.ceefaxT), 6, sub, C.teletext, 5);
    G.hudH = hudH;
  }

  function drawToast() {
    if (G.toastT <= 0 || !G.toast) return;
    var a = Math.min(1, G.toastT / 0.4);
    var t = G.toast;
    var w1 = D.measure(t.msg, 8), w2 = D.measure(t.sub, 5);
    var bw = Math.max(w1, w2) + 16;
    var bx = Math.round(W / 2 - bw / 2), by = 46;
    D.ctx.globalAlpha = a;
    D.rect(bx, by, bw, t.sub ? 26 : 16, 'rgba(10,12,18,0.9)');
    D.frame(bx, by, bw, t.sub ? 26 : 16, C.meterDim);
    D.text(t.msg, W / 2, by + 4, C.white, 8, 'center');
    if (t.sub) D.text(t.sub, W / 2, by + 16, C.grey, 5, 'center');
    D.ctx.globalAlpha = 1;
  }

  function drawCeefaxOverlay() {
    if (P.ceefaxT <= 0) return;
    var a = Math.min(0.9, P.ceefaxT / 0.5) * 0.82;
    D.ctx.globalAlpha = a;
    D.rect(40, 50, W - 80, 120, C.teleBlue);
    D.rect(40, 50, W - 80, 14, C.ink);
    D.teletext('P302  BINFACE  COSMIC NEWS', 48, 51, C.teletext, 14);
    var ls = ['BINS COLLECTED   TUESDAY', 'FREDDO INDEX     RISING', 'FOOTBRIDGES      FOUR', 'SPEAKING CLOCK   AWAITS', '', 'WEATHER FOLLOWS ON 401'];
    for (var i = 0; i < ls.length; i++) {
      D.teletext(ls[i], 48, 70 + i * 16, i % 2 ? C.teleCyan : C.teletext, 14);
    }
    D.ctx.globalAlpha = 1;
  }

  function drawPledgeOverlay() {
    if (P.pledgeT <= 0) return;
    D.rect(0, 70, W, 44, 'rgba(10,12,18,0.9)');
    D.rect(0, 70, W, 1, C.white);
    D.rect(0, 113, W, 1, C.white);
    D.text('POLICY PLEDGE', W / 2, 75, C.meter, 8, 'center');
    var lines = D.wrap(P.pledgeText, W - 40, 8);
    for (var i = 0; i < lines.length; i++) {
      D.text(lines[i], W / 2, 90 + i * 11, C.white, 8, 'center');
    }
  }

  /* ---------------------------------------------------- scene draws -- */
  function drawStage() {
    drawBackground();
    drawPlanks();
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (!b.alive) continue;
      var bx = b.x - G.cam.x;
      D.rect(bx, b.y, b.w, b.h, '#4a3a2a');
      D.rect(bx + 1, b.y + 1, b.w - 2, b.h - 2, '#6b5538');
      D.rect(bx + 2, b.y + 3, b.w - 4, 2, C.ink);
      D.text('X', bx + 4, b.y + 7, C.paper, 5);
    }
    pickups.forEach(drawPickup);
    bosses.forEach(drawBoss);
    drawPlayer();
    shots.forEach(drawShot);
    fx.forEach(drawFx);
    /* near-ground railings, the one foreground layer */
    for (var r = 0; r < G.lvl.ground.length; r++) {
      var g = G.lvl.ground[r];
      var gx = g[0] - G.cam.x;
      for (var px = 0; px < g[1] - g[0]; px += 12) {
        D.rect(gx + px, G.lvl.groundY - 1, 1, 1, C.stoneLight);
      }
    }
    drawCeefaxOverlay();
    drawPledgeOverlay();
    drawHud();
    drawToast();
  }

  function drawFx(f) {
    var x = f.x - G.cam.x;
    if (f.kind === 'money') {
      D.ctx.globalAlpha = Math.min(1, f.life);
      D.textShadow(f.text, x, f.y, C.chest, C.ink, 5, 'center');
      D.ctx.globalAlpha = 1;
    } else if (f.kind === 'spark') {
      var r = (0.3 - f.life) * 40 + 3;
      D.frame(x - r, f.y - r, r * 2, r * 2, C.meter);
    } else if (f.kind === 'burst') {
      var rr = (0.6 - f.life) * 60 + 4;
      D.frame(x - rr, f.y - rr, rr * 2, rr * 2, C.chest);
      D.frame(x - rr / 2, f.y - rr / 2, rr, rr, C.white);
    }
  }

  function drawParliament() {
    /* the chamber */
    D.rect(0, 0, W, H, '#1a1410');
    D.rect(0, 0, W, 54, '#241b14');
    for (var p = 0; p < W; p += 28) {
      D.rect(p, 0, 2, 54, '#2e2219');
      D.rect(p + 6, 10, 16, 30, '#1e1610');
      D.frame(p + 6, 10, 16, 30, '#39291c');
    }
    D.rect(0, 54, W, 3, C.woodDark);
    /* benches, two tiers each side */
    function bench(x, y, w) {
      D.rect(x, y, w, 10, C.bench);
      D.rect(x, y, w, 2, '#3f7a4c');
      D.rect(x, y + 10, w, 3, C.benchDark);
    }
    bench(0, 120, 150); bench(0, 142, 162); bench(0, 164, 174);
    bench(234, 120, 150); bench(222, 142, 162); bench(210, 164, 174);
    /* the floor of the House */
    D.rect(0, G.lvl.groundY, W, H - G.lvl.groundY, C.wood);
    D.rect(0, G.lvl.groundY, W, 2, '#85603a');
    for (var f = 0; f < W; f += 18) D.rect(f, G.lvl.groundY + 2, 1, H - G.lvl.groundY, C.woodDark);
    /* table of the House */
    D.rect(150, 170, 84, 5, C.woodDark);

    G.lvl.platforms.forEach(function (pl) {
      D.rect(pl.x, pl.y, pl.w, pl.h, C.bench);
      D.rect(pl.x, pl.y, pl.w, 2, '#3f7a4c');
    });
    drawPlanks();

    /* the Speaker, planted in his canopied chair */
    var sp = parl.speaker, scx = sp.x + sp.w / 2;
    D.rect(sp.x - 12, sp.y - 24, 60, 80, C.woodDark);
    D.rect(sp.x - 9, sp.y - 21, 54, 74, '#5c4028');
    D.poly([[sp.x - 16, sp.y - 24], [sp.x + 18, sp.y - 46], [sp.x + 52, sp.y - 24]], C.woodDark);
    D.rect(sp.x + 16, sp.y - 54, 4, 9, '#85603a');
    D.sprite(S.speaker, sp.x, sp.y, false);
    if (sp.telegraph > 0) {
      var up = 1 - sp.telegraph / 0.46;
      D.rect(sp.x + 36, sp.y + 4 - up * 20, 5, 20, '#9a6b3a');
      D.rect(sp.x + 31, sp.y - 2 - up * 20, 16, 10, '#6b4725');
      if (Math.floor(G.t * 20) % 2) {
        D.frame(scx - 50, sp.y, 100, 56, C.warn);
      }
    }
    if (sp.shout > 0) {
      D.text('ORDER!', W / 2, 92, Math.floor(G.t * 16) % 2 ? C.warn : C.white, 16, 'center');
    }
    /* the proximity line, so the rule is legible before it is fatal */
    D.rect(scx - 44, G.lvl.groundY - 1, 88, 1, 'rgba(232,84,74,0.35)');

    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (!b.alive) continue;
      D.rect(b.x, b.y, b.w, b.h, '#4a3a2a');
      D.rect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, '#6b5538');
      D.text('X', b.x + 4, b.y + 7, C.paper, 5);
    }
    pickups.forEach(drawPickup);
    bosses.forEach(drawBoss);
    drawPlayer();
    shots.forEach(drawShot);
    fx.forEach(drawFx);
    drawCeefaxOverlay();
    drawPledgeOverlay();
    drawHud();
    if (parl.victoryLap && G.sceneT < 5) {
      D.text('THE CHAMBER IS EMPTY OF MONEY', W / 2, 36, C.white, 8, 'center');
      D.text('Mind the peerages. Mind the Speaker.', W / 2, 48, C.grey, 5, 'center');
    }
    drawToast();
  }

  function drawMedia() {
    var m = media;
    /* studio: a dark set, two chairs, far too many microphones */
    D.rect(0, 0, W, H, '#140f1a');
    D.rect(0, 0, W, 70, '#1d1526');
    for (var i = 0; i < 9; i++) {
      var lx = 20 + i * 42;
      D.circle(lx, 14, 6, i % 2 ? '#3a2a46' : '#4a2f3a');
      D.circle(lx, 14, 3, i % 2 ? '#6b4a7a' : '#8c4f55');
    }
    D.text(m.show.kind + ' - ' + m.show.name, W / 2, 26, C.white, 8, 'center');
    D.text(m.show.host, W / 2, 38, C.grey, 5, 'center');

    D.rect(0, 150, W, H - 150, '#20182a');
    D.rect(0, 150, W, 2, '#352748');
    /* desk */
    D.rect(0, 176, W, 48, '#2a1f38');
    D.rect(0, 176, W, 2, '#3f2f52');

    /* Binface at the mic, below the lanes so nothing collides */
    D.sprite(S.binIdle, 18, 122 + Math.sin(G.t * 2) * 1, false);
    D.rect(54, 158, 2, 18, '#4a4a52');
    D.circle(55, 156, 3, '#6b6b75');
    /* the host, a silhouette, bobbing */
    var hb = Math.sin(m.hostBob) * 1.5;
    D.rect(W - 76, 142 + hb, 28, 34, '#2e2238');
    D.circle(W - 62, 138 + hb, 11, '#3a2c46');
    D.rect(W - 50, 158, 2, 18, '#4a4a52');
    D.circle(W - 49, 156, 3, '#6b6b75');

    /* lanes */
    for (var L = 0; L < 3; L++) {
      var y = 78 + L * 22;
      D.rect(0, y, W, 18, L % 2 ? '#1a1322' : '#1e1628');
      D.rect(HIT_X - 2, y, 2, 18, C.dim);
      D.text(CB.LANE_NAMES[L], 6, y + 6, C.dim, 5);
      /* the mark */
      D.frame(HIT_X - 9, y + 1, 18, 16, C.meterDim);
      D.text(CB.LANE_KEYS[L], HIT_X - 2, y + 6, C.grey, 5, 'center');
    }

    /* cues */
    for (var i2 = 0; i2 < m.cues.length; i2++) {
      var c = m.cues[i2];
      if (c.state !== 0) continue;
      var dt = c.t - m.time;
      if (dt > TRAVEL || dt < -0.3) continue;
      var x = HIT_X + (dt / TRAVEL) * (SPAWN_X - HIT_X);
      var y2 = 78 + c.lane * 22;
      var col = [C.meter, C.chest, C.warn][c.lane];
      D.rect(x - 7, y2 + 2, 14, 14, col);
      D.rect(x - 5, y2 + 4, 10, 10, '#140f1a');
      D.text(CB.LANE_KEYS[c.lane], x - 2, y2 + 6, col, 5, 'center');
    }

    /* feedback and the actual joke */
    if (m.fbT > 0) {
      var fcol = m.fb === 'PERFECT' ? C.white : m.fb === 'LANDED' ? C.meter : C.warn;
      D.text(m.fb, HIT_X, 60, fcol, 8, 'center');
    }
    if (m.lineT > 0 && m.line) {
      /* a broadcast lower-third, which is where a punchline belongs */
      var lines = D.wrap(m.line, W - 60, 5);
      var by = 186;
      D.rect(20, by, W - 40, lines.length * 8 + 8, 'rgba(10,12,18,0.9)');
      D.frame(20, by, W - 40, lines.length * 8 + 8, C.meterDim);
      for (var k = 0; k < lines.length; k++) {
        D.text(lines[k], W / 2, by + 4 + k * 8, C.white, 5, 'center');
      }
    }

    /* score */
    D.rect(0, 0, W, 18, 'rgba(10,12,18,0.75)');
    D.text('SCORE ' + m.score + '/' + m.max, 6, 5, C.white, 5);
    D.text('COMBO ' + m.combo, W / 2, 5, m.combo > 6 ? C.meter : C.grey, 5, 'center');
    D.text('BEST ' + m.bestCombo, W - 6, 5, C.grey, 5, 'right');

    if (m.done) {
      D.rect(28, 54, W - 56, 110, 'rgba(10,12,18,0.94)');
      D.frame(28, 54, W - 56, 110, C.chest);
      D.text('ROUND OVER', W / 2, 62, C.white, 8, 'center');
      var frac = Math.round(m.score / Math.max(1, m.max) * 100);
      D.text('PUNCHLINES LANDED  ' + frac + '%', W / 2, 80, C.grey, 5, 'center');
      D.text('BEST RUN  ' + m.bestCombo, W / 2, 92, C.grey, 5, 'center');
      D.text('SLASHED FROM WAR CHESTS', W / 2, 110, C.grey, 5, 'center');
      D.text(CB.money(m.knocked), W / 2, 122, C.chest, 16, 'center');
      if (m.lostDeposit) D.text('YOU LOST YOUR DEPOSIT', W / 2, 144, C.warn, 5, 'center');
      else D.text('Deposit intact. Onward.', W / 2, 144, C.grey, 5, 'center');
    }
  }

  function drawTitle() {
    D.clear(C.sky1);
    /* a cabinet backdrop: skyline under sodium light */
    D.rect(0, 0, W, 86, C.sky1);
    D.rect(0, 86, W, 30, C.sky2);
    D.rect(0, 116, W, 20, C.sky3);
    var save = G.cam.x;
    G.cam.x = G.t * 8;
    skyline('city', 1, 150, '#241b2c', 11);
    G.cam.x = save;
    D.rect(0, 150, W, H - 150, '#1a1322');
    D.rect(0, 150, W, 2, C.sodiumDim);

    var bob = Math.sin(G.t * 1.6) * 2;
    D.text('COUNT', W / 2, 32 + bob, C.white, 16, 'center');
    D.text('BINFACE', W / 2, 52 + bob, C.meter, 24, 'center');
    D.rect(W / 2 - 108, 80, 216, 1, C.dim);
    D.text('THE UNFAIR RACE TO WESTMINSTER', W / 2, 86, C.chest, 8, 'center');

    D.sprite(S.binIdle, W / 2 - 16, 96 + Math.sin(G.t * 3) * 1.5, false);

    if (Math.floor(G.t * 1.8) % 2) {
      D.text('PRESS Z TO STAND', W / 2, 152, C.white, 8, 'center');
    }
    D.text('ARROWS MOVE   Z JUMP   X LID   C BRIDGE', W / 2, 176, C.grey, 5, 'center');
    D.text('TAP X TO PARRY     HOLD X TO SHIELD', W / 2, 188, C.grey, 5, 'center');
    D.text('ENTER PLEDGE (FULL METER)   P PAUSE   M MUTE', W / 2, 200, C.dim, 5, 'center');
    D.text('A SATIRE. NO REAL CAMPAIGN WAS HARMED.', W / 2, 212, C.dim, 5, 'center');
  }

  function drawBrief() {
    D.clear(C.ink);
    var L = CB.LEVELS[G.run.stage];
    var rec = G.run.bosses[G.run.stage];
    D.rect(20, 40, W - 40, 144, C.inkSoft);
    D.frame(20, 40, W - 40, 144, rec.def.dim);
    D.text(L.title, W / 2, 52, C.white, 8, 'center');
    D.text(L.sub, W / 2, 68, C.grey, 5, 'center');
    D.rect(40, 82, W - 80, 1, C.dim);

    D.sprite(S.bossOf[rec.def.id], 38, 92, false);
    D.text(rec.def.name, 94, 94, rec.def.hue, 8);
    D.text(rec.def.blurb, 94, 108, C.grey, 5);
    D.text('WAR CHEST', 94, 124, C.grey, 5);
    D.text(CB.money(rec.chest), 94, 134, C.chest, 16);
    D.text('EVERY POUND MUST BE CANCELLED', 94, 158, C.dim, 5);

    if (Math.floor(G.t * 2) % 2) D.text('PRESS Z', W / 2, 196, C.white, 8, 'center');
  }

  function drawBallot() {
    var b = ballot;
    D.clear('#0d1016');
    D.rect(0, 0, W, 30, '#151a24');
    D.rect(0, 30, W, 1, C.dim);
    D.text('THE COUNT', W / 2, 10, C.white, 8, 'center');
    D.text('WESTMINSTER CENTRAL', W / 2, 21, C.grey, 5, 'center');

    /* the officer at the podium */
    D.rect(W / 2 - 22, 44, 44, 22, '#2a2030');
    D.rect(W / 2 - 24, 42, 48, 4, '#3a2c42');
    D.circle(W / 2, 36, 7, '#d9ab8c');
    D.rect(W / 2 - 6, 40, 12, 6, '#1a1a22');

    if (b.phase === 0) {
      var li = Math.min(CB.OFFICER_LINES.length - 1, Math.floor(b.t / 0.9));
      for (var i = 0; i <= li; i++) {
        D.teletext(CB.OFFICER_LINES[i], W / 2, 78 + i * 16, C.paper, 14, 'center');
      }
      return;
    }

    for (var r = 0; r < 4; r++) {
      var cand = CB.CANDIDATES[r];
      var y = 76 + r * 30;
      var isBin = cand.name === 'COUNT BINFACE';
      D.text(cand.name, 14, y, isBin ? C.meter : cand.col, 5);
      D.text(cand.party, 14, y + 9, C.dim, 5);
      var barX = 150, barMax = 140;
      var total = Math.max.apply(null, b.final);
      var wid = Math.round(barMax * (b.shown[r] / Math.max(1, total)));
      D.rect(barX, y, barMax, 11, '#141820');
      D.rect(barX, y, wid, 11, isBin ? C.meter : cand.col);
      D.frame(barX - 1, y - 1, barMax + 2, 13, isBin ? C.meterDim : '#2a2f3a');
      D.text(CB.commas(b.shown[r]), W - 8, y + 2, C.white, 5, 'right');
      if (isBin) D.sprite(S.lid, barX - 29, y - 3, false);
    }

    if (b.phase === 2) {
      D.rect(0, 196, W, 28, 'rgba(10,12,18,0.92)');
      var gap = b.final[0] - b.final[1];
      D.text('A MAJORITY OF ' + CB.commas(gap), W / 2, 202, b.close ? C.warn : C.grey, 8, 'center');
      D.text(b.close ? 'RECOUNT DEMANDED. RECOUNT REFUSED.' : 'THE ESTABLISHMENT HOLDS THE SEAT.',
        W / 2, 214, C.grey, 5, 'center');
    } else {
      D.text('COUNTING', W / 2, 202, Math.floor(G.t * 4) % 2 ? C.white : C.grey, 8, 'center');
      D.text('One bundle at a time. As is proper.', W / 2, 214, C.dim, 5, 'center');
    }
  }

  function drawResult() {
    var b = ballot, r = G.run, st = r.stats;
    D.clear('#0d1016');
    var close = b.close;
    D.rect(0, 0, W, 34, close ? '#2a2418' : '#1a1420');
    D.text(close ? 'A NAIL-BITING CLOSE CALL' : 'AN AGONISING LANDSLIDE',
      W / 2, 8, close ? C.chest : C.warn, 8, 'center');
    D.text('Defeated by ' + CB.commas(b.final[0] - b.final[1]) + ' votes',
      W / 2, 22, C.grey, 5, 'center');

    D.sprite(S.binIdle, 18, 36, false);
    var concession = close
      ? 'A few hundred votes. I shall be back, and so will the bins.'
      : 'The people have spoken. Mostly about something else.';
    var cl = D.wrap(concession, 272, 5);
    for (var i = 0; i < cl.length; i++) D.text(cl[i], 54, 48 + i * 9, C.white, 5);

    D.rect(20, 80, W - 40, 1, C.dim);
    var rows = [
      ['WAR CHESTS CANCELLED', CB.money(r.banked)],
      ['PARRY ACCURACY', Math.round(b.perf.parryAcc * 100) + '%'],
      ['PUNCHLINES LANDED', Math.round(b.perf.mediaAcc * 100) + '%'],
      ['RIVALS BANKRUPTED', Math.round(b.perf.cleared * 3) + ' of 3'],
      ['FOOTBRIDGES BUILT', st.planks],
      ['PLEDGES ANNOUNCED', st.pledges],
      ['TIMES SOAKED', st.drowned]
    ];
    for (var j = 0; j < rows.length; j++) {
      var y = 88 + j * 13;
      D.text(rows[j][0], 24, y, C.grey, 5);
      D.text(String(rows[j][1]), W - 24, y, C.white, 5, 'right');
    }

    var pct = Math.round(b.closeChance * 100);
    D.rect(20, 186, W - 40, 1, C.dim);
    D.text('YOUR PLAY EARNED A ' + pct + '% CHANCE OF A CLOSE CALL', W / 2, 192, C.chest, 5, 'center');
    D.text('The system is rigged. The dice were not.', W / 2, 202, C.dim, 5, 'center');
    if (Math.floor(G.t * 2) % 2) D.text('PRESS Z TO STAND AGAIN', W / 2, 213, C.white, 5, 'center');
  }

  function drawGameOver() {
    D.clear('#0d1016');
    D.text('DEPOSIT LOST', W / 2, 70, C.warn, 16, 'center');
    D.text('All five hundred pounds of it.', W / 2, 96, C.grey, 5, 'center');
    D.text('The race goes on without you.', W / 2, 110, C.grey, 5, 'center');
    D.sprite(S.binIdle, W / 2 - 16, 118, false);
    if (Math.floor(G.t * 2) % 2) D.text('PRESS Z TO STAND AGAIN', W / 2, 176, C.white, 8, 'center');
  }

  function drawPause() {
    D.rect(0, 0, W, H, 'rgba(8,10,14,0.78)');
    D.text('PAUSED', W / 2, 86, C.white, 16, 'center');
    D.text('P TO RESUME    M TO ' + (A.muted ? 'UNMUTE' : 'MUTE'), W / 2, 112, C.grey, 5, 'center');
    D.text('TAP X TO PARRY. THAT IS THE WHOLE GAME.', W / 2, 132, C.dim, 5, 'center');
  }

  /* ============================================================ run == */
  function update(dt) {
    G.t += dt;
    G.sceneT += dt;
    G.shake = Math.max(0, G.shake - dt * 30);
    G.flash = Math.max(0, G.flash - dt);
    G.toastT = Math.max(0, G.toastT - dt);

    if (In.hit('mute')) { A.setMuted(!A.muted); }

    if (G.wipeTo) {
      G.wipe += dt * 3.2;
      if (G.wipe >= 1 && G.wipeTo) {
        var to = G.wipeTo;
        if (to === 'media') startMedia();
        else if (to === 'brief') setScene('brief');
        else if (to === 'parliament') startParliament();
        else if (to === 'ballot') startBallot();
        else if (to === 'result') setScene('result');
        else if (to === 'gameover') setScene('gameover');
        else if (to === 'title') setScene('title');
        else if (to === 'stage') startStage(G.run.stage);
        G.wipeTo = null;
      }
      if (G.wipeTo) return;
    } else if (G.wipe > 0) {
      G.wipe = Math.max(0, G.wipe - dt * 3.2);
    }

    var playable = G.scene === 'stage' || G.scene === 'parliament' || G.scene === 'media';
    if (playable && In.hit('pause')) { G.paused = !G.paused; A.sfx('select'); }
    if (G.paused) return;

    switch (G.scene) {
      case 'title':
        if (In.hit('jump') || In.hit('pledge')) {
          A.sfx('select');
          G.run = newRun();
          G.run.stage = 0;
          wipeTo('brief');
        }
        break;
      case 'brief':
        if (In.hit('jump') || In.hit('pledge')) { A.sfx('select'); wipeTo('stage'); }
        break;
      case 'stage': updateStage(dt); break;
      case 'media': updateMedia(dt); break;
      case 'parliament': updateParliament(dt); break;
      case 'ballot': updateBallot(dt); break;
      case 'result':
        if (G.sceneT > 1.2 && (In.hit('jump') || In.hit('pledge'))) { A.sfx('select'); wipeTo('title'); }
        break;
      case 'gameover':
        if (G.sceneT > 0.8 && (In.hit('jump') || In.hit('pledge'))) { A.sfx('select'); wipeTo('title'); }
        break;
    }
  }

  function render() {
    var ctx = CB.Display.ctx;
    D.use(ctx);
    ctx.save();
    if (G.shake > 0.4) {
      ctx.translate(Math.round(U.rand(-G.shake, G.shake) * 0.4), Math.round(U.rand(-G.shake, G.shake) * 0.4));
    }
    switch (G.scene) {
      case 'boot': D.clear(C.ink); D.text('LOADING', W / 2, 108, C.grey, 8, 'center'); break;
      case 'title': drawTitle(); break;
      case 'brief': drawBrief(); break;
      case 'stage': drawStage(); break;
      case 'media': drawMedia(); break;
      case 'parliament': drawParliament(); break;
      case 'ballot': drawBallot(); break;
      case 'result': drawResult(); break;
      case 'gameover': drawGameOver(); break;
    }
    if (G.flash > 0) {
      ctx.globalAlpha = Math.min(0.6, G.flash * 3);
      D.rect(0, 0, W, H, '#ffffff');
      ctx.globalAlpha = 1;
    }
    if (G.paused) drawPause();
    if (G.wipe > 0) {
      var h = Math.round(H * Math.min(1, G.wipe));
      D.rect(0, 0, W, h, C.ink);
      D.rect(0, h, W, 2, C.meter);
    }
    ctx.restore();
    /* scanline veneer: cheap, and the cabinet earns it */
    ctx.globalAlpha = 0.07;
    for (var y = 0; y < H; y += 2) D.rect(0, y, W, 1, '#000000');
    ctx.globalAlpha = 1;
  }

  /* ============================================================ boot = */
  CB.start = function () {
    CB.buildSprites();
    S = CB.S;
    In.init();
    var unlock = function () { A.init(); if (G.scene === 'title') A.play(CB.MUSIC.title); };
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('pointerdown', unlock, { once: true });

    /* restore across a republish, so a run is not lost mid-chase */
    var boot = (window.claude && window.claude.hot && window.claude.hot.data) || null;
    if (boot && boot.run && boot.scene) {
      G.run = boot.run;
      G.run.bosses = G.run.bosses.map(function (b, i) {
        return { def: CB.BOSSES[i], chest: b.chest, max: b.max, cleared: b.cleared };
      });
      setScene('brief');
    } else {
      setScene('title');
    }
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) {
      window.claude.hot.snapshot(function () {
        if (!G.run) return {};
        return {
          scene: G.scene,
          run: {
            stage: G.run.stage, lives: G.run.lives, health: G.run.health,
            maxHealth: G.run.maxHealth, meter: G.run.meter, banked: G.run.banked,
            mediaDone: G.run.mediaDone, stats: G.run.stats,
            bosses: G.run.bosses.map(function (b) {
              return { chest: b.chest, max: b.max, cleared: b.cleared };
            })
          }
        };
      });
    }
    CB.Loop.start(update, render);
  };
})();
