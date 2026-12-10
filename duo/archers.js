(() => {
  'use strict';

  // ---------- rules: terrain, arrow flight and hits (no DOM, so node can test it) ----------

  const W = 640, H = 400;
  const GRAVITY = 300;      // px/s²
  const WIND_PUSH = 6;      // px/s² per point of wind
  const SPEED = 5;          // px/s per point of power
  const DT = 1 / 240;       // fixed step, so the computer's test shots match real ones exactly
  const BODY = { half: 7, legs: 18, torso: 38, headY: 45, headR: 7.5, bow: 30 };
  const DAMAGE = { head: 50, body: 30, legs: 20 };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const gauss = (rng) => {
    let u = 0;
    while (!u) u = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  };

  // Rolling ground as a height per pixel column, sometimes with a hill or a stone tower in the middle.
  function makeWorld(rng) {
    const ground = new Float32Array(W + 1);
    const base = 285 + rng() * 40;
    const waves = [
      [14 + rng() * 16, 0.008 + rng() * 0.006, rng() * 7],
      [6 + rng() * 9, 0.021 + rng() * 0.012, rng() * 7],
      [2 + rng() * 4, 0.06 + rng() * 0.03, rng() * 7],
    ];
    for (let x = 0; x <= W; x++) {
      let y = base;
      for (const [amp, freq, phase] of waves) y += amp * Math.sin(x * freq + phase);
      ground[x] = y;
    }
    const pick = rng();
    const feature = { kind: pick < 0.3 ? 'none' : pick < 0.68 ? 'hill' : 'tower', cx: Math.round(250 + rng() * 140), half: 0, top: 0 };
    if (feature.kind === 'hill') {
      const height = 55 + rng() * 80, spread = 40 + rng() * 32;
      for (let x = 0; x <= W; x++) ground[x] -= height * Math.exp(-(((x - feature.cx) / spread) ** 2));
    } else if (feature.kind === 'tower') {
      feature.half = Math.round(13 + rng() * 8);
      let top = Infinity;
      for (let x = feature.cx - feature.half; x <= feature.cx + feature.half; x++) top = Math.min(top, ground[x]);
      feature.top = Math.max(105, top - (70 + rng() * 60));
      for (let x = feature.cx - feature.half; x <= feature.cx + feature.half; x++) ground[x] = feature.top;
    }
    for (let x = 0; x <= W; x++) ground[x] = clamp(ground[x], 100, H - 28);
    // Each archer gets a small flat ledge to stand on.
    const archers = [40 + rng() * 45, W - 40 - rng() * 45].map((fx, i) => {
      const x = Math.round(fx);
      const y = ground[x];
      for (let d = -36; d <= 36; d++) {
        const k = x + d;
        if (k < 0 || k > W) continue;
        const t = clamp((Math.abs(d) - 16) / 20, 0, 1);
        const s = t * t * (3 - 2 * t);
        ground[k] = y + (ground[k] - y) * s;
      }
      return { x, y, dir: i ? -1 : 1 };
    });
    return { ground, feature, archers, seed: [rng() * 7, rng() * 7, rng() * 7] };
  }

  function groundAt(world, x) {
    if (x <= 0) return world.ground[0];
    if (x >= W) return world.ground[W];
    const i = Math.floor(x), f = x - i;
    return world.ground[i] * (1 - f) + world.ground[i + 1] * f;
  }

  // Which part of an archer (feet at t.x, t.y) the point is inside, if any.
  function hitZone(t, px, py) {
    const dx = px - t.x, up = t.y - py;
    if (Math.hypot(dx, up - BODY.headY) <= BODY.headR) return 'head';
    if (Math.abs(dx) > BODY.half || up < 0 || up > BODY.torso) return null;
    return up >= BODY.legs ? 'body' : 'legs';
  }

  // Flies one arrow to the end. Checks every pixel of travel, so nothing thin can be skipped over.
  // opt.record keeps the path (flat x,y list); opt.maxSteps cuts the flight short (aim preview).
  function simulate(world, shooter, angle, power, wind, opt = {}) {
    const a = world.archers[shooter], t = world.archers[1 - shooter];
    const rad = (angle * Math.PI) / 180, speed = power * SPEED;
    let x = a.x + a.dir * 4, y = a.y - BODY.bow;
    let vx = a.dir * Math.cos(rad) * speed, vy = -Math.sin(rad) * speed;
    const path = opt.record ? [x, y] : null;
    const aimX = t.x, aimY = t.y - 28;
    let minDist = Infinity;
    const maxSteps = opt.maxSteps || 240 * 14;
    const done = (type, px, py, steps) => ({ type, x: px, y: py, rot: Math.atan2(vy, vx), path, minDist, steps });
    for (let step = 1; step <= maxSteps; step++) {
      vx += wind * WIND_PUSH * DT;
      vy += GRAVITY * DT;
      const nx = x + vx * DT, ny = y + vy * DT;
      const n = Math.max(1, Math.ceil(Math.hypot(nx - x, ny - y)));
      for (let i = 1; i <= n; i++) {
        const px = x + ((nx - x) * i) / n, py = y + ((ny - y) * i) / n;
        const d = Math.hypot(px - aimX, py - aimY);
        if (d < minDist) minDist = d;
        const zone = hitZone(t, px, py);
        const grounded = !zone && py >= groundAt(world, px);
        const out = px < -70 || px > W + 70;
        if (zone || grounded || out) {
          if (path) path.push(px, py);
          return done(zone || (grounded ? 'ground' : 'out'), px, py, step);
        }
      }
      x = nx;
      y = ny;
      if (path) path.push(x, y);
    }
    return done('flying', x, y, maxSteps);
  }

  // The computer's aim: try a grid of shots with the real physics, then search finely around the best.
  function solve(world, shooter, wind) {
    let best = null;
    const tryShot = (angle, power) => {
      const r = simulate(world, shooter, angle, power, wind);
      const score = r.minDist - (DAMAGE[r.type] ? 1000 : 0);
      if (!best || score < best.score) best = { angle, power, score, type: r.type };
    };
    for (let angle = 9; angle <= 87; angle += 4) {
      for (let power = 20; power <= 100; power += 3) tryShot(angle, power);
    }
    const c = { angle: best.angle, power: best.power };
    for (let da = -4; da <= 4; da += 0.5) {
      for (let dp = -3; dp <= 3; dp += 0.25) tryShot(clamp(c.angle + da, 1, 89), clamp(c.power + dp, 5, 100));
    }
    return best;
  }

  // How far off the computer starts, and how quickly it "ranges in" shot after shot.
  const SKILL = {
    easy: { angle: 10, power: 12, decay: 0.88, floor: 0.5 },
    normal: { angle: 7, power: 8, decay: 0.8, floor: 0.35 },
    hard: { angle: 4.5, power: 5, decay: 0.7, floor: 0.2 },
  };
  function cpuShot(best, level, shotIndex, rng) {
    const s = SKILL[level] || SKILL.normal;
    const k = Math.max(s.floor, s.decay ** shotIndex);
    return {
      angle: clamp(best.angle + gauss(rng) * s.angle * k, 1, 89),
      power: clamp(best.power + gauss(rng) * s.power * k, 8, 100),
    };
  }

  // Mostly light breezes, now and then a gale.
  const rollWind = (rng) => Math.round((rng() - rng()) * 10);

  const logic = { W, H, DT, BODY, DAMAGE, makeWorld, groundAt, hitZone, simulate, solve, cpuShot, rollWind };

  // ---------- the game on screen ----------

  const TAU = Math.PI * 2;
  const HIT_TEXT = { head: 'Headshot!', body: 'Body hit!', legs: 'Leg hit!' };

  Duo.init({
    id: 'archers',
    title: 'Archery Duel',
    accent: '#a9701c',
    accentDark: '#e2aa4f',
    players: ['Rose', 'Blue'],
    keys: true,
    firstMove: true,
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    logic,
    help:
      '<p>Two archers trade shots across the hills. Knock the other archer from 100 health to 0 to win.</p>' +
      '<ul>' +
      '<li><b>Aim:</b> press anywhere and drag <em>back</em>, away from your target, like a slingshot. The direction sets the angle, the length sets the power. Let go to loose the arrow.</li>' +
      '<li><b>Keyboard:</b> <kbd>←</kbd> <kbd>→</kbd> angle, <kbd>↑</kbd> <kbd>↓</kbd> power, <kbd>Space</kbd> or <kbd>Enter</kbd> to shoot.</li>' +
      '<li>The wind changes every turn and pushes the arrow sideways; check the arrow and number at the top.</li>' +
      '<li>Head = 50 damage, body = 30, legs = 20.</li>' +
      '<li>The dots show only the start of the flight. Your last shot stays as a faint trail so you can adjust.</li>' +
      '</ul>',
    start(ctx) {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      const col = [v('--p0'), v('--p1')];
      const ink = v('--ink'), card = v('--card'), line = v('--line'), muted = v('--muted');
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      const pal = dark
        ? { sky: ['#0b1324', '#27324d'], far: '#1c2b40', mid: '#1b3340', soil: ['#2f5138', '#182a20'], grass: '#44744d', stone: '#4c505b', mortar: '#363a44', cloud: 'rgba(160,180,220,.10)', orb: '#e9e6d2' }
        : { sky: ['#86c5ec', '#eaf4e2'], far: '#b5d3c6', mid: '#93bf9f', soil: ['#6c9d4d', '#3f5f30'], grass: '#8cc063', stone: '#a29d92', mortar: '#827d73', cloud: 'rgba(255,255,255,.75)', orb: '#ffe08a' };

      const { canvas, g, point } = ctx.canvas(W, H);
      canvas.classList.add('archers-canvas');
      canvas.setAttribute('aria-label', 'Archery range');

      const world = logic.makeWorld(Math.random);
      const hp = [100, 100];
      const aim = [{ angle: 45, power: 60 }, { angle: 45, power: 60 }];
      const trace = [null, null];   // each player's last flight path
      const stuck = [];             // arrows left in the ground or in an archer
      const pops = [];              // floating damage text
      const fall = [0, 0];
      let turn = ctx.first, wind = 0, phase = 'aim', flight = null, drag = null, cpuMove = null, cpuShots = 0;
      let preview = null, textScale = 1;

      // Canvas text is drawn in logical pixels; keep it readable when the canvas is shrunk on a phone.
      const measure = () => { textScale = clamp(W / (canvas.clientWidth || W), 1, 2.1); };
      ctx.on(window, 'resize', measure);
      const font = (px, weight) => `${weight || 700} ${Math.round(px * textScale)}px system-ui, -apple-system, "Segoe UI", sans-serif`;

      const terrain = new Path2D();
      terrain.moveTo(0, H);
      for (let x = 0; x <= W; x++) terrain.lineTo(x, world.ground[x]);
      terrain.lineTo(W, H);
      terrain.closePath();
      const stars = Array.from({ length: 40 }, () => [Math.random() * W, Math.random() * 190, Math.random() * 1.2 + 0.4]);
      const clouds = Array.from({ length: 4 }, (_, i) => ({ x: Math.random() * W, y: 34 + i * 26 + Math.random() * 14, s: 0.7 + Math.random() * 0.7 }));
      const motes = Array.from({ length: 34 }, () => ({ x: Math.random() * W, y: Math.random() * (H - 60), s: 0.6 + Math.random() * 0.8 }));

      const human = () => phase === 'aim' && !ctx.isCpu(turn);
      const showScores = () => [0, 1].forEach((i) => ctx.setScore(i, hp[i] + ' hp'));

      function setAim(i, angle, power) {
        aim[i].angle = clamp(angle, 0, 89);
        aim[i].power = clamp(power, 5, 100);
        preview = null;
      }

      function startTurn() {
        wind = logic.rollWind(Math.random);
        phase = 'aim';
        preview = null;
        ctx.setTurn(turn);
        if (ctx.isCpu(turn)) {
          ctx.setStatus('Computer is taking aim…');
          ctx.after(650, () => {
            const shot = logic.cpuShot(logic.solve(world, 1, wind), ctx.opt.level, cpuShots++, Math.random);
            cpuMove = { from: { ...aim[1] }, to: shot, t: 0 };
          });
        } else {
          ctx.setStatus((ctx.cpu ? 'Your shot' : ctx.names[turn] + "'s shot") + ': drag back to aim, let go to shoot.');
        }
      }

      function shoot() {
        const a = aim[turn];
        flight = { sim: logic.simulate(world, turn, a.angle, a.power, wind, { record: true }), t: 0, who: turn };
        phase = 'fly';
        drag = null;
        cpuMove = null;
        ctx.setStatus('');
      }

      function land() {
        const { sim, who } = flight;
        const other = 1 - who;
        flight = null;
        trace[who] = sim.path;
        if (sim.type !== 'out') stuck.push({ x: sim.x, y: sim.y, rot: sim.rot, who });
        const dmg = logic.DAMAGE[sim.type];
        if (dmg) {
          hp[other] = Math.max(0, hp[other] - dmg);
          const t = world.archers[other];
          pops.push({ x: t.x, y: t.y - 78, text: '−' + dmg, sub: HIT_TEXT[sim.type], t: 0, c: col[who] });
          ctx.setStatus(HIT_TEXT[sim.type] + ' ' + ctx.names[other] + (ctx.names[other] === 'You' ? ' lose ' : ' loses ') + dmg + '.');
          showScores();
        } else {
          ctx.setStatus(sim.type === 'out' ? 'Gone with the wind.' : sim.minDist < 30 ? 'So close!' : 'Missed.');
        }
        if (hp[other] <= 0) {
          phase = 'over';
          ctx.setTurn(null);
          ctx.after(1000, () => ctx.end({ winner: who }));
        } else {
          phase = 'wait';
          ctx.after(1000, () => { turn = other; startTurn(); });
        }
      }

      // ---------- input ----------

      ctx.on(canvas, 'pointerdown', (e) => {
        if (!human() || drag) return;
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        const p = point(e);
        drag = { id: e.pointerId, sx: p.x, sy: p.y, live: false };
        canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      ctx.on(canvas, 'pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id || !human()) return;
        const p = point(e);
        // Slingshot: the arrow flies opposite to the pull.
        const dx = (drag.sx - p.x) * world.archers[turn].dir, dy = drag.sy - p.y;
        const len = Math.hypot(dx, dy);
        if (len < 6) return;
        drag.live = true;
        setAim(turn, (Math.atan2(-dy, dx) * 180) / Math.PI, len / 1.3);
      });
      const release = (fire) => (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const live = drag.live;
        drag = null;
        if (fire && live && human() && aim[turn].power >= 8) shoot();
      };
      ctx.on(canvas, 'pointerup', release(true));
      ctx.on(canvas, 'pointercancel', release(false));

      ctx.on(window, 'keydown', (e) => {
        if (!human() || document.querySelector('dialog[open]')) return;
        if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
        const a = aim[turn], dir = world.archers[turn].dir, big = e.shiftKey ? 5 : 1;
        // Left always swings the bow anticlockwise, whichever way the archer faces.
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') setAim(turn, a.angle + dir * big, a.power);
        else if (e.code === 'ArrowRight' || e.code === 'KeyD') setAim(turn, a.angle - dir * big, a.power);
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') setAim(turn, a.angle, a.power + big);
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') setAim(turn, a.angle, a.power - big);
        else if (e.code === 'Space' || e.code === 'Enter') {
          if (e.repeat) return;
          // Keep a focused "New game" button from swallowing the shot.
          if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
          shoot();
        } else return;
        e.preventDefault();
      });

      // ---------- drawing ----------

      function drawBackdrop(now) {
        const sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, pal.sky[0]);
        sky.addColorStop(0.8, pal.sky[1]);
        g.fillStyle = sky;
        g.fillRect(0, 0, W, H);
        if (dark) {
          g.fillStyle = '#dfe6ff';
          stars.forEach(([x, y, r], i) => {
            g.globalAlpha = 0.35 + 0.3 * Math.sin(now / 900 + i);
            g.fillRect(x, y, r, r);
          });
          g.globalAlpha = 1;
        }
        g.fillStyle = pal.orb;
        g.beginPath();
        g.arc(W - 96, 62, dark ? 15 : 20, 0, TAU);
        g.fill();
        if (dark) {
          g.fillStyle = pal.sky[0];
          g.beginPath();
          g.arc(W - 89, 57, 13, 0, TAU);
          g.fill();
        }
        g.fillStyle = pal.cloud;
        clouds.forEach((c) => {
          g.beginPath();
          g.ellipse(c.x, c.y, 34 * c.s, 9 * c.s, 0, 0, TAU);
          g.ellipse(c.x - 16 * c.s, c.y - 6 * c.s, 16 * c.s, 9 * c.s, 0, 0, TAU);
          g.ellipse(c.x + 12 * c.s, c.y - 8 * c.s, 20 * c.s, 11 * c.s, 0, 0, TAU);
          g.fill();
        });
        // Two layers of distant hills behind the playing ground.
        [[pal.far, 215, 34, 0.011, 0], [pal.mid, 262, 22, 0.019, 1]].forEach(([c, y0, amp, freq, k]) => {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(0, H);
          for (let x = 0; x <= W; x += 8) {
            g.lineTo(x, y0 + amp * Math.sin(x * freq + world.seed[k]) + amp * 0.4 * Math.sin(x * freq * 2.7 + world.seed[2]));
          }
          g.lineTo(W, H);
          g.fill();
        });
      }

      function drawGround() {
        const soil = g.createLinearGradient(0, 150, 0, H);
        soil.addColorStop(0, pal.soil[0]);
        soil.addColorStop(1, pal.soil[1]);
        g.fillStyle = soil;
        g.fill(terrain);
        const f = world.feature;
        if (f.kind === 'tower') {
          const x0 = f.cx - f.half, w = f.half * 2;
          g.save();
          g.beginPath();
          g.rect(x0, f.top, w, H - f.top);
          g.clip();
          g.fillStyle = pal.stone;
          g.fillRect(x0, f.top, w, H);
          g.strokeStyle = pal.mortar;
          g.lineWidth = 1;
          g.beginPath();
          for (let y = f.top + 10, row = 0; y < H; y += 10, row++) {
            g.moveTo(x0, y);
            g.lineTo(x0 + w, y);
            for (let x = x0 + (row % 2 ? 7 : 14); x < x0 + w; x += 14) {
              g.moveTo(x, y - 10);
              g.lineTo(x, y);
            }
          }
          g.stroke();
          g.restore();
        }
        g.strokeStyle = pal.grass;
        g.lineWidth = 3;
        g.lineJoin = 'round';
        g.beginPath();
        for (let x = 0; x <= W; x++) {
          const inTower = f.kind === 'tower' && Math.abs(x - f.cx) <= f.half;
          if (inTower || x === 0 || (f.kind === 'tower' && x === f.cx + f.half + 1)) g.moveTo(x, world.ground[x]);
          else g.lineTo(x, world.ground[x]);
        }
        g.stroke();
      }

      function drawArrow(x, y, rot, fletch, alpha) {
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        g.globalAlpha = alpha == null ? 1 : alpha;
        g.strokeStyle = ink;
        g.lineWidth = 1.8;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(-24, 0);
        g.stroke();
        g.fillStyle = ink;
        g.beginPath();
        g.moveTo(1, 0);
        g.lineTo(-5, -2.6);
        g.lineTo(-5, 2.6);
        g.fill();
        g.strokeStyle = fletch;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-24, 0);
        g.lineTo(-28, -3.5);
        g.moveTo(-24, 0);
        g.lineTo(-28, 3.5);
        g.moveTo(-20, 0);
        g.lineTo(-24, -3.5);
        g.moveTo(-20, 0);
        g.lineTo(-24, 3.5);
        g.stroke();
        g.restore();
      }

      function drawArcher(i) {
        const a = world.archers[i], B = logic.BODY;
        const nocked = hp[i] > 0 && phase !== 'over' && !(turn === i && phase !== 'aim');
        const pulling = turn === i && phase === 'aim' && ((drag && drag.live) || cpuMove);
        const pull = pulling ? 3 + (aim[i].power / 100) * 8 : 0;
        g.save();
        g.translate(a.x, a.y);
        g.rotate(-a.dir * fall[i] * 1.45);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.strokeStyle = col[i];
        g.fillStyle = col[i];
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(-5, -1);
        g.lineTo(0, -B.legs);
        g.lineTo(5, -1);
        g.stroke();
        g.lineWidth = 5.5;
        g.beginPath();
        g.moveTo(0, -B.legs);
        g.lineTo(0, -B.torso + 3);
        g.stroke();
        g.beginPath();
        g.arc(0, -B.headY, B.headR, 0, TAU);
        g.fill();
        // Bow arm, bow and string, turned to the current aim.
        g.translate(0, -B.bow);
        g.scale(a.dir, 1);
        g.rotate((-aim[i].angle * Math.PI) / 180);
        const sx = 6.1 - pull;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, -3);
        g.lineTo(14, 0);
        g.moveTo(0, -3);
        g.lineTo(-5, 3);
        g.lineTo(sx, 0);
        g.stroke();
        g.strokeStyle = ink;
        g.lineWidth = 2.6;
        g.beginPath();
        g.arc(0, 0, 15, -1.15, 1.15);
        g.stroke();
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(6.1, -13.7);
        g.lineTo(sx, 0);
        g.lineTo(6.1, 13.7);
        g.stroke();
        g.restore();
        if (nocked) {
          const rad = (aim[i].angle * Math.PI) / 180;
          const ux = a.dir * Math.cos(rad), uy = -Math.sin(rad);
          drawArrow(a.x + ux * (sx + 25), a.y - B.bow + uy * (sx + 25), Math.atan2(uy, ux), col[i]);
        }
      }

      function drawBars() {
        [0, 1].forEach((i) => {
          const a = world.archers[i];
          const x = a.x - 24, y = a.y - 68;
          g.fillStyle = card;
          g.strokeStyle = line;
          g.lineWidth = 1;
          g.beginPath();
          g.roundRect(x, y, 48, 8, 4);
          g.fill();
          g.stroke();
          if (hp[i] > 0) {
            g.fillStyle = col[i];
            g.beginPath();
            g.roundRect(x + 1, y + 1, 46 * (hp[i] / 100), 6, 3);
            g.fill();
          }
        });
      }

      function drawDots(path, from, to, every, c, alpha, r) {
        g.fillStyle = c;
        g.globalAlpha = alpha;
        for (let k = from; k < to; k += every) {
          g.beginPath();
          g.arc(path[k * 2], path[k * 2 + 1], r, 0, TAU);
          g.fill();
        }
        g.globalAlpha = 1;
      }

      function drawAimHelp() {
        const a = world.archers[turn], s = aim[turn];
        // Only the first moment of the flight is shown; the rest is for the archer to judge.
        if (!preview) preview = logic.simulate(world, turn, s.angle, s.power, wind, { record: true, maxSteps: 78 }).path;
        drawDots(preview, 14, preview.length / 2, 9, ink, 0.6, 1.8);
        if (drag && drag.live) {
          const rad = (s.angle * Math.PI) / 180;
          const bx = a.x, by = a.y - logic.BODY.bow;
          const ex = bx - a.dir * Math.cos(rad) * s.power * 0.45, ey = by + Math.sin(rad) * s.power * 0.45;
          g.strokeStyle = col[turn];
          g.globalAlpha = 0.7;
          g.lineWidth = 2;
          g.setLineDash([5, 5]);
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(ex, ey);
          g.stroke();
          g.setLineDash([]);
          g.beginPath();
          g.arc(ex, ey, 4, 0, TAU);
          g.fillStyle = col[turn];
          g.fill();
          g.globalAlpha = 1;
        }
        const label = Math.round(s.angle) + '°  ' + Math.round(s.power) + '%';
        g.font = font(12);
        const tw = g.measureText(label).width + 16 * textScale, th = 21 * textScale;
        const cx = clamp(a.x, tw / 2 + 4, W - tw / 2 - 4), cy = a.y - 76 - th / 2;
        g.fillStyle = card;
        g.strokeStyle = col[turn];
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(cx - tw / 2, cy - th / 2, tw, th, th / 2);
        g.fill();
        g.stroke();
        g.fillStyle = ink;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(label, cx, cy + 1);
      }

      function drawWind() {
        const label = wind === 0 ? 'Calm' : 'Wind ' + Math.abs(wind);
        g.font = font(12);
        const tw = g.measureText(label).width;
        const arrow = wind === 0 ? 0 : (16 + Math.abs(wind) * 3) * Math.min(textScale, 1.5);
        const w = tw + arrow + (arrow ? 30 : 22) * textScale, h = 24 * textScale;
        const x = W / 2 - w / 2, y = 8;
        g.fillStyle = card;
        g.strokeStyle = line;
        g.lineWidth = 1;
        g.beginPath();
        g.roundRect(x, y, w, h, h / 2);
        g.fill();
        g.stroke();
        g.fillStyle = ink;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(label, x + 11 * textScale, y + h / 2 + 1);
        if (!arrow) return;
        const ax = x + 11 * textScale + tw + 8 * textScale, ay = y + h / 2;
        const from = wind > 0 ? ax : ax + arrow, to = wind > 0 ? ax + arrow : ax, d = wind > 0 ? 1 : -1;
        const head = 5 * Math.min(textScale, 1.6);
        g.strokeStyle = ink;
        g.lineWidth = 2 * Math.min(textScale, 1.6);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(from, ay);
        g.lineTo(to, ay);
        g.moveTo(to - d * head, ay - head);
        g.lineTo(to, ay);
        g.lineTo(to - d * head, ay + head);
        g.stroke();
      }

      function draw(now) {
        drawBackdrop(now);
        // Drifting specks make the wind visible across the whole sky.
        g.strokeStyle = dark ? '#cfd8ee' : '#ffffff';
        g.globalAlpha = dark ? 0.3 : 0.65;
        g.lineWidth = 1.4;
        g.lineCap = 'round';
        g.beginPath();
        motes.forEach((m) => {
          g.moveTo(m.x, m.y);
          g.lineTo(m.x - (wind * 1.3 || 0.5) * m.s, m.y - 1.2);
        });
        g.stroke();
        g.globalAlpha = 1;
        drawGround();
        const shown = phase === 'aim' || phase === 'fly' ? turn : -1;
        if (shown >= 0 && trace[shown]) drawDots(trace[shown], 0, trace[shown].length / 2, 7, col[shown], 0.34, 1.6);
        stuck.forEach((s) => drawArrow(s.x, s.y, s.rot, col[s.who]));
        drawArcher(0);
        drawArcher(1);
        drawBars();
        if (flight) {
          const p = flight.sim.path, n = p.length / 2;
          const k = Math.min(n - 1, Math.floor(flight.t * 240));
          drawDots(p, 0, k, 7, col[flight.who], 0.5, 1.6);
          const j = Math.max(0, k - 3);
          const x = p[k * 2], y = p[k * 2 + 1];
          drawArrow(x, y, k > 0 ? Math.atan2(y - p[j * 2 + 1], x - p[j * 2]) : flight.sim.rot, col[flight.who]);
          if (y < -4) {
            // Above the frame: a marker shows where the arrow is.
            g.fillStyle = col[flight.who];
            g.beginPath();
            g.moveTo(x, 4);
            g.lineTo(x - 6, 14);
            g.lineTo(x + 6, 14);
            g.fill();
          }
        }
        if (human()) drawAimHelp();
        pops.forEach((p) => {
          const a = clamp(1.6 - p.t, 0, 1);
          g.globalAlpha = a;
          g.textAlign = 'center';
          g.textBaseline = 'alphabetic';
          const x = clamp(p.x, 46 * textScale, W - 46 * textScale), y = p.y - p.t * 22;
          g.font = font(19, 800);
          g.lineWidth = 4;
          g.strokeStyle = card;
          g.strokeText(p.text, x, y);
          g.fillStyle = p.c;
          g.fillText(p.text, x, y);
          g.font = font(11);
          g.strokeText(p.sub, x, y - 21 * textScale);
          g.fillStyle = ink;
          g.fillText(p.sub, x, y - 21 * textScale);
          g.globalAlpha = 1;
        });
        drawWind();
        if (phase === 'aim' && !ctx.isCpu(turn) && !(drag && drag.live) && !trace[turn]) {
          g.font = font(12, 600);
          g.fillStyle = muted;
          g.textAlign = 'center';
          g.textBaseline = 'alphabetic';
          g.fillText('Drag back, then let go', W / 2, H - 9);
        }
      }

      ctx.onFrame((dt, now) => {
        clouds.forEach((c) => {
          c.x += (wind * 2.2 + 1.5) * c.s * dt;
          if (c.x > W + 60) c.x = -60;
          if (c.x < -60) c.x = W + 60;
        });
        motes.forEach((m) => {
          m.x += wind * 16 * m.s * dt;
          m.y += 7 * m.s * dt;
          if (m.x > W + 5) m.x = -5;
          if (m.x < -5) m.x = W + 5;
          if (m.y > H - 40) { m.y = -4; m.x = Math.random() * W; }
        });
        if (cpuMove && phase === 'aim') {
          cpuMove.t += dt / 0.75;
          const t = Math.min(1, cpuMove.t), e = t * t * (3 - 2 * t);
          aim[1].angle = cpuMove.from.angle + (cpuMove.to.angle - cpuMove.from.angle) * e;
          aim[1].power = cpuMove.from.power + (cpuMove.to.power - cpuMove.from.power) * e;
          if (cpuMove.t >= 1.35) shoot();
        }
        if (flight) {
          flight.t += dt * 1.1;
          if (flight.t * 240 >= flight.sim.path.length / 2 - 1) land();
        }
        for (let i = pops.length - 1; i >= 0; i--) {
          pops[i].t += dt;
          if (pops[i].t > 1.6) pops.splice(i, 1);
        }
        [0, 1].forEach((i) => { if (hp[i] <= 0) fall[i] = Math.min(1, fall[i] + dt * 2.5); });
        draw(now);
      });

      measure();
      showScores();
      startTurn();
    },
  });
})();
