(() => {
  'use strict';

  // ---------- simulation: no DOM in this half, so node can run it headless ----------
  const W = 480, H = 760;      // logical table size (portrait)
  const B = 14;                // rail thickness
  const RP = 17, RM = 30;      // puck and mallet radius
  const GOAL = 82;             // half-width of each goal slot
  const PUCK_MAX = 1350, WALL_E = 0.88, HIT_E = 0.8, DRAG = 0.32;
  const HOME = [{ x: W / 2, y: H - B - RM - 60 }, { x: W / 2, y: B + RM + 60 }];
  const LEVELS = {
    easy: { speed: 330, react: 0.26, err: 70, attack: 260 },
    normal: { speed: 560, react: 0.13, err: 40, attack: 420 },
    hard: { speed: 860, react: 0.05, err: 22, attack: 650 },
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  // Each mallet is confined to its own half: player 0 bottom, player 1 top.
  const limits = (i) => ({
    x0: B + RM, x1: W - B - RM,
    y0: i === 0 ? H / 2 + RM : B + RM,
    y1: i === 0 ? H - B - RM : H / 2 - RM,
  });

  function serve(s, to) {
    s.server = to;
    s.phase = 'play';
    s.idle = 0;
    s.puck.x = W / 2;
    s.puck.y = to === 0 ? H / 2 + 140 : H / 2 - 140;
    s.puck.vx = s.puck.vy = 0;
  }

  function create(target) {
    const s = {
      target, score: [0, 0], phase: 'play', timer: 0, winner: null, server: 0, idle: 0, flash: 0, lastGoal: null,
      puck: { x: 0, y: 0, vx: 0, vy: 0 },
      m: [0, 1].map((i) => ({ x: HOME[i].x, y: HOME[i].y, vx: 0, vy: 0 })),
    };
    serve(s, 0);
    return s;
  }

  function capPuck(p) {
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > PUCK_MAX) { p.vx *= PUCK_MAX / sp; p.vy *= PUCK_MAX / sp; }
  }

  // The mallet counts as immovable: the puck leaves with the mallet's velocity plus a bounce.
  function hitMallet(p, m) {
    const dx = p.x - m.x, dy = p.y - m.y;
    const d = Math.hypot(dx, dy), min = RP + RM;
    if (d >= min) return;
    const nx = d > 1e-6 ? dx / d : 0;
    const ny = d > 1e-6 ? dy / d : (m.y < H / 2 ? 1 : -1);
    p.x = m.x + nx * min;
    p.y = m.y + ny * min;
    const vn = (p.vx - m.vx) * nx + (p.vy - m.vy) * ny;
    if (vn < 0) {
      p.vx -= (1 + HIT_E) * vn * nx;
      p.vy -= (1 + HIT_E) * vn * ny;
      capPuck(p);
    }
  }

  // One end wall with its goal slot. Returns true when the puck has crossed the goal line.
  function endWall(p, top) {
    const wallY = top ? B : H - B;
    const depth = top ? B + RP - p.y : p.y - (H - B - RP);
    if (depth <= 0) return false;
    const dx = p.x - W / 2, ax = Math.abs(dx);
    if (ax >= GOAL) {
      p.y = top ? B + RP : H - B - RP;
      if (top ? p.vy < 0 : p.vy > 0) p.vy = -p.vy * WALL_E;
      return false;
    }
    if (ax > GOAL - RP) {
      // Clipping a goal post: bounce off the post's corner point.
      const px = W / 2 + (dx < 0 ? -GOAL : GOAL);
      const ex = p.x - px, ey = p.y - wallY;
      const d = Math.hypot(ex, ey);
      if (d < RP) {
        const nx = d > 1e-6 ? ex / d : (dx < 0 ? 1 : -1);
        const ny = d > 1e-6 ? ey / d : 0;
        p.x = px + nx * RP;
        p.y = wallY + ny * RP;
        const vn = p.vx * nx + p.vy * ny;
        if (vn < 0) { p.vx -= (1 + WALL_E) * vn * nx; p.vy -= (1 + WALL_E) * vn * ny; }
      }
    }
    return top ? p.y <= B : p.y >= H - B;
  }

  // Returns the scorer's index, or -1.
  function walls(p) {
    const L = B + RP, R = W - B - RP;
    if (p.x < L) { p.x = L; if (p.vx < 0) p.vx = -p.vx * WALL_E; }
    else if (p.x > R) { p.x = R; if (p.vx > 0) p.vx = -p.vx * WALL_E; }
    if (endWall(p, true)) return 0;
    if (endWall(p, false)) return 1;
    return -1;
  }

  // If the puck is wedged between a mallet and a wall, the mallet gives way (never the wall).
  function giveWay(m, p, i) {
    const dx = p.x - m.x, dy = p.y - m.y;
    const d = Math.hypot(dx, dy), min = RP + RM;
    if (d >= min - 0.01 || d < 1e-6) return;
    const lim = limits(i);
    m.x = clamp(p.x - (dx / d) * min, lim.x0, lim.x1);
    m.y = clamp(p.y - (dy / d) * min, lim.y0, lim.y1);
  }

  function goal(s, scorer) {
    s.score[scorer] += 1;
    s.lastGoal = scorer;
    s.flash = 1;
    s.puck.vx = s.puck.vy = 0;
    if (s.score[scorer] >= s.target) {
      s.phase = 'over';
      s.winner = scorer;
    } else {
      s.phase = 'goal';
      s.timer = 1.1;
      s.server = 1 - scorer; // whoever conceded gets the puck
    }
  }

  // inputs[i]: { x, y, max } (follow a point, speed-capped), { dx, dy, speed } (keyboard) or null (hold still).
  function step(s, dt, inputs, rng) {
    if (s.phase === 'over' || !(dt > 0)) return;
    const p = s.puck;
    const want = [0, 1].map((i) => {
      const inp = inputs[i], m = s.m[i];
      if (!inp) return { vx: 0, vy: 0 };
      if (inp.dx !== undefined) {
        const l = Math.hypot(inp.dx, inp.dy);
        return l ? { vx: (inp.dx / l) * inp.speed, vy: (inp.dy / l) * inp.speed } : { vx: 0, vy: 0 };
      }
      const dx = inp.x - m.x, dy = inp.y - m.y, d = Math.hypot(dx, dy);
      if (d < 0.01) return { vx: 0, vy: 0 };
      const sp = Math.min(inp.max, d / dt);
      return { vx: (dx / d) * sp, vy: (dy / d) * sp };
    });
    // Sub-step so that nothing moves more than ~3px relative to anything else: no tunnelling.
    const fastest = Math.hypot(p.vx, p.vy) + Math.max(Math.hypot(want[0].vx, want[0].vy), Math.hypot(want[1].vx, want[1].vy));
    const n = clamp(Math.ceil((fastest * dt) / 3), 1, 80);
    const h = dt / n;
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < 2; i++) {
        const m = s.m[i], lim = limits(i), ox = m.x, oy = m.y;
        m.x = clamp(m.x + want[i].vx * h, lim.x0, lim.x1);
        m.y = clamp(m.y + want[i].vy * h, lim.y0, lim.y1);
        m.vx = (m.x - ox) / h;
        m.vy = (m.y - oy) / h;
      }
      if (s.phase !== 'play') continue;
      p.x += p.vx * h;
      p.y += p.vy * h;
      hitMallet(p, s.m[0]);
      hitMallet(p, s.m[1]);
      const scorer = walls(p);
      if (scorer >= 0) { goal(s, scorer); if (s.phase === 'over') return; continue; }
      giveWay(s.m[0], p, 0);
      giveWay(s.m[1], p, 1);
    }
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt);
    if (s.phase === 'goal') {
      s.timer -= dt;
      if (s.timer <= 0) serve(s, s.server);
      return;
    }
    const f = Math.exp(-DRAG * dt);
    p.vx *= f;
    p.vy *= f;
    capPuck(p);
    // A puck that dies against a rail (worst case: in a corner, where no mallet can get behind it)
    // drifts back out, as it would on a real air table.
    const sp = Math.hypot(p.vx, p.vy);
    const onRail = p.x < B + RP + 5 || p.x > W - B - RP - 5 || p.y < B + RP + 5 || p.y > H - B - RP - 5;
    s.idle = sp < 30 && onRail ? s.idle + dt : 0;
    if (s.idle > 1.2) {
      s.idle = 0;
      const tx = W / 2 + (rng() - 0.5) * 80, ty = p.y < H / 2 ? H * 0.27 : H * 0.73;
      const d = Math.hypot(tx - p.x, ty - p.y) || 1;
      p.vx = ((tx - p.x) / d) * 170;
      p.vy = ((ty - p.y) / d) * 170;
    }
  }

  // ---------- computer opponent (top mallet) ----------
  function newAi(level) {
    return { lvl: LEVELS[level] || LEVELS.normal, t: 0, tx: HOME[1].x, ty: HOME[1].y, stuck: 0, back: 0, dither: 0, charge: 0, bx: 0, by: 0, err: 0, aim: 0, incoming: false, attacking: false };
  }

  // Reflect a predicted x back and forth between the side rails.
  function fold(x) {
    const lo = B + RP, span = W - 2 * (B + RP);
    let t = (x - lo) % (2 * span);
    if (t < 0) t += 2 * span;
    return lo + (t > span ? 2 * span - t : t);
  }

  function decide(s, ai, rng) {
    const L = ai.lvl, m = s.m[1], p = s.puck, lim = limits(1);
    const homeY = B + RM + 56;
    const go = (x, y) => { ai.tx = clamp(x, lim.x0, lim.x1); ai.ty = clamp(y, lim.y0, lim.y1); };
    if (s.phase !== 'play') { ai.incoming = ai.attacking = false; go(W / 2, homeY); return; }
    const sp = Math.hypot(p.vx, p.vy);
    const inHalf = p.y < H / 2 + 6;
    if (p.vy < -40 && (!inHalf || sp > L.attack)) {
      // Defend: stand where the puck's path (with rail bounces) crosses our guard line.
      ai.attacking = false;
      if (p.y <= m.y + 4) { go(clamp(p.x, W / 2 - GOAL, W / 2 + GOAL), B + RM + 2); return; } // it got behind us: cover the mouth
      if (!ai.incoming) { ai.incoming = true; ai.err = (rng() * 2 - 1) * L.err * (0.5 + sp / 900); } // fast shots are harder to read
      const guardY = B + RM + 44;
      const x = fold(p.x + (p.vx * (guardY - p.y)) / p.vy) + ai.err;
      go(W / 2 + clamp(x - W / 2, -(GOAL + 30), GOAL + 30), guardY);
      return;
    }
    ai.incoming = false;
    if (inHalf && sp <= L.attack && p.vy < 150) {
      // Attack: get behind the puck on the line to the far goal, then drive through it.
      if (!ai.attacking) { ai.attacking = true; ai.aim = (rng() * 2 - 1) * GOAL * 0.8; }
      const qx = p.x + p.vx * 0.08, qy = p.y + p.vy * 0.08;
      let dx = W / 2 + ai.aim - qx, dy = H - B - qy;
      if (qy - RP - RM < B + RM + 2) { dx = (qx < W / 2 ? 1 : -1); dy = 0.3; } // puck on our back rail: sweep it sideways instead
      const dl = Math.hypot(dx, dy);
      dx /= dl; dy /= dl;
      const rx = qx - m.x, ry = qy - m.y;
      const along = rx * dx + ry * dy, side = rx * dy - ry * dx;
      if (along > 0 && Math.abs(side) < 16) { go(qx + dx * 46, qy + dy * 46); return; }
      if (along <= 0 && Math.abs(side) < RP + RM + 10) {
        // We are in front of the puck: step round it rather than knocking it towards our own goal.
        let sg = side >= 0 ? -1 : 1; // the side of the puck we are already on
        const off = RP + RM + 14;
        let wx = qx + dy * sg * off - dx * 12;
        if (wx < lim.x0 || wx > lim.x1) { sg = -sg; wx = qx + dy * sg * off - dx * 12; }
        go(wx, qy - dx * sg * off - dy * 12);
        return;
      }
      go(qx - dx * (RP + RM + 6), qy - dy * (RP + RM + 6));
      return;
    }
    ai.attacking = false;
    go(W / 2 + (p.x - W / 2) * 0.4, homeY);
  }

  function cpuInput(s, ai, dt, rng) {
    const L = ai.lvl, m = s.m[1], p = s.puck;
    // Unstick rule: leaning on a nearly still puck means we are pinning it; back off and come again.
    const pinning = s.phase === 'play' && ai.back <= 0 && Math.hypot(p.vx, p.vy) < 90 && Math.hypot(p.x - m.x, p.y - m.y) < RP + RM + 8;
    ai.stuck = pinning ? ai.stuck + dt : Math.max(0, ai.stuck - 2 * dt);
    if (ai.stuck > 0.45) {
      ai.stuck = 0;
      ai.back = 0.45 + rng() * 0.25;
      ai.bx = W / 2 + (rng() - 0.5) * 200;
      ai.by = B + RM + 30 + rng() * 120;
      if (Math.hypot(ai.bx - p.x, ai.by - p.y) < 110) ai.bx = W - ai.bx;
      ai.attacking = false;
      ai.t = 0;
    }
    if (ai.back > 0) {
      ai.back -= dt;
      return { x: ai.bx, y: ai.by, max: L.speed };
    }
    // Second unstick rule: if we are standing still next to a dead puck in our half (the planned
    // approach point was out of reach), stop being clever and just go and hit it.
    const dithering = s.phase === 'play' && p.y < H / 2 + 6 && Math.hypot(p.vx, p.vy) < 60 && Math.hypot(m.vx, m.vy) < 20;
    ai.dither = dithering ? ai.dither + dt : 0;
    if (ai.dither > 0.6) { ai.dither = 0; ai.charge = 0.5; }
    if (ai.charge > 0) {
      ai.charge -= dt;
      ai.t = 0;
      return { x: p.x, y: p.y, max: L.speed };
    }
    ai.t -= dt;
    if (ai.t <= 0) { ai.t = L.react; decide(s, ai, rng); }
    return { x: ai.tx, y: ai.ty, max: L.speed };
  }

  const Sim = { W, H, B, RP, RM, GOAL, PUCK_MAX, LEVELS, create, step, newAi, cpuInput, limits };
  if (typeof window === 'undefined') { module.exports = Sim; return; }

  // ---------- page ----------
  const KEY_SPEED = 560, DRAG_MAX = 1500;
  const KEYSETS = [
    { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' },
    { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' },
  ];

  window.Duo.init({
    id: 'airhockey', title: 'Air Hockey',
    accent: '#0e86a8', accentDark: '#43c6e8',
    players: ['Bottom', 'Top'],
    keys: true,
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'target', label: 'First to', value: '7', choices: [['5', '5'], ['7', '7'], ['11', '11']] },
    ],
    help: '<p>Knock the puck into the other player\'s goal. First to the target score wins.</p><ul>' +
      '<li>Drag inside your own half to move your mallet. Two people can drag at the same time, one at each end of the screen.</li>' +
      '<li>Keyboard: bottom player <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>, top player the arrow keys.</li>' +
      '<li>Mallets cannot cross the centre line. A moving mallet passes its speed on to the puck.</li>' +
      '<li>After a goal the puck is served to whoever let it in.</li></ul>',
    start(ctx) {
      const cv = ctx.canvas(W, H);
      const g = cv.g;
      cv.canvas.classList.add('airhockey-table');
      const css = getComputedStyle(document.documentElement);
      const col = (n) => css.getPropertyValue(n).trim();
      const P = [col('--p0'), col('--p1')];
      const accent = col('--accent');
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      const C = dark
        ? { rail: '#2a3646', top: '#1e2b3a', bottom: '#151e2a', puck: '#f1f5f9', puckEdge: '#b8c4d2', gloss: 0.05 }
        : { rail: '#c9d3dc', top: '#fbfdfe', bottom: '#e2edf4', puck: '#1c2531', puckEdge: '#000', gloss: 0.5 };

      const s = create(Number(ctx.opt.target) || 7);
      const ai = ctx.cpu ? newAi(ctx.opt.level) : null;
      const ptrs = new Map(); // pointerId -> { player, x, y }; insertion order = age
      const say = (i, verb) => ctx.names[i] + (ctx.names[i] === 'You' ? ' ' + verb : ' ' + verb + 's');

      ctx.setScore(0, 0);
      ctx.setScore(1, 0);
      ctx.setTurn(null);
      ctx.setStatus(ctx.cpu
        ? 'Drag your mallet in the bottom half. First to ' + s.target + '.'
        : 'Each drag a mallet in your own half. First to ' + s.target + '.');

      ctx.on(cv.canvas, 'pointerdown', (e) => {
        const pt = cv.point(e);
        // A pointer belongs to the half it started in; against the computer every pointer is yours.
        const player = ctx.cpu ? 0 : pt.y >= H / 2 ? 0 : 1;
        ptrs.set(e.pointerId, { player, x: pt.x, y: pt.y });
        try { cv.canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        e.preventDefault();
      });
      ctx.on(cv.canvas, 'pointermove', (e) => {
        const rec = ptrs.get(e.pointerId);
        if (!rec) return;
        const pt = cv.point(e);
        rec.x = pt.x;
        rec.y = pt.y;
      });
      const drop = (e) => ptrs.delete(e.pointerId);
      ctx.on(cv.canvas, 'pointerup', drop);
      ctx.on(cv.canvas, 'pointercancel', drop);
      ctx.on(cv.canvas, 'contextmenu', (e) => e.preventDefault());

      function humanInput(i) {
        const sets = ctx.cpu ? KEYSETS : [KEYSETS[i]]; // alone, either key set drives your mallet
        let dx = 0, dy = 0;
        sets.forEach((k) => {
          dx += (ctx.keys.has(k.right) ? 1 : 0) - (ctx.keys.has(k.left) ? 1 : 0);
          dy += (ctx.keys.has(k.down) ? 1 : 0) - (ctx.keys.has(k.up) ? 1 : 0);
        });
        if (dx || dy) return { dx, dy, speed: KEY_SPEED };
        let rec = null;
        ptrs.forEach((r) => { if (r.player === i) rec = r; }); // newest finger wins
        return rec ? { x: rec.x, y: rec.y, max: DRAG_MAX } : null;
      }

      function circle(x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }

      function mallet(m, colour) {
        g.save();
        g.shadowColor = 'rgba(0,0,0,.35)';
        g.shadowBlur = 10;
        g.shadowOffsetY = 4;
        g.fillStyle = colour;
        circle(m.x, m.y, RM);
        g.fill();
        g.restore();
        g.globalAlpha = 0.22;
        g.fillStyle = '#000';
        circle(m.x, m.y, RM - 7);
        g.fill();
        g.globalAlpha = 1;
        g.fillStyle = colour;
        circle(m.x, m.y, RM - 16);
        g.fill();
        g.globalAlpha = 0.45;
        g.fillStyle = '#fff';
        circle(m.x - 4, m.y - 5, 6);
        g.fill();
        g.globalAlpha = 0.3;
        g.strokeStyle = '#fff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(m.x, m.y, RM - 3, Math.PI * 1.05, Math.PI * 1.6);
        g.stroke();
        g.globalAlpha = 1;
      }

      function scoreMark(i) {
        g.save();
        g.translate(W / 2, i === 0 ? H / 2 + 150 : H / 2 - 150);
        if (i === 1 && !ctx.cpu) g.rotate(Math.PI); // readable from the far end of the table
        g.globalAlpha = 0.13;
        g.fillStyle = P[i];
        g.font = '800 120px "Avenir Next", "Segoe UI", system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(s.score[i]), 0, 0);
        g.restore();
      }

      function draw() {
        g.clearRect(0, 0, W, H);
        g.fillStyle = C.rail;
        g.beginPath();
        g.roundRect(0, 0, W, H, 22);
        g.fill();
        const surf = g.createLinearGradient(0, B, 0, H - B);
        surf.addColorStop(0, C.top);
        surf.addColorStop(1, C.bottom);
        g.fillStyle = surf;
        g.beginPath();
        g.roundRect(B, B, W - 2 * B, H - 2 * B, 6);
        g.fill();

        // Goal slots, lit in the scorer's colour for a moment after a goal.
        [0, 1].forEach((scorer) => {
          const y = scorer === 0 ? 0 : H - B;
          g.fillStyle = '#0a0e13';
          g.fillRect(W / 2 - GOAL, y, GOAL * 2, B);
          if (s.flash > 0 && s.lastGoal === scorer) {
            g.globalAlpha = s.flash;
            g.fillStyle = P[scorer];
            g.fillRect(W / 2 - GOAL, y, GOAL * 2, B);
            g.globalAlpha = 1;
          }
        });

        // Markings: each half in its owner's colour.
        g.save();
        g.beginPath();
        g.rect(B, B, W - 2 * B, H - 2 * B);
        g.clip();
        g.lineWidth = 3;
        g.globalAlpha = 0.4;
        g.strokeStyle = P[1];
        g.beginPath();
        g.arc(W / 2, B, GOAL + 22, 0, Math.PI);
        g.stroke();
        g.beginPath();
        g.arc(W / 2, H / 2, 62, Math.PI, Math.PI * 2);
        g.stroke();
        g.strokeStyle = P[0];
        g.beginPath();
        g.arc(W / 2, H - B, GOAL + 22, Math.PI, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(W / 2, H / 2, 62, 0, Math.PI);
        g.stroke();
        g.strokeStyle = accent;
        g.globalAlpha = 0.55;
        g.beginPath();
        g.moveTo(B, H / 2);
        g.lineTo(W - B, H / 2);
        g.stroke();
        g.fillStyle = accent;
        circle(W / 2, H / 2, 6);
        g.fill();
        g.globalAlpha = 1;
        scoreMark(0);
        scoreMark(1);
        // Gloss: a soft diagonal sheen across the surface.
        const sheen = g.createLinearGradient(0, 0, W, H * 0.7);
        sheen.addColorStop(0.18, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.32, 'rgba(255,255,255,' + C.gloss + ')');
        sheen.addColorStop(0.44, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.6, 'rgba(255,255,255,' + C.gloss * 0.5 + ')');
        sheen.addColorStop(0.68, 'rgba(255,255,255,0)');
        g.fillStyle = sheen;
        g.fillRect(B, B, W - 2 * B, H - 2 * B);
        g.restore();

        if (s.phase === 'play') {
          const p = s.puck;
          g.save();
          g.shadowColor = accent;
          g.shadowBlur = 22;
          g.fillStyle = C.puck;
          circle(p.x, p.y, RP);
          g.fill();
          g.fill(); // twice: a stronger glow without a bigger blur
          g.restore();
          g.strokeStyle = accent;
          g.lineWidth = 2.5;
          circle(p.x, p.y, RP - 5);
          g.stroke();
          g.globalAlpha = 0.25;
          g.strokeStyle = C.puckEdge;
          g.lineWidth = 1;
          circle(p.x, p.y, RP - 0.5);
          g.stroke();
          g.globalAlpha = 1;
        } else if (s.flash > 0 && s.lastGoal != null) {
          // Ripple out of the goal that was just scored in.
          const y = s.lastGoal === 0 ? B : H - B;
          g.globalAlpha = s.flash * 0.7;
          g.strokeStyle = P[s.lastGoal];
          g.lineWidth = 5;
          g.beginPath();
          g.arc(W / 2, y, 30 + (1 - s.flash) * 150, s.lastGoal === 0 ? 0 : Math.PI, s.lastGoal === 0 ? Math.PI : Math.PI * 2);
          g.stroke();
          g.globalAlpha = 1;
        }
        mallet(s.m[0], P[0]);
        mallet(s.m[1], P[1]);
      }

      ctx.onFrame((dt) => {
        if (!ctx.over) {
          const before = s.score[0] + s.score[1];
          const wasGoal = s.phase === 'goal';
          step(s, dt, [humanInput(0), ai ? cpuInput(s, ai, dt, Math.random) : humanInput(1)], Math.random);
          if (s.score[0] + s.score[1] !== before) {
            const scorer = s.lastGoal;
            ctx.setScore(0, s.score[0]);
            ctx.setScore(1, s.score[1]);
            if (s.phase === 'over') {
              ctx.setStatus('Final score ' + s.score[0] + ' : ' + s.score[1] + '.');
              ctx.end({ winner: s.winner });
            } else {
              ctx.setTurn(s.server);
              ctx.setStatus(say(scorer, 'score') + '! ' + say(s.server, 'serve') + '.');
            }
          } else if (wasGoal && s.phase === 'play') {
            ctx.setTurn(null);
            const lead = Math.max(s.score[0], s.score[1]);
            ctx.setStatus(lead === s.target - 1 ? 'Match point.' : 'First to ' + s.target + '.');
          }
        } else if (s.flash > 0) {
          s.flash = Math.max(0, s.flash - dt);
        }
        draw();
      });
      draw();
    },
  });
})();
