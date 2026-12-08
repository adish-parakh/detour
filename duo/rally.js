(() => {
  'use strict';

  // ---------- simulation: no DOM in this half, so node can run it headless ----------
  const W = 800, H = 480;          // logical court size (landscape)
  const R = 9;                     // ball radius
  const PX = 26, PW = 14;          // paddle inset from its end wall, and thickness
  const PH = 86, PH_MIN = 40;      // paddle height, and the floor on the Shrinking court
  const EDGE = 4;                  // gap kept between a paddle and the side walls
  const BASE = 370, MAX = 900, GAIN = 1.045; // ball speed: at serve, cap, growth per paddle hit
  const MAX_ANGLE = 1.05, MIN_FWD = 0.4;     // steepest paddle return (rad); least sideways share after a pillar
  const COUNT = 1.8;               // serve countdown, seconds (shown as 3-2-1)
  const PILLARS = [{ x: W / 2, y: 132, r: 24 }, { x: W / 2, y: H - 132, r: 24 }];
  const LEVELS = {
    easy: { speed: 300, react: 0.3, err: 150 },
    normal: { speed: 430, react: 0.16, err: 90 },
    hard: { speed: 580, react: 0.07, err: 60 },
  };

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const faceX = (i) => (i === 0 ? PX + PW : W - PX - PW); // the side of paddle i that the ball hits

  function startServe(s, towards) {
    s.phase = 'serve';
    s.timer = COUNT;
    s.serveTo = towards;
    s.hits = 0;
    s.ball.x = W / 2;
    s.ball.y = H / 2;
    s.ball.vx = s.ball.vy = 0;
    s.ball.speed = BASE;
    for (let i = 0; i < 2; i++) {
      const p = s.pad[i];
      p.h = PH; // the Shrinking court starts every point at full size
      p.y = clamp(p.y, PH / 2 + EDGE, H - PH / 2 - EDGE);
    }
  }

  function create(opts, rng) {
    const s = {
      target: opts.target, court: opts.court || 'classic',
      score: [0, 0], phase: 'serve', timer: 0, serveTo: 0, hits: 0, longest: 0, winner: null, lastPoint: null, flash: 0,
      ball: { x: 0, y: 0, vx: 0, vy: 0, speed: BASE },
      pad: [0, 1].map(() => ({ y: H / 2, h: PH, vy: 0 })),
      pillars: opts.court === 'pillars' ? PILLARS : [],
    };
    startServe(s, rng() < 0.5 ? 0 : 1);
    return s;
  }

  function launch(s, rng) {
    const a = (rng() * 2 - 1) * 0.4;
    const b = s.ball;
    b.vx = (s.serveTo === 0 ? -1 : 1) * Math.cos(a) * b.speed;
    b.vy = Math.sin(a) * b.speed;
    s.phase = 'play';
  }

  function point(s, i) {
    s.score[i] += 1;
    s.lastPoint = i;
    s.flash = 1;
    if (s.score[i] >= s.target && s.score[i] - s.score[1 - i] >= 2) {
      s.phase = 'over';
      s.winner = i;
      s.ball.vx = s.ball.vy = 0;
    } else {
      startServe(s, 1 - i); // serve towards whoever lost the point
    }
  }

  // Ball against the side walls and pillars only. Shared with the computer's look-ahead.
  function bounce(b, pillars) {
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
    else if (b.y > H - R) { b.y = H - R; b.vy = -Math.abs(b.vy); }
    for (let k = 0; k < pillars.length; k++) {
      const c = pillars[k];
      const dx = b.x - c.x, dy = b.y - c.y, d = Math.hypot(dx, dy), min = c.r + R;
      if (d >= min) continue;
      const nx = d > 1e-6 ? dx / d : (b.vx > 0 ? -1 : 1), ny = d > 1e-6 ? dy / d : 0;
      b.x = c.x + nx * min;
      b.y = c.y + ny * min;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= 2 * vn * nx;
        b.vy -= 2 * vn * ny;
        // Never let a pillar leave the ball rattling straight up and down between it and a wall.
        const sp = Math.hypot(b.vx, b.vy) || 1;
        if (Math.abs(b.vx) < MIN_FWD * sp) {
          const dir = b.vx !== 0 ? Math.sign(b.vx) : (nx >= 0 ? 1 : -1);
          b.vx = dir * MIN_FWD * sp;
          b.vy = (b.vy < 0 ? -1 : 1) * Math.sqrt(sp * sp - b.vx * b.vx);
        }
      }
    }
  }

  function paddleHit(s, i) {
    const b = s.ball, pad = s.pad[i];
    const half = pad.h / 2 + R;
    if (Math.abs(b.y - pad.y) > half) return false;
    if (i === 0 ? !(b.vx < 0 && b.x - R <= faceX(0) && b.x >= PX) : !(b.vx > 0 && b.x + R >= faceX(1) && b.x <= W - PX)) return false;
    b.x = faceX(i) + (i === 0 ? R : -R);
    s.hits += 1;
    if (s.hits > s.longest) s.longest = s.hits;
    b.speed = Math.min(MAX, b.speed * GAIN);
    // Where it strikes sets the angle; a moving paddle drags the ball with it (spin).
    const rel = clamp((b.y - pad.y) / half, -1, 1);
    const along = Math.cos(rel * 0.87) * b.speed;
    const across = Math.sin(rel * 0.87) * b.speed + pad.vy * 0.22;
    const a = clamp(Math.atan2(across, along), -MAX_ANGLE, MAX_ANGLE);
    b.vx = (i === 0 ? 1 : -1) * Math.cos(a) * b.speed;
    b.vy = Math.sin(a) * b.speed;
    if (s.court === 'shrinking' && s.hits >= 6) {
      for (let k = 0; k < 2; k++) {
        const p = s.pad[k];
        p.h = Math.max(PH_MIN, p.h - 5);
      }
    }
    return true;
  }

  // inputs[i]: { y, max } (follow a height, speed-capped), { dy, speed } (keyboard) or null (hold still).
  function step(s, dt, inputs, rng) {
    if (s.phase === 'over' || !(dt > 0)) return;
    const want = [0, 1].map((i) => {
      const inp = inputs[i];
      if (!inp) return 0;
      if (inp.dy !== undefined) return clamp(inp.dy, -1, 1) * inp.speed;
      const d = inp.y - s.pad[i].y;
      return Math.abs(d) < 0.01 ? 0 : Math.sign(d) * Math.min(inp.max, Math.abs(d) / dt);
    });
    const b = s.ball;
    // Sub-step so the ball never moves more than ~4px at a time: it cannot skip through a paddle.
    const n = clamp(Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 4), 1, 60);
    const h = dt / n;
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < 2; i++) {
        const p = s.pad[i], oy = p.y;
        p.y = clamp(p.y + want[i] * h, p.h / 2 + EDGE, H - p.h / 2 - EDGE);
        p.vy = (p.y - oy) / h;
      }
      if (s.phase !== 'play') continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      bounce(b, s.pillars);
      if (!paddleHit(s, 0)) paddleHit(s, 1);
      if (b.x < -R) point(s, 1);
      else if (b.x > W + R) point(s, 0);
      if (s.phase === 'over') return;
    }
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 1.6);
    if (s.phase === 'serve') {
      s.timer -= dt;
      if (s.timer <= 0) launch(s, rng);
    }
  }

  // ---------- computer opponent ----------
  function newAi(level) {
    return { lvl: LEVELS[level] || LEVELS.normal, t: 0, y: H / 2, err: 0, seen: -1 };
  }

  // Fly a copy of the ball forward (walls and pillars included) to the height at which it reaches paddle i.
  function predict(s, i) {
    const b = { x: s.ball.x, y: s.ball.y, vx: s.ball.vx, vy: s.ball.vy };
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 1) return null;
    const h = 5 / sp, goalX = faceX(i) + (i === 0 ? R : -R);
    for (let k = 0; k < 600; k++) {
      b.x += b.vx * h;
      b.y += b.vy * h;
      bounce(b, s.pillars);
      if (i === 0 ? b.x <= goalX : b.x >= goalX) return b.y;
      if (i === 0 ? b.x > W - PX : b.x < PX) return null; // a pillar sent it back the other way
    }
    return null;
  }

  function cpuInput(s, ai, i, dt, rng) {
    const L = ai.lvl, b = s.ball, pad = s.pad[i];
    const coming = s.phase === 'play' && (i === 0 ? b.vx < 0 : b.vx > 0);
    // One misjudgement per incoming shot. It grows with ball speed, so even Hard, which reads slow
    // balls almost perfectly, starts missing once a rally has wound the pace up.
    const shot = s.score[0] + s.score[1] + s.hits * 100;
    if (coming && ai.seen !== shot) {
      ai.seen = shot;
      ai.err = (rng() + rng() - 1) * L.err * (0.1 + b.speed / MAX);
      ai.t = L.react; // takes a moment to read the new shot
    }
    ai.t -= dt;
    if (ai.t <= 0) {
      ai.t = L.react;
      const y = coming ? predict(s, i) : null;
      ai.y = y == null ? H / 2 + (b.y - H / 2) * 0.3 : y + ai.err;
    }
    return Math.abs(ai.y - pad.y) < 5 ? null : { y: ai.y, max: L.speed };
  }

  const Sim = { W, H, R, PX, PW, PH, PH_MIN, MAX, BASE, COUNT, LEVELS, PILLARS, create, step, newAi, cpuInput, faceX };
  if (typeof window === 'undefined') { module.exports = Sim; return; }

  // ---------- page ----------
  const KEY_SPEED = 540, DRAG_MAX = 1300;
  const KEYSETS = [{ up: 'KeyW', down: 'KeyS' }, { up: 'ArrowUp', down: 'ArrowDown' }];

  window.Duo.init({
    id: 'rally', title: 'Rally',
    accent: '#c9571f', accentDark: '#ff9a5c',
    players: ['Left', 'Right'],
    keys: true,
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'target', label: 'First to', value: '7', choices: [['5', '5'], ['7', '7'], ['11', '11']] },
      { id: 'court', label: 'Court', value: 'classic', choices: [['classic', 'Classic'], ['pillars', 'Pillars'], ['shrinking', 'Shrinking']] },
    ],
    help: '<p>Keep the ball out of your end. Miss it and the other player scores. First to the target wins, but you must lead by two.</p><ul>' +
      '<li>Left paddle: <kbd>W</kbd> / <kbd>S</kbd>. Right paddle: <kbd>↑</kbd> / <kbd>↓</kbd>. On a touch screen, drag up and down in your own half; both players can drag at once.</li>' +
      '<li>The ball leaves at a sharper angle the nearer it strikes the end of your paddle, and a moving paddle adds spin.</li>' +
      '<li>Every hit makes the ball a little faster. Each point starts with a countdown and is served towards whoever lost the last one.</li>' +
      '<li><b>Pillars</b> puts two bumpers in the middle. <b>Shrinking</b> trims both paddles on every hit from the sixth of a rally.</li></ul>',
    start(ctx) {
      const cv = ctx.canvas(W, H);
      const g = cv.g;
      cv.canvas.classList.add('rally-court');
      const css = getComputedStyle(document.documentElement);
      const col = (n) => css.getPropertyValue(n).trim();
      const P = [col('--p0'), col('--p1')];
      const accent = col('--accent'), ink = col('--ink'), card = col('--card'), bg = col('--bg'), line = col('--line');
      const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

      const s = create({ target: Number(ctx.opt.target) || 7, court: ctx.opt.court }, Math.random);
      const ai = ctx.cpu ? newAi(ctx.opt.level) : null;
      const ptrs = new Map(); // pointerId -> { player, y }; insertion order = age
      const trail = [];
      const say = (i, verb) => ctx.names[i] + (ctx.names[i] === 'You' ? ' ' + verb : ' ' + verb + 's');

      ctx.setScore(0, 0);
      ctx.setScore(1, 0);
      ctx.setTurn(s.serveTo);
      ctx.setStatus(ctx.cpu
        ? 'Move with W and S, the arrow keys, or drag. First to ' + s.target + ', win by two.'
        : 'First to ' + s.target + ', win by two.');

      ctx.on(cv.canvas, 'pointerdown', (e) => {
        const pt = cv.point(e);
        // A pointer belongs to the half it started in; against the computer every pointer is yours.
        ptrs.set(e.pointerId, { player: ctx.cpu ? 0 : pt.x < W / 2 ? 0 : 1, y: pt.y });
        try { cv.canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        e.preventDefault();
      });
      ctx.on(cv.canvas, 'pointermove', (e) => {
        const rec = ptrs.get(e.pointerId);
        if (rec) rec.y = cv.point(e).y;
      });
      const drop = (e) => ptrs.delete(e.pointerId);
      ctx.on(cv.canvas, 'pointerup', drop);
      ctx.on(cv.canvas, 'pointercancel', drop);
      ctx.on(cv.canvas, 'contextmenu', (e) => e.preventDefault());

      function humanInput(i) {
        const sets = ctx.cpu ? KEYSETS : [KEYSETS[i]]; // alone, either key set drives your paddle
        let dy = 0;
        sets.forEach((k) => { dy += (ctx.keys.has(k.down) ? 1 : 0) - (ctx.keys.has(k.up) ? 1 : 0); });
        if (dy) return { dy, speed: KEY_SPEED };
        let rec = null;
        ptrs.forEach((r) => { if (r.player === i) rec = r; }); // newest finger wins
        return rec ? { y: rec.y, max: DRAG_MAX } : null;
      }

      function statusLine() {
        const [a, b] = s.score;
        const lead = a > b ? 0 : 1;
        if (a !== b && s.score[lead] >= s.target - 1 && s.score[lead] - s.score[1 - lead] >= 1) return 'Game point for ' + (ctx.names[lead] === 'You' ? 'you' : ctx.names[lead]) + '.';
        if (a === b && a >= s.target - 1) return 'Level at ' + a + '. Two clear points needed.';
        return 'First to ' + s.target + ', win by two.';
      }

      function draw() {
        g.clearRect(0, 0, W, H);
        const floor = g.createLinearGradient(0, 0, 0, H);
        floor.addColorStop(0, card);
        floor.addColorStop(1, bg);
        g.fillStyle = floor;
        g.beginPath();
        g.roundRect(0, 0, W, H, 18);
        g.fill();
        g.save();
        g.clip();
        // Each end is tinted in its owner's colour; it lights up when a point is lost there.
        [0, 1].forEach((i) => {
          const lost = s.flash > 0 && s.lastPoint === 1 - i;
          const x0 = i === 0 ? 0 : W, x1 = i === 0 ? 150 : W - 150;
          const tint = g.createLinearGradient(x0, 0, x1, 0);
          tint.addColorStop(0, P[i]);
          tint.addColorStop(1, 'rgba(0,0,0,0)');
          g.globalAlpha = 0.12 + (lost ? s.flash * 0.5 : 0);
          g.fillStyle = tint;
          g.fillRect(Math.min(x0, x1), 0, 150, H);
        });
        g.globalAlpha = 1;
        g.strokeStyle = line;
        g.lineWidth = 3;
        g.setLineDash([14, 12]);
        g.beginPath();
        g.moveTo(W / 2, 8);
        g.lineTo(W / 2, H - 8);
        g.stroke();
        g.setLineDash([]);
        g.beginPath();
        g.arc(W / 2, H / 2, 64, 0, Math.PI * 2);
        g.stroke();

        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '800 130px ' + FONT;
        g.globalAlpha = 0.14;
        [0, 1].forEach((i) => {
          g.fillStyle = P[i];
          g.fillText(String(s.score[i]), i === 0 ? W * 0.27 : W * 0.73, H / 2 + 6);
        });
        g.globalAlpha = 1;

        s.pillars.forEach((c) => {
          g.fillStyle = card;
          g.strokeStyle = accent;
          g.lineWidth = 5;
          g.beginPath();
          g.arc(c.x, c.y, c.r - 2.5, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillStyle = accent;
          g.beginPath();
          g.arc(c.x, c.y, 7, 0, Math.PI * 2);
          g.fill();
        });

        if (s.phase === 'play' && s.hits >= 4) {
          g.font = '700 17px ' + FONT;
          g.fillStyle = ink;
          g.globalAlpha = 0.55;
          g.fillText('Rally ' + s.hits, W / 2 + 62, 24);
          g.globalAlpha = 1;
        }

        [0, 1].forEach((i) => {
          const p = s.pad[i];
          const x = i === 0 ? PX : W - PX - PW;
          g.save();
          g.shadowColor = 'rgba(0,0,0,.25)';
          g.shadowBlur = 8;
          g.shadowOffsetY = 3;
          g.fillStyle = P[i];
          g.beginPath();
          g.roundRect(x, p.y - p.h / 2, PW, p.h, 7);
          g.fill();
          g.restore();
          g.globalAlpha = 0.35;
          g.fillStyle = '#fff';
          g.beginPath();
          g.roundRect(x + (i === 0 ? PW - 5 : 2), p.y - p.h / 2 + 6, 3, p.h - 12, 1.5);
          g.fill();
          g.globalAlpha = 1;
        });

        const b = s.ball;
        if (s.phase === 'play') {
          for (let k = 0; k < trail.length; k++) {
            g.globalAlpha = ((k + 1) / trail.length) * 0.22;
            g.fillStyle = accent;
            g.beginPath();
            g.arc(trail[k].x, trail[k].y, R * (0.45 + (0.5 * k) / trail.length), 0, Math.PI * 2);
            g.fill();
          }
          g.globalAlpha = 1;
        }
        if (s.phase !== 'over') {
          g.save();
          g.shadowColor = accent;
          g.shadowBlur = 16;
          g.fillStyle = ink;
          g.beginPath();
          g.arc(b.x, b.y, R, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        if (s.phase === 'serve') {
          // Countdown, with an arrow showing which way the serve will go.
          const nLeft = Math.max(1, Math.ceil(s.timer / (COUNT / 3)));
          const dir = s.serveTo === 0 ? -1 : 1;
          g.font = '800 54px ' + FONT;
          g.fillStyle = accent;
          g.fillText(String(nLeft), W / 2, H / 2 - 104);
          g.beginPath();
          g.moveTo(W / 2 + dir * 46, H / 2);
          g.lineTo(W / 2 + dir * 26, H / 2 - 13);
          g.lineTo(W / 2 + dir * 26, H / 2 + 13);
          g.closePath();
          g.fill();
        }
        g.restore();
      }

      ctx.onFrame((dt) => {
        if (!ctx.over) {
          const before = s.score[0] + s.score[1];
          step(s, dt, [humanInput(0), ai ? cpuInput(s, ai, 1, dt, Math.random) : humanInput(1)], Math.random);
          if (s.phase === 'play') {
            trail.push({ x: s.ball.x, y: s.ball.y });
            if (trail.length > 9) trail.shift();
          } else {
            trail.length = 0;
          }
          if (s.score[0] + s.score[1] !== before) {
            ctx.setScore(0, s.score[0]);
            ctx.setScore(1, s.score[1]);
            if (s.phase === 'over') {
              ctx.setStatus('Final score ' + s.score[0] + ' : ' + s.score[1] + '. Longest rally: ' + s.longest + ' hits.');
              ctx.end({ winner: s.winner });
            } else {
              ctx.setTurn(s.serveTo);
              ctx.setStatus(say(s.lastPoint, 'score') + '. ' + statusLine());
            }
          }
        } else if (s.flash > 0) {
          s.flash = Math.max(0, s.flash - dt * 1.6);
        }
        draw();
      });
      draw();
    },
  });
})();
