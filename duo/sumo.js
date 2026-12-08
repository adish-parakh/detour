// Sumo Push: two round wrestlers with momentum try to shove each other out of a rope ring.
(() => {
  'use strict';

  // ---------- core physics and computer player (no DOM, so node can simulate it) ----------
  const SIZE = 560;
  const C = SIZE / 2;
  const R0 = 232;        // starting ring radius
  const RAD = 30;        // wrestler radius
  const ACCEL = 760;
  const DRAG = 2.4;      // top walking speed is ACCEL / DRAG
  const DASH_V = 440;
  const DASH_T = 0.28;   // how long a dash counts as "heavy"
  const DASH_CD = 1.7;
  const DASH_MASS = 2.8; // a dashing wrestler hits as if this many times heavier
  const SHRINK_AT = 20;
  const SHRINK_V = 9;
  const REST = 0.92;

  const mk = (x, face) => ({ x, y: C, vx: 0, vy: 0, face, dash: 0, cd: 0 });

  function createWorld() {
    return { t: 0, R: R0, result: null, events: [], w: [mk(C - 80, 0), mk(C + 80, Math.PI)] };
  }

  // Advances the bout. world.result becomes the winner's index (0/1) or -1 for a dead heat (replay).
  function step(world, inputs, dt) {
    world.t += dt;
    if (world.t > SHRINK_AT) world.R = Math.max(0, world.R - SHRINK_V * dt);
    const k = Math.exp(-DRAG * dt);
    for (let i = 0; i < 2; i++) {
      const a = world.w[i];
      const inp = inputs[i];
      let ix = inp.x || 0;
      let iy = inp.y || 0;
      const m = Math.hypot(ix, iy);
      if (m > 1) { ix /= m; iy /= m; }
      if (m > 0.15) a.face = Math.atan2(iy, ix);
      a.cd = Math.max(0, a.cd - dt);
      a.dash = Math.max(0, a.dash - dt);
      if (inp.dash && a.cd === 0) {
        a.cd = DASH_CD;
        a.dash = DASH_T;
        a.vx += Math.cos(a.face) * DASH_V;
        a.vy += Math.sin(a.face) * DASH_V;
        world.events.push({ type: 'dash', x: a.x, y: a.y, dir: a.face });
      }
      a.vx = (a.vx + ix * ACCEL * dt) * k;
      a.vy = (a.vy + iy * ACCEL * dt) * k;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
    }
    const [a, b] = world.w;
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let d = Math.hypot(dx, dy);
    if (d < 2 * RAD) {
      if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
      const nx = dx / d;
      const ny = dy / d;
      const ma = a.dash > 0 ? DASH_MASS : 1;
      const mb = b.dash > 0 ? DASH_MASS : 1;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; // closing speed
      if (rel > 0) {
        const j = ((1 + REST) * rel) / (1 / ma + 1 / mb);
        a.vx -= (j / ma) * nx; a.vy -= (j / ma) * ny;
        b.vx += (j / mb) * nx; b.vy += (j / mb) * ny;
        world.events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: rel });
      }
      const push = (2 * RAD - Math.hypot(b.x - a.x, b.y - a.y)) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
    if (world.result === null) {
      const da = Math.hypot(a.x - C, a.y - C) - world.R;
      const db = Math.hypot(b.x - C, b.y - C) - world.R;
      if (da > 0 && db > 0) world.result = Math.abs(da - db) < 1e-9 ? -1 : da > db ? 1 : 0;
      else if (da > 0) world.result = 1;
      else if (db > 0) world.result = 0;
    }
    return world.result;
  }

  const LEVELS = {
    easy: { react: 0.32, noise: 1.0, dodge: 0.12, dodgeDash: false, power: 0.7, align: 0.75, safe: 0.7, save: 0.15, dashAlign: 0.9, dashRange: 130, dashRate: 0.25 },
    normal: { react: 0.16, noise: 0.45, dodge: 0.5, dodgeDash: false, power: 0.88, align: 0.6, safe: 0.62, save: 0.6, dashAlign: 0.85, dashRange: 160, dashRate: 0.6 },
    hard: { react: 0.1, noise: 0.2, dodge: 0.8, dodgeDash: true, power: 1, align: 0.5, safe: 0.58, save: 0.95, dashAlign: 0.8, dashRange: 185, dashRate: 0.8 },
  };

  const newMem = () => ({ timer: 0, x: 0, y: 0, sawDash: false });

  // Returns {x, y, dash} for wrestler i. It only rethinks every lv.react seconds, like a person would.
  function cpuInput(world, i, lv, mem, dt, rng) {
    const me = world.w[i];
    const op = world.w[1 - i];
    const R = Math.max(world.R, 1);
    const out = { x: mem.x, y: mem.y, dash: false };

    // Notice an incoming dash once, and decide once whether to sidestep it.
    if (op.dash > 0 && !mem.sawDash) {
      mem.sawDash = true;
      const dx = me.x - op.x;
      const dy = me.y - op.y;
      const d = Math.hypot(dx, dy) || 1;
      const closing = (op.vx * dx + op.vy * dy) / d;
      if (closing > 200 && d < 240 && rng() < lv.dodge) {
        const pm = Math.hypot(op.vx, op.vy) || 1;
        let px = -op.vy / pm;
        let py = op.vx / pm;
        if (px * (me.x - C) + py * (me.y - C) > 0) { px = -px; py = -py; } // step towards the middle
        mem.x = out.x = px;
        mem.y = out.y = py;
        mem.timer = 0.3;
        const landing = Math.hypot(me.x + px * 170 - C, me.y + py * 170 - C);
        out.dash = lv.dodgeDash && me.cd === 0 && landing < R * 0.85 && rng() < 0.5;
        return out;
      }
    }
    if (op.dash <= 0) mem.sawDash = false;

    mem.timer -= dt;
    if (mem.timer > 0) return out;
    mem.timer = lv.react * (0.6 + 0.8 * rng());

    const la = 0.15; // look a little ahead of both bodies
    const mx = me.x + me.vx * la - C;
    const my = me.y + me.vy * la - C;
    const ox = op.x + op.vx * la - C;
    const oy = op.y + op.vy * la - C;
    const md = Math.hypot(mx, my);
    const od = Math.hypot(ox, oy);
    let tx = ox - mx;
    let ty = oy - my;
    const dist = Math.hypot(tx, ty) || 1;
    tx /= dist; ty /= dist;
    // Direction that would carry the opponent to its nearest bit of rope.
    let ux = tx;
    let uy = ty;
    if (od > 20) { ux = ox / od; uy = oy / od; }
    const lined = tx * ux + ty * uy; // 1 = the opponent is exactly between me and the edge

    let gx;
    let gy;
    if (lined > lv.align) { gx = tx; gy = ty; } else {
      // Get to the centre side of the opponent, swinging round it rather than through it.
      const ax = ox - ux * (2 * RAD + 8) - mx;
      const ay = oy - uy * (2 * RAD + 8) - my;
      const am = Math.hypot(ax, ay) || 1;
      gx = ax / am; gy = ay / am;
      if (dist < 2 * RAD + 30 && lined < 0.2) {
        let px = -ty;
        let py = tx;
        if (px * mx + py * my > 0) { px = -px; py = -py; }
        gx += px * 1.2; gy += py * 1.2;
      }
    }
    // Keep off the rope.
    const edge = md / R;
    if (edge > lv.safe && md > 0) {
      const w = Math.min(1, (edge - lv.safe) / 0.25) * 2;
      gx -= (mx / md) * w; gy -= (my / md) * w;
    }
    const wob = (rng() - 0.5) * lv.noise;
    const cs = Math.cos(wob);
    const sn = Math.sin(wob);
    const rx = gx * cs - gy * sn;
    const ry = gx * sn + gy * cs;
    const gm = Math.hypot(rx, ry) || 1;
    mem.x = out.x = (rx / gm) * lv.power;
    mem.y = out.y = (ry / gm) * lv.power;

    if (me.cd === 0) {
      const outSpeed = md > 0 ? (me.vx * mx + me.vy * my) / md : 0;
      if (edge > 0.8 && outSpeed > 120 && md > 0 && rng() < lv.save) {
        // Being carried out: spend the dash on getting back in.
        out.x = -mx / md; out.y = -my / md; out.dash = true;
      } else if (lined > lv.dashAlign && dist < lv.dashRange && rng() < lv.dashRate) {
        out.x = tx; out.y = ty; out.dash = true;
      }
    }
    return out;
  }

  const Core = { createWorld, step, cpuInput, newMem, LEVELS, SIZE, C, R0, RAD, SHRINK_AT, DASH_CD };
  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Core;
    return;
  }

  // ---------- page ----------
  Duo.init({
    id: 'sumo',
    title: 'Sumo Push',
    accent: '#b5651d',
    accentDark: '#e0a458',
    players: ['East', 'West'],
    keys: true,
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'target', label: 'First to', value: '3', choices: [['3', '3 rounds'], ['5', '5 rounds'], ['7', '7 rounds']] },
    ],
    help: '<p>Shove your rival out of the rope ring. If the middle of your wrestler crosses the rope, you lose the round.</p>'
      + '<ul><li>Player 1 moves with <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> and dashes with <kbd>Space</kbd>.</li>'
      + '<li>Player 2 moves with the arrow keys and dashes with <kbd>Enter</kbd>.</li>'
      + '<li>On a touch screen, use the thumb stick and the Dash button on your side.</li>'
      + '<li>A dash hits much harder, but it needs a moment to recharge (the ring around your wrestler) and a missed dash can carry you out.</li>'
      + '<li>After 20 seconds the ring starts to shrink.</li></ul>',
    start(ctx) {
      const cv = ctx.canvas(SIZE, SIZE);
      const g = cv.g;
      const css = getComputedStyle(document.documentElement);
      const col = [css.getPropertyValue('--p0').trim() || '#d1478b', css.getPropertyValue('--p1').trim() || '#3566e0'];
      const target = Number(ctx.opt.target) || 3;
      const lv = LEVELS[ctx.opt.level] || LEVELS.normal;
      const score = [0, 0];
      const puffs = [];
      const want = [false, false]; // dash requested by a touch button
      const prev = [false, false]; // dash key state last frame, for edge detection
      const sticks = [null, null];
      let world = createWorld();
      let mem = newMem();
      let phase = 'ready';
      let phaseT = 0;
      let round = 1;
      let banner = '';
      let loser = null;
      let lastResult = null;

      if (ctx.coarse) {
        const bar = ctx.el('div', 'touchbar sumo-bar');
        const left = ctx.el('div', 'side');
        const right = ctx.el('div', 'side');
        sticks[0] = ctx.stick(left, 'Player 1 move');
        ctx.pad(left, 'Dash', () => { want[0] = true; });
        if (!ctx.cpu) {
          ctx.pad(right, 'Dash', () => { want[1] = true; });
          sticks[1] = ctx.stick(right, 'Player 2 move');
        }
        bar.append(left, right);
        ctx.stage.append(bar);
      }

      // Enter is a game key here, so it must not press whichever page button last had focus.
      ctx.on(window, 'keydown', (e) => {
        if (e.code !== 'Enter' || ctx.over || document.querySelector('dialog[open]')) return;
        if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
        e.preventDefault();
      });

      ctx.setScore(0, 0);
      ctx.setScore(1, 0);
      ctx.setTurn(null);
      const baseStatus = 'First to ' + target + ' rounds. Shove your rival out of the ring.';
      ctx.setStatus(baseStatus);

      function readInput(i) {
        const k = ctx.keys;
        const wasd = i === 0;
        const arrows = i === 1 || ctx.cpu; // alone against the computer, either hand works
        let x = 0;
        let y = 0;
        let key = false;
        if (wasd) {
          x += (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
          y += (k.has('KeyS') ? 1 : 0) - (k.has('KeyW') ? 1 : 0);
          key = key || k.has('Space');
        }
        if (arrows) {
          x += (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
          y += (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
          key = key || k.has('Enter');
        }
        if (sticks[i]) { x += sticks[i].x; y += sticks[i].y; }
        const dash = (key && !prev[i]) || want[i];
        prev[i] = key;
        want[i] = false;
        return { x, y, dash };
      }

      function puff(x, y, n, speed, dir, spread) {
        for (let k = 0; k < n; k++) {
          const a = dir + (Math.random() - 0.5) * spread;
          const v = speed * (0.4 + Math.random() * 0.8);
          puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.35 + Math.random() * 0.35, r: 4 + Math.random() * 6 });
        }
      }

      function endRound(r) {
        phase = 'over';
        phaseT = 0;
        lastResult = r;
        if (r === -1) {
          loser = null;
          banner = 'Both out! Replay';
        } else {
          loser = 1 - r;
          score[r] += 1;
          ctx.setScore(r, score[r]);
          ctx.setTurn(r);
          banner = ctx.names[r] + (ctx.names[r] === 'You' ? ' take' : ' takes') + ' the round';
        }
        ctx.setStatus(banner + '.');
      }

      function nextRound() {
        const w = score[0] >= target ? 0 : score[1] >= target ? 1 : null;
        if (w !== null) {
          phase = 'done';
          ctx.end({ winner: w });
          return;
        }
        if (lastResult !== -1) round += 1;
        world = createWorld();
        mem = newMem();
        loser = null;
        phase = 'ready';
        phaseT = 0;
        ctx.setTurn(null);
        ctx.setStatus(baseStatus);
      }

      const ZERO = { x: 0, y: 0, dash: false };

      ctx.onFrame((dt, now) => {
        phaseT += dt;
        if (phase === 'ready') {
          readInput(0);
          if (!ctx.cpu) readInput(1); // keep the key edges fresh so a held key does not dash at "Go"
          if (phaseT > 1.3) { phase = 'play'; phaseT = 0; }
        } else if (phase === 'play') {
          const inputs = [readInput(0), ctx.cpu ? cpuInput(world, 1, lv, mem, dt, Math.random) : readInput(1)];
          const n = Math.max(1, Math.ceil(dt * 120)); // small substeps so fast bodies cannot tunnel
          for (let s = 0; s < n; s++) {
            const inp = s === 0 ? inputs : inputs.map((q) => ({ x: q.x, y: q.y, dash: false }));
            if (step(world, inp, dt / n) !== null) break;
          }
          if (world.t > SHRINK_AT && world.t - dt <= SHRINK_AT) ctx.setStatus('The ring is closing in!');
          if (world.result !== null) endRound(world.result);
        } else if (phase === 'over') {
          // Let the loser tumble on; the winner digs in so it does not slide out after them.
          world.w.forEach((a, i) => { if (i !== loser) { a.vx *= 0.85; a.vy *= 0.85; } });
          const keepR = world.R;
          const keepT = world.t;
          step(world, [ZERO, ZERO], dt);
          world.R = keepR;
          world.t = keepT;
          if (phaseT > 1.7) nextRound();
        }
        world.events.forEach((ev) => {
          if (ev.type === 'hit') puff(ev.x, ev.y, Math.min(16, 4 + Math.round(ev.power / 50)), 60 + ev.power * 0.25, 0, Math.PI * 2);
          else puff(ev.x, ev.y, 5, 90, ev.dir + Math.PI, 1.2);
        });
        world.events.length = 0;
        for (let k = puffs.length - 1; k >= 0; k--) {
          const p = puffs[k];
          p.life += dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.vx *= 0.92; p.vy *= 0.92;
          if (p.life >= p.max) puffs.splice(k, 1);
        }
        draw(now);
      });

      function drawWrestler(a, i, now) {
        const out = phase === 'over' && i === loser;
        const fall = out ? Math.min(1, phaseT / 0.9) : 0;
        g.save();
        g.translate(a.x, a.y);
        g.globalAlpha = 1 - fall * 0.55;
        // shadow
        g.fillStyle = 'rgba(40, 25, 5, .22)';
        g.beginPath();
        g.ellipse(3, 6, RAD, RAD * 0.92, 0, 0, Math.PI * 2);
        g.fill();
        // dash recharge ring (not rotated, so it always fills from the top)
        if (!out && phase !== 'done') {
          const ready = 1 - a.cd / DASH_CD;
          g.lineWidth = 4;
          g.strokeStyle = 'rgba(40, 25, 5, .18)';
          g.beginPath();
          g.arc(0, 0, RAD + 8, 0, Math.PI * 2);
          g.stroke();
          g.strokeStyle = ready >= 1 ? '#fff' : col[i];
          g.beginPath();
          g.arc(0, 0, RAD + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ready);
          g.stroke();
        }
        g.rotate(a.face + fall * 2.5);
        const sc = 1 - fall * 0.3;
        g.scale(sc, sc);
        const reach = a.dash > 0 ? 8 : Math.sin(now / 180 + i * 2) * 1.5;
        // hands
        g.fillStyle = '#f1c9a2';
        g.strokeStyle = 'rgba(40, 25, 5, .35)';
        g.lineWidth = 1.5;
        [-1, 1].forEach((s) => {
          g.beginPath();
          g.arc(RAD * 0.72 + reach, s * RAD * 0.66, 9, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        });
        // body
        g.fillStyle = col[i];
        g.beginPath();
        g.arc(0, 0, RAD, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 2;
        g.stroke();
        // belt with its knot at the back
        g.strokeStyle = '#2a2230';
        g.lineWidth = 6;
        g.beginPath();
        g.arc(0, 0, RAD - 7, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = '#2a2230';
        g.beginPath();
        g.ellipse(-RAD + 5, 0, 6, 9, 0, 0, Math.PI * 2);
        g.fill();
        // head, hair and topknot
        g.fillStyle = '#f1c9a2';
        g.beginPath();
        g.arc(5, 0, 13, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#1d1a22';
        g.beginPath();
        g.arc(5, 0, 13, Math.PI * 0.5, Math.PI * 1.5);
        g.fill();
        g.beginPath();
        g.ellipse(0, 0, 6.5, 4.5, 0, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(13, -5, 1.6, 0, Math.PI * 2);
        g.arc(13, 5, 1.6, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }

      function draw(now) {
        g.clearRect(0, 0, SIZE, SIZE);
        g.fillStyle = '#b99766';
        g.fillRect(0, 0, SIZE, SIZE);
        // raised clay platform
        g.fillStyle = '#cfb07c';
        g.beginPath();
        g.roundRect(14, 14, SIZE - 28, SIZE - 28, 22);
        g.fill();
        // where the rope started, once it has begun to move in
        if (world.R < R0 - 1) {
          g.strokeStyle = 'rgba(90, 60, 20, .25)';
          g.lineWidth = 2;
          g.setLineDash([6, 8]);
          g.beginPath();
          g.arc(C, C, R0, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }
        const R = Math.max(world.R, 0.5);
        g.fillStyle = '#ecd9a8';
        g.beginPath();
        g.arc(C, C, R, 0, Math.PI * 2);
        g.fill();
        // starting marks
        if (R > 90) {
          g.fillStyle = 'rgba(255, 255, 255, .75)';
          g.fillRect(C - 44, C - 22, 6, 44);
          g.fillRect(C + 38, C - 22, 6, 44);
        }
        // straw rope: a thick band with darker twists
        const closing = world.t > SHRINK_AT && phase === 'play';
        const pulse = closing ? 0.5 + 0.5 * Math.sin(now / 110) : 0;
        g.lineWidth = 12;
        g.strokeStyle = closing ? `rgb(${201 + 40 * pulse}, ${160 - 60 * pulse}, ${78 - 30 * pulse})` : '#c9a04e';
        g.beginPath();
        g.arc(C, C, R, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = 'rgba(110, 78, 22, .7)';
        g.setLineDash([3, 8]);
        g.beginPath();
        g.arc(C, C, R, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);

        puffs.forEach((p) => {
          const f = p.life / p.max;
          g.fillStyle = `rgba(150, 118, 66, ${0.5 * (1 - f)})`;
          g.beginPath();
          g.arc(p.x, p.y, p.r * (0.6 + f), 0, Math.PI * 2);
          g.fill();
        });

        // the one lower on the screen is drawn last so shadows overlap sensibly
        const order = world.w[0].y <= world.w[1].y ? [0, 1] : [1, 0];
        order.forEach((i) => drawWrestler(world.w[i], i, now));

        let text = '';
        if (phase === 'ready') text = phaseT < 0.85 ? 'Round ' + round : 'Push!';
        else if (phase === 'over' || phase === 'done') text = banner;
        if (text) {
          g.font = '800 ' + (text.length > 14 ? 34 : 46) + 'px system-ui, sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.lineJoin = 'round';
          g.lineWidth = 7;
          g.strokeStyle = 'rgba(255, 250, 235, .9)';
          g.strokeText(text, C, 84);
          g.fillStyle = '#3a2a12';
          g.fillText(text, C, 84);
        }
      }
    },
  });
})();
