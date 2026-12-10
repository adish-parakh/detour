(() => {
  'use strict';

  // =====================================================================
  // Rules + physics. Nothing in this half touches the DOM, so it can be
  // required from node and played computer-vs-computer in a test.
  // =====================================================================

  const W = 800, HT = 440, STRIP = 44, H = HT + STRIP;
  const RAIL = 34, CUSH = 10;
  const X0 = RAIL, Y0 = RAIL, X1 = W - RAIL, Y1 = HT - RAIL; // cushion noses
  const XM = W / 2, YM = HT / 2;
  const PW = X1 - X0;
  const R = 12;
  const CG = 32; // cushions stop this far from a corner
  const SG = 25; // half-width of a side pocket mouth
  const HX = X0 + PW * 0.25; // head string: the break is taken from behind it
  const FX = X0 + PW * 0.73; // foot spot: apex of the rack
  const DT = 1 / 240; // fixed step; at top speed a ball moves about half a radius per step
  const MU = 170, DRAG = 0.32; // rolling friction: constant part + part that grows with speed
  const EB = 0.95, EC = 0.72; // restitution ball-ball / ball-cushion
  const VMAX = 1500, VMIN = 110;
  const TAU = Math.PI * 2;

  // Pockets: (cx, cy, cr) is where a ball drops, (ax, ay) is what the computer aims at,
  // (hx, hy, hr) is the drawn hole.
  const POCKETS = [];
  [[X0, Y0, 1, 1], [X1, Y0, -1, 1], [X0, Y1, 1, -1], [X1, Y1, -1, -1]].forEach(([x, y, sx, sy]) => {
    POCKETS.push({ corner: true, sx, sy, cx: x + 2 * sx, cy: y + 2 * sy, cr: 23, ax: x + 13 * sx, ay: y + 13 * sy, hx: x - 4 * sx, hy: y - 4 * sy, hr: 21 });
  });
  [[XM, Y0, 1], [XM, Y1, -1]].forEach(([x, y, sy]) => {
    POCKETS.push({ corner: false, sx: 0, sy, cx: x, cy: y - 6 * sy, cr: 17, ax: x, ay: y + 2 * sy, hx: x, hy: y - 10 * sy, hr: 19 });
  });

  // The ends of the six cushions act as round "jaws" a ball can rattle off.
  const JAWS = [];
  [Y0, Y1].forEach((y) => [X0 + CG, XM - SG, XM + SG, X1 - CG].forEach((x) => JAWS.push({ x, y })));
  [X0, X1].forEach((x) => [Y0 + CG, Y1 - CG].forEach((y) => JAWS.push({ x, y })));
  const alongH = (x) => (x >= X0 + CG && x <= XM - SG) || (x >= XM + SG && x <= X1 - CG);
  const alongV = (y) => y >= Y0 + CG && y <= Y1 - CG;

  const groupOf = (id) => (id >= 1 && id <= 7 ? 'solid' : id >= 9 ? 'stripe' : null);
  const other = (g) => (g === 'solid' ? 'stripe' : 'solid');

  function newGame(rand) {
    const balls = [];
    for (let id = 0; id < 16; id++) balls.push({ id, x: 0, y: 0, vx: 0, vy: 0, on: true });
    balls[0].x = HX; balls[0].y = YM;
    // Triangle with the 8 in the middle and one of each kind in the two back corners.
    const solids = [1, 2, 3, 4, 5, 6, 7], stripes = [9, 10, 11, 12, 13, 14, 15];
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    shuffle(solids); shuffle(stripes);
    const order = new Array(15);
    order[4] = 8;
    const flip = rand() < 0.5;
    order[10] = flip ? solids.pop() : stripes.pop();
    order[14] = flip ? stripes.pop() : solids.pop();
    const rest = shuffle(solids.concat(stripes));
    for (let i = 0; i < 15; i++) if (order[i] == null) order[i] = rest.pop();
    const gap = 2 * R + 0.3;
    let n = 0;
    for (let row = 0; row < 5; row++) {
      for (let j = 0; j <= row; j++) {
        const b = balls[order[n++]];
        b.x = FX + row * gap * 0.8660254;
        b.y = YM + (j - row / 2) * gap;
      }
    }
    return {
      balls, turn: 0, groups: [null, null], phase: 'aim', inHand: 'kitchen', breakShot: true,
      winner: null, potted: [], shot: null,
    };
  }

  function clone(s) {
    return {
      balls: s.balls.map((b) => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, on: b.on })),
      turn: s.turn, groups: s.groups.slice(), phase: s.phase, inHand: s.inHand, breakShot: s.breakShot,
      winner: s.winner, potted: s.potted.slice(), shot: null,
    };
  }

  const remaining = (s, g) => s.balls.reduce((n, b) => n + (b.on && groupOf(b.id) === g ? 1 : 0), 0);
  const onEight = (s, p) => !!s.groups[p] && remaining(s, s.groups[p]) === 0;

  // May player `p` hit ball `id` first right now?
  function legalFirst(s, id, p = s.turn) {
    if (s.breakShot) return true;
    if (!s.groups[p]) return id !== 8;
    if (onEight(s, p)) return id === 8;
    return groupOf(id) === s.groups[p];
  }

  function legalCuePos(s, x, y) {
    const maxX = s.inHand === 'kitchen' ? HX : X1 - R;
    if (x < X0 + R || x > maxX || y < Y0 + R || y > Y1 - R) return false;
    for (const b of s.balls) {
      if (!b.on || b.id === 0) continue;
      const dx = b.x - x, dy = b.y - y;
      if (dx * dx + dy * dy < (2 * R + 0.5) * (2 * R + 0.5)) return false;
    }
    return true;
  }

  function placeCue(s, x, y) {
    if (!s.inHand || !legalCuePos(s, x, y)) return false;
    s.balls[0].x = x; s.balls[0].y = y;
    return true;
  }

  function shoot(s, ang, speed) {
    const c = s.balls[0];
    const v = Math.max(VMIN, Math.min(VMAX, speed));
    c.vx = Math.cos(ang) * v; c.vy = Math.sin(ang) * v;
    s.shot = { first: null, potted: [], pots: [], onEight: onEight(s, s.turn) };
    s.inHand = null;
    s.phase = 'moving';
  }

  function cushions(b) {
    if (alongH(b.x)) {
      if (b.y < Y0 + R) { b.y = Y0 + R; if (b.vy < 0) b.vy *= -EC; } else if (b.y > Y1 - R) { b.y = Y1 - R; if (b.vy > 0) b.vy *= -EC; }
    }
    if (alongV(b.y)) {
      if (b.x < X0 + R) { b.x = X0 + R; if (b.vx < 0) b.vx *= -EC; } else if (b.x > X1 - R) { b.x = X1 - R; if (b.vx > 0) b.vx *= -EC; }
    }
    for (let k = 0; k < JAWS.length; k++) {
      const dx = b.x - JAWS[k].x, dy = b.y - JAWS[k].y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R * R || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x = JAWS[k].x + nx * R; b.y = JAWS[k].y + ny * R;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= (1 + EC) * vn * nx; b.vy -= (1 + EC) * vn * ny; }
    }
  }

  // Index of the pocket ball `b` has dropped into, or -1.
  function pocketOf(b) {
    let best = -1, bd = Infinity;
    for (let k = 0; k < 6; k++) {
      const p = POCKETS[k];
      const d2 = (b.x - p.cx) * (b.x - p.cx) + (b.y - p.cy) * (b.y - p.cy);
      if (d2 < p.cr * p.cr) return k;
      if (d2 < bd) { bd = d2; best = k; }
    }
    // The only way past a cushion line is through a pocket mouth, so that counts as potted too.
    return b.x < X0 || b.x > X1 || b.y < Y0 || b.y > Y1 ? best : -1;
  }

  function sink(s, b, k) {
    b.on = false; b.vx = b.vy = 0;
    s.potted.push(b.id);
    if (s.shot) { s.shot.potted.push(b.id); s.shot.pots.push({ id: b.id, pocket: k, x: b.x, y: b.y }); }
  }

  // Advance the table by DT. Returns true while anything is still rolling.
  function step(s) {
    const bs = s.balls;
    let moving = false;
    for (let i = 0; i < 16; i++) {
      const b = bs[i];
      b.t = false; // "touched": needs a cushion / pocket check this step
      if (!b.on || (b.vx === 0 && b.vy === 0)) continue;
      b.x += b.vx * DT; b.y += b.vy * DT;
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      const dec = (MU + DRAG * sp) * DT;
      if (dec >= sp) { b.vx = b.vy = 0; } else { const f = (sp - dec) / sp; b.vx *= f; b.vy *= f; }
      b.t = true;
    }
    for (let i = 0; i < 15; i++) {
      const a = bs[i];
      if (!a.on) continue;
      for (let j = i + 1; j < 16; j++) {
        const b = bs[j];
        if (!b.on || !(a.t || b.t)) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R) continue;
        const d = Math.sqrt(d2) || 1e-6;
        const nx = dx / d, ny = dy / d, push = (2 * R - d) / 2;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        a.t = b.t = true;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = (-(1 + EB) * rel) / 2;
          a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
        }
        if (i === 0 && s.shot && s.shot.first == null) s.shot.first = b.id;
      }
    }
    for (let i = 0; i < 16; i++) {
      const b = bs[i];
      if (!b.on || !b.t) continue;
      cushions(b);
      const k = pocketOf(b);
      if (k >= 0) sink(s, b, k);
      else if (b.vx !== 0 || b.vy !== 0) moving = true;
    }
    return moving;
  }

  function run(s, maxSteps = 9000) {
    let n = 0;
    while (step(s)) { if (++n >= maxSteps) { s.balls.forEach((b) => { b.vx = b.vy = 0; }); break; } }
    return n;
  }

  // Once everything has stopped, nudge apart any balls the last step left overlapping.
  function settle(s) {
    const bs = s.balls;
    for (let it = 0; it < 60; it++) {
      let any = false;
      for (let i = 0; i < 15; i++) {
        const a = bs[i];
        if (!a.on) continue;
        for (let j = i + 1; j < 16; j++) {
          const b = bs[j];
          if (!b.on) continue;
          const dx = b.x - a.x, dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R) continue;
          const d = Math.sqrt(d2) || 1e-6;
          const nx = d2 ? dx / d : 1, ny = d2 ? dy / d : 0, push = (2 * R - d) / 2 + 0.005;
          a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
          any = true;
        }
      }
      if (!any) break;
      for (const b of bs) {
        if (!b.on) continue;
        cushions(b);
        b.vx = b.vy = 0;
        const k = pocketOf(b);
        if (k >= 0) sink(s, b, k);
      }
    }
  }

  function freeSpot(s, id, x, y) {
    for (const b of s.balls) {
      if (!b.on || b.id === id) continue;
      if ((b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) < (2 * R + 0.5) * (2 * R + 0.5)) return false;
    }
    return x >= X0 + R && x <= X1 - R && y >= Y0 + R && y <= Y1 - R;
  }

  // Put ball `id` back on the table at (x, y) or the nearest free place to it.
  function respot(s, id, x, y) {
    const b = s.balls[id];
    b.on = true; b.vx = b.vy = 0;
    for (let r = 0; r < 700; r += 4) {
      const n = r ? Math.ceil((TAU * r) / 8) : 1;
      for (let k = 0; k < n; k++) {
        const px = x + Math.cos((k / n) * TAU) * r, py = y + Math.sin((k / n) * TAU) * r;
        if (freeSpot(s, id, px, py)) { b.x = px; b.y = py; return; }
      }
    }
    b.x = x; b.y = y;
  }

  // Apply the rules to the shot that has just come to rest.
  function resolve(s) {
    settle(s);
    const sh = s.shot, p = s.turn, o = 1 - p, wasBreak = s.breakShot;
    const res = { shooter: p, foul: null, potted: sh.potted.slice(), pots: sh.pots, assigned: null, keep: false, winner: null, eight: null, respot8: false };
    const cueIn = !s.balls[0].on;
    let eightIn = sh.potted.includes(8);
    if (cueIn) res.foul = 'scratch';
    else if (sh.first == null) res.foul = 'nohit';
    else if (!wasBreak) {
      const ok = sh.onEight ? sh.first === 8 : s.groups[p] ? groupOf(sh.first) === s.groups[p] : sh.first !== 8;
      if (!ok) res.foul = 'wrong';
    }
    if (eightIn && wasBreak) {
      // The 8 going down on the break is not a win or a loss: it comes back up.
      respot(s, 8, FX, YM);
      s.potted = s.potted.filter((id) => id !== 8);
      res.potted = res.potted.filter((id) => id !== 8);
      res.respot8 = true;
      eightIn = false;
    }
    s.breakShot = false;
    s.shot = null;
    if (eightIn) {
      const win = sh.onEight && !res.foul;
      res.eight = win ? 'win' : sh.onEight ? 'foul' : 'early';
      res.winner = s.winner = win ? p : o;
      s.phase = 'over';
      return res;
    }
    if (!res.foul && !wasBreak && !s.groups[p]) {
      const first = res.potted.find((id) => id !== 8);
      if (first != null) {
        s.groups[p] = groupOf(first);
        s.groups[o] = other(s.groups[p]);
        res.assigned = s.groups[p];
      }
    }
    if (!res.foul) {
      res.keep = s.groups[p] ? res.potted.some((id) => groupOf(id) === s.groups[p]) : res.potted.length > 0;
    }
    if (res.foul) {
      if (cueIn) respot(s, 0, HX, YM);
      s.inHand = 'any';
    }
    if (!res.keep) s.turn = o;
    s.phase = 'aim';
    return res;
  }

  const energy = (s) => s.balls.reduce((e, b) => e + (b.on ? b.vx * b.vx + b.vy * b.vy : 0), 0);

  // Where the cue ball first touches something if shot along `ang`.
  function preview(s, ang) {
    const c = s.balls[0], dx = Math.cos(ang), dy = Math.sin(ang);
    let best = Infinity, hit = null;
    for (const b of s.balls) {
      if (!b.on || b.id === 0) continue;
      const ex = b.x - c.x, ey = b.y - c.y;
      const proj = ex * dx + ey * dy;
      if (proj <= 0) continue;
      const perp2 = ex * ex + ey * ey - proj * proj;
      if (perp2 >= 4 * R * R) continue;
      const t = proj - Math.sqrt(4 * R * R - perp2);
      if (t < best) { best = t; hit = b; }
    }
    if (hit) {
      const gx = c.x + dx * best, gy = c.y + dy * best;
      const nx = (hit.x - gx) / (2 * R), ny = (hit.y - gy) / (2 * R);
      const cut = dx * nx + dy * ny;
      let tx = dx - cut * nx, ty = dy - cut * ny;
      const tl = Math.hypot(tx, ty);
      if (tl > 1e-6) { tx /= tl; ty /= tl; }
      return { x: gx, y: gy, hit: hit.id, bx: hit.x, by: hit.y, nx, ny, tx, ty, cut };
    }
    let t = Infinity;
    if (dx > 0) t = Math.min(t, (X1 - R - c.x) / dx); else if (dx < 0) t = Math.min(t, (X0 + R - c.x) / dx);
    if (dy > 0) t = Math.min(t, (Y1 - R - c.y) / dy); else if (dy < 0) t = Math.min(t, (Y0 + R - c.y) / dy);
    t = Math.max(0, t);
    return { x: c.x + dx * t, y: c.y + dy * t, hit: null };
  }

  // ---------- computer player ----------

  // How far a ball rolls from speed v, and the speed needed to roll a distance d.
  const travel = (v) => v / DRAG - (MU / (DRAG * DRAG)) * Math.log(1 + (DRAG * v) / MU);
  function speedFor(d) {
    let lo = 0, hi = 4000;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (travel(mid) < d) lo = mid; else hi = mid; }
    return hi;
  }

  function pathClear(s, ax, ay, bx, by, skipA, skipB) {
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1e-9;
    for (const b of s.balls) {
      if (!b.on || b.id === skipA || b.id === skipB) continue;
      let t = ((b.x - ax) * dx + (b.y - ay) * dy) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t - b.x, py = ay + dy * t - b.y;
      if (px * px + py * py < (2 * R - 0.5) * (2 * R - 0.5)) return false;
    }
    return true;
  }

  function legalTargets(s) {
    const ids = s.balls.filter((b) => b.on && b.id && legalFirst(s, b.id)).map((b) => b.id);
    return ids.length ? ids : [8];
  }

  // Ghost-ball aiming: every (target, pocket) pair the cue ball at (cx, cy) can cut in directly.
  function potCandidates(s, cx, cy, targets, place, out) {
    for (const id of targets) {
      const t = s.balls[id];
      for (const p of POCKETS) {
        let ux = p.ax - t.x, uy = p.ay - t.y;
        const d2 = Math.hypot(ux, uy);
        if (d2 < 1) continue;
        ux /= d2; uy /= d2;
        // How much of the mouth the ball can actually see from this angle.
        const mouth = p.corner ? 22.6 * ((ux * -p.sx + uy * -p.sy) * 0.7071) - 6 : SG * Math.abs(uy) - R * 0.8;
        if (mouth < 3 || (!p.corner && uy * p.sy > 0)) continue;
        const gx = t.x - ux * 2 * R, gy = t.y - uy * 2 * R;
        if (gx < X0 + R - 1 || gx > X1 - R + 1 || gy < Y0 + R - 1 || gy > Y1 - R + 1) continue;
        const ex = gx - cx, ey = gy - cy;
        const d1 = Math.hypot(ex, ey);
        if (d1 < 2) continue;
        const cut = (ex * ux + ey * uy) / d1;
        if (cut < 0.22) continue;
        if (!pathClear(s, cx, cy, gx, gy, 0, id) || !pathClear(s, t.x, t.y, p.ax, p.ay, 0, id)) continue;
        // Roughly the aiming error (radians) this shot forgives; bigger is easier.
        const score = (mouth * cut * cut * 2 * R) / (Math.max(d1, 40) * Math.max(d2, 40));
        const vObj = speedFor(d2 + 130);
        const vHit = vObj / (cut * (1 + EB) / 2);
        const speed = Math.max(380, Math.min(VMAX, speedFor(d1 + travel(vHit)) * 1.08));
        out.push({ score, ang: Math.atan2(ey, ex), speed, target: id, place });
      }
    }
    return out;
  }

  function simulate(s, place, ang, speed) {
    const c = clone(s);
    if (place) { c.balls[0].x = place.x; c.balls[0].y = place.y; }
    shoot(c, ang, speed);
    run(c);
    return resolve(c);
  }

  const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand() * 0.999999)) * Math.cos(TAU * rand());
  const AIM_ERROR = { easy: 0.018, normal: 0.007, hard: 0.002, expert: 0.0007, master: 0 };
  const PLANNERS = { expert: { top: 8, scan: 90 }, master: { top: 16, scan: 240 } };

  // Returns { place: {x, y} | null, ang, speed } for the player to move.
  function aiShot(s, level, rand) {
    const me = s.turn, cue = s.balls[0];
    let pick = null;
    if (s.breakShot) {
      let place = null;
      if (s.inHand) {
        const y = YM + (rand() - 0.5) * 70;
        if (legalCuePos(s, HX - 18, y)) place = { x: HX - 18, y };
      }
      const from = place || cue;
      const apex = s.balls.filter((b) => b.on && b.id).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
      pick = { place, ang: Math.atan2(apex.y - from.y, apex.x - from.x), speed: VMAX * 0.94 };
    } else {
      const targets = legalTargets(s);
      const cands = [];
      if (s.inHand) {
        // Ball in hand: try spots straight behind each ghost ball, and a little either side.
        for (const id of targets) {
          const t = s.balls[id];
          for (const p of POCKETS) {
            const base = Math.atan2(p.ay - t.y, p.ax - t.x);
            const gx = t.x - Math.cos(base) * 2 * R, gy = t.y - Math.sin(base) * 2 * R;
            for (const dist of [80, 140, 220]) {
              for (const off of [0, 0.22, -0.22]) {
                const x = gx - Math.cos(base + off) * dist, y = gy - Math.sin(base + off) * dist;
                if (legalCuePos(s, x, y)) potCandidates(s, x, y, [id], { x, y }, cands);
              }
            }
          }
        }
      }
      potCandidates(s, cue.x, cue.y, targets, null, cands);
      cands.sort((a, b) => b.score - a.score);
      if (PLANNERS[level]) pick = plan(s, cands, PLANNERS[level]);
      else
      // The table is deterministic, so check the best few by playing them out.
      outer:
      for (const c of cands.slice(0, 10)) {
        for (const mult of [1, 1.22, 0.84]) {
          const speed = Math.min(VMAX, c.speed * mult);
          const r = simulate(s, c.place, c.ang, speed);
          if (!r.foul && r.winner !== 1 - me && (r.winner === me || r.keep)) { pick = { place: c.place, ang: c.ang, speed }; break outer; }
        }
      }
      if (!pick) pick = safety(s, targets);
    }
    const sigma = level in AIM_ERROR ? AIM_ERROR[level] : AIM_ERROR.normal;
    return {
      place: pick.place,
      ang: pick.ang + gauss(rand) * sigma,
      speed: Math.max(VMIN, Math.min(VMAX, pick.speed * (1 + gauss(rand) * (PLANNERS[level] ? sigma * 4 : 0.03)))),
    };
  }

  // How easy the best direct pot is for whoever is at the table in `s` (0 = nothing on).
  function ease(s) {
    if (s.inHand) return 0.2;
    const cands = potCandidates(s, s.balls[0].x, s.balls[0].y, legalTargets(s), null, []);
    let best = 0;
    for (const c of cands) if (c.score > best) best = c.score;
    return Math.min(best, 0.2);
  }

  // The strong levels look one shot further: every shot is played out, a pot is worth more when it
  // leaves another pot, and when nothing goes in the cue ball is left where the opponent has least.
  // If no straight pot works, a sweep of angles finds bank shots, combinations and safeties.
  function plan(s, cands, cfg) {
    const me = s.turn;
    let best = null, bestVal = -Infinity;
    const consider = (place, ang, speed) => {
      const c = clone(s);
      if (place) { c.balls[0].x = place.x; c.balls[0].y = place.y; }
      shoot(c, ang, speed);
      run(c);
      const r = resolve(c);
      let val;
      if (r.winner === me) val = 100;
      else if (r.winner != null) val = -100;
      else if (r.foul) val = -50;
      else if (r.keep) val = 10 + ease(c) * 40 + r.potted.length * 0.3;
      else val = -ease(c) * 40;
      if (val > bestVal) { bestVal = val; best = { place, ang, speed }; }
    };
    for (const c of cands.slice(0, cfg.top)) {
      for (const mult of [0.8, 1, 1.25, 1.6]) consider(c.place, c.ang, Math.min(VMAX, c.speed * mult));
    }
    if (bestVal < 10) {
      const place = s.inHand && cands[0] && cands[0].place ? cands[0].place : null;
      for (let k = 0; k < cfg.scan; k++) {
        const ang = (k / cfg.scan) * TAU;
        for (const speed of [520, 900, 1350]) consider(place, ang, speed);
      }
    }
    return best;
  }

  // Nothing pottable: find any shot that reaches a legal ball without giving the game away.
  function safety(s, targets) {
    const me = s.turn, cue = s.balls[0];
    const ok = (r) => !r.foul && r.winner !== 1 - me;
    const near = targets.slice().sort((a, b) => Math.hypot(s.balls[a].x - cue.x, s.balls[a].y - cue.y) - Math.hypot(s.balls[b].x - cue.x, s.balls[b].y - cue.y));
    for (const id of near) {
      const t = s.balls[id];
      const base = Math.atan2(t.y - cue.y, t.x - cue.x);
      for (const off of [0, 0.4, -0.4, 0.8, -0.8]) {
        const gx = t.x - Math.cos(base + off) * 2 * R, gy = t.y - Math.sin(base + off) * 2 * R;
        if (!pathClear(s, cue.x, cue.y, gx, gy, 0, id)) continue;
        const ang = Math.atan2(gy - cue.y, gx - cue.x);
        const speed = Math.max(320, Math.min(900, speedFor(Math.hypot(gx - cue.x, gy - cue.y) + 220)));
        if (ok(simulate(s, null, ang, speed))) return { place: null, ang, speed };
      }
    }
    // Snookered: look for a way round off the cushions.
    for (const speed of [700, 1050]) {
      for (let k = 0; k < 120; k++) {
        const ang = (k / 120) * TAU;
        if (ok(simulate(s, null, ang, speed))) return { place: null, ang, speed };
      }
    }
    const t = s.balls[near[0]];
    return { place: null, ang: Math.atan2(t.y - cue.y, t.x - cue.x), speed: 600 };
  }

  const Pool = {
    W, HT, H, R, X0, Y0, X1, Y1, HX, DT, VMAX, VMIN, POCKETS,
    newGame, clone, shoot, step, run, resolve, energy, preview, aiShot,
    legalFirst, legalCuePos, placeCue, groupOf, remaining, onEight,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Pool;
  if (typeof window === 'undefined' || !window.Duo) return;

  // =====================================================================
  // Page: drawing, pointer aiming and turn flow.
  // =====================================================================

  const COLORS = ['#f6f2e6', '#f2c11d', '#2a5fd0', '#d8372c', '#6d3fa8', '#ef7d1a', '#1f8a54', '#8c2f2a', '#15171a'];
  const IVORY = '#f6f2e6';
  const LABEL = { solid: 'Solids', stripe: 'Stripes' };

  window.Duo.init({
    id: 'pool', title: 'Pool',
    firstMove: true,
    accent: '#1f7a5a', accentDark: '#35b98c',
    players: ['Player 1', 'Player 2'],
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['expert', 'Expert'], ['master', 'Master']] }],
    help: '<p>Eight-ball. Pot all seven of your balls (solids 1–7 or stripes 9–15), then the black 8.</p>'
      + '<ul><li><b>Aim:</b> press anywhere on the table and drag <em>back</em>, like a catapult. The line shows where the cue ball goes, the ring is where it lands and the short lines show how both balls leave. Drag further for more power; a longer drag also aims more finely. Let go to shoot, or let go near where you started to cancel.</li>'
      + '<li>The table is open after the break. The first ball you then pot decides whether you are solids or stripes.</li>'
      + '<li>Pot one of your own and you shoot again.</li>'
      + '<li><b>Fouls:</b> potting the cue ball, hitting nothing, or hitting the wrong ball first. Your opponent gets ball in hand: drag the cue ball anywhere, then shoot.</li>'
      + '<li>Pot the 8 after clearing your group to win. Pot it early, or with a foul, and you lose. (On the break it just comes back up.)</li></ul>',
    start(ctx) {
      const cv = ctx.canvas(W, H);
      const g = cv.g;
      const css = getComputedStyle(document.documentElement);
      const read = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
      const C = {
        felt: read('--felt', '#1f7a5a'), card: read('--card', '#fffdf8'), line: read('--line', '#dbd5c5'),
        muted: read('--muted', '#646d7a'), p: [read('--p0', '#d1478b'), read('--p1', '#3566e0')],
      };
      const s = newGame(Math.random);
      s.turn = ctx.first; // whoever moves first breaks, with ball in hand behind the line
      const names = ctx.names;
      const you = (i) => names[i] === 'You';
      const poss = (i) => (you(i) ? 'Your' : names[i] + '’s');
      const verb = (i, plural, singular) => names[i] + ' ' + (you(i) ? plural : singular);

      // Each ball keeps a 3D orientation so the number spot and stripe roll as it moves.
      const look = s.balls.map((b) => {
        const a = Math.random() * TAU;
        return { s: [0, 0, 1], a: [Math.cos(a), Math.sin(a), 0], px: b.x, py: b.y };
      });
      const flat = { s: [0, 0, 1], a: [0, 1, 0] };
      const sinking = []; // balls dropping into a pocket
      let drag = null; // the pointer gesture in progress
      let aim = null; // { ang, power } while a shot is lined up (human or computer)
      let strike = null; // the cue following through just after a shot
      let glide = null; // the computer moving the cue ball into place
      let acc = 0;
      let unit = 1; // logical pixels per CSS pixel, so lines stay visible on a phone
      let clock = 0;

      const table = buildTable();

      function buildTable() {
        const off = document.createElement('canvas');
        const dpr = cv.canvas.width / W;
        off.width = cv.canvas.width; off.height = Math.round(HT * dpr);
        const t = off.getContext('2d');
        t.setTransform(dpr, 0, 0, dpr, 0, 0);
        const wood = t.createLinearGradient(0, 0, 0, HT);
        wood.addColorStop(0, '#8d5a33'); wood.addColorStop(0.5, '#6e4325'); wood.addColorStop(1, '#85522e');
        t.fillStyle = wood; t.fillRect(0, 0, W, HT);
        t.strokeStyle = 'rgba(255, 220, 170, .18)'; t.lineWidth = 2; t.strokeRect(5, 5, W - 10, HT - 10);
        // Felt bed, slightly lit in the middle.
        t.fillStyle = C.felt; t.fillRect(X0 - CUSH, Y0 - CUSH, PW + 2 * CUSH, Y1 - Y0 + 2 * CUSH);
        const glow = t.createRadialGradient(XM, YM, 40, XM, YM, 420);
        glow.addColorStop(0, 'rgba(255, 255, 255, .13)'); glow.addColorStop(1, 'rgba(0, 0, 0, .12)');
        t.fillStyle = glow; t.fillRect(X0 - CUSH, Y0 - CUSH, PW + 2 * CUSH, Y1 - Y0 + 2 * CUSH);
        // Head string and foot spot.
        t.strokeStyle = 'rgba(255, 255, 255, .13)'; t.lineWidth = 1.5;
        t.beginPath(); t.moveTo(HX, Y0); t.lineTo(HX, Y1); t.stroke();
        t.fillStyle = 'rgba(255, 255, 255, .25)';
        t.beginPath(); t.arc(FX, YM, 2.5, 0, TAU); t.fill();
        // Cushions: the same cloth, a shade darker, cut back at each pocket.
        const poly = (pts) => {
          t.beginPath(); pts.forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y))); t.closePath();
          t.fillStyle = C.felt; t.fill(); t.fillStyle = 'rgba(0, 0, 0, .24)'; t.fill();
          t.strokeStyle = 'rgba(255, 255, 255, .10)'; t.lineWidth = 1;
          t.beginPath(); t.moveTo(pts[0][0], pts[0][1]); t.lineTo(pts[1][0], pts[1][1]); t.stroke();
        };
        [[Y0, -1], [Y1, 1]].forEach(([y, d]) => {
          poly([[X0 + CG, y], [XM - SG, y], [XM - SG + 4, y + d * CUSH], [X0 + CG - CUSH, y + d * CUSH]]);
          poly([[XM + SG, y], [X1 - CG, y], [X1 - CG + CUSH, y + d * CUSH], [XM + SG - 4, y + d * CUSH]]);
        });
        [[X0, -1], [X1, 1]].forEach(([x, d]) => {
          poly([[x, Y0 + CG], [x, Y1 - CG], [x + d * CUSH, Y1 - CG + CUSH], [x + d * CUSH, Y0 + CG - CUSH]]);
        });
        POCKETS.forEach((p) => {
          t.fillStyle = 'rgba(0, 0, 0, .35)';
          t.beginPath(); t.arc(p.hx, p.hy, p.hr + 3, 0, TAU); t.fill();
          const hole = t.createRadialGradient(p.hx, p.hy, 2, p.hx, p.hy, p.hr);
          hole.addColorStop(0, '#000'); hole.addColorStop(1, '#14181c');
          t.fillStyle = hole;
          t.beginPath(); t.arc(p.hx, p.hy, p.hr, 0, TAU); t.fill();
        });
        // Sights on the rails.
        t.fillStyle = 'rgba(255, 240, 210, .6)';
        for (let i = 1; i < 8; i++) {
          if (i === 4) continue;
          const x = X0 + (PW * i) / 8;
          [11, HT - 11].forEach((y) => { t.beginPath(); t.arc(x, y, 2.4, 0, TAU); t.fill(); });
        }
        for (let i = 1; i < 4; i++) {
          const y = Y0 + ((Y1 - Y0) * i) / 4;
          [11, W - 11].forEach((x) => { t.beginPath(); t.arc(x, y, 2.4, 0, TAU); t.fill(); });
        }
        return off;
      }

      // ---------- ball drawing ----------

      // White end-cap of a striped ball: everything on the sphere further than h along `axis`.
      function cap(r, ax, ay, az) {
        const h = 0.56, rho = Math.sqrt(1 - h * h);
        const m = Math.hypot(ax, ay);
        if (m < 1e-4) {
          if (az > 0) { g.beginPath(); g.arc(0, 0, rho * r, 0, TAU); g.fill(); }
          return;
        }
        // Circle of latitude: centre h*axis, spanned by e1 (in the screen plane) and e2.
        const e1x = ay / m, e1y = -ax / m;
        const e2x = (az * ax) / m, e2y = (az * ay) / m;
        const q = (h * az) / (rho * m); // the circle is in front of the ball where sin t <= q
        if (q <= -1) return;
        const full = q >= 1;
        const t0 = full ? 0 : Math.PI - Math.asin(q), t1 = full ? TAU : TAU + Math.asin(q);
        const N = 18;
        g.beginPath();
        for (let i = 0; i <= N; i++) {
          const t = t0 + ((t1 - t0) * i) / N, ct = Math.cos(t), st = Math.sin(t);
          const x = (h * ax + rho * (ct * e1x + st * e2x)) * r, y = (h * ay + rho * (ct * e1y + st * e2y)) * r;
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
          if (i === N && !full) {
            // Close the shape out past the rim on the cap's side; the ball clip trims it.
            const ox = (ax / m) * 2 * r, oy = (ay / m) * 2 * r;
            const fx = (h * ax + rho * (Math.cos(t0) * e1x + Math.sin(t0) * e2x)) * r, fy = (h * ay + rho * (Math.cos(t0) * e1y + Math.sin(t0) * e2y)) * r;
            g.lineTo(x + ox, y + oy); g.lineTo(fx + ox, fy + oy);
          }
        }
        g.closePath(); g.fill();
      }

      function spot(r, id, sx, sy, sz) {
        if (sz < 0.06) return;
        g.save();
        g.translate(sx * r, sy * r);
        g.rotate(Math.atan2(sy, sx));
        g.scale(sz, 1); // foreshortened towards the rim
        g.beginPath();
        if (id) {
          g.fillStyle = IVORY; g.arc(0, 0, r * 0.47, 0, TAU); g.fill();
        } else {
          g.fillStyle = '#c9412f'; g.arc(0, 0, r * 0.13, 0, TAU); g.fill();
        }
        g.restore();
        if (id && sz > 0.5) {
          g.globalAlpha = Math.min(1, (sz - 0.5) * 4);
          g.fillStyle = '#15171a';
          g.font = '700 ' + (r * (id > 9 ? 0.56 : 0.68)).toFixed(1) + 'px system-ui, sans-serif';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(id), sx * r, sy * r + r * 0.04);
          g.globalAlpha = 1;
        }
      }

      function drawBall(x, y, r, id, o) {
        g.save();
        g.translate(x, y);
        g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
        g.fillStyle = COLORS[id > 8 ? id - 8 : id];
        g.fillRect(-r, -r, 2 * r, 2 * r);
        if (id > 8) {
          g.fillStyle = IVORY;
          cap(r, o.a[0], o.a[1], o.a[2]);
          cap(r, -o.a[0], -o.a[1], -o.a[2]);
        }
        spot(r, id, o.s[0], o.s[1], o.s[2]);
        spot(r, id, -o.s[0], -o.s[1], -o.s[2]);
        const sh = g.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.05, 0, 0, r);
        sh.addColorStop(0, 'rgba(255, 255, 255, .62)');
        sh.addColorStop(0.28, 'rgba(255, 255, 255, .10)');
        sh.addColorStop(0.7, 'rgba(0, 0, 0, .06)');
        sh.addColorStop(1, 'rgba(0, 0, 0, .42)');
        g.fillStyle = sh; g.fillRect(-r, -r, 2 * r, 2 * r);
        g.restore();
      }

      // Rotate v about unit axis (kx, ky, 0) by angle th (Rodrigues).
      function roll(v, kx, ky, th) {
        const c = Math.cos(th), sn = Math.sin(th);
        const dot = kx * v[0] + ky * v[1];
        const cx = ky * v[2], cy = -kx * v[2], cz = kx * v[1] - ky * v[0];
        const x = v[0] * c + cx * sn + kx * dot * (1 - c);
        const y = v[1] * c + cy * sn + ky * dot * (1 - c);
        const z = v[2] * c + cz * sn;
        const n = Math.hypot(x, y, z) || 1;
        v[0] = x / n; v[1] = y / n; v[2] = z / n;
      }

      function updateLook() {
        s.balls.forEach((b, i) => {
          const o = look[i];
          const dx = b.x - o.px, dy = b.y - o.py;
          o.px = b.x; o.py = b.y;
          const d = Math.hypot(dx, dy);
          if (!b.on || d < 1e-3 || d > 60) return; // a jump (respot, ball in hand) is not rolling
          roll(o.s, -dy / d, dx / d, d / R);
          roll(o.a, -dy / d, dx / d, d / R);
        });
      }

      // ---------- chips and status ----------

      function chips() {
        [0, 1].forEach((i) => {
          const grp = s.groups[i];
          const left = grp ? remaining(s, grp) : 0;
          ctx.setScore(i, !grp ? 'Open' : left ? LABEL[grp] + ' ' + left : '8-ball');
        });
      }

      const human = () => !ctx.over && s.phase === 'aim' && !ctx.isCpu(s.turn);
      const AIM_HINT = ctx.coarse ? 'Drag back anywhere to aim, lift to shoot.' : 'Drag back anywhere to aim, release to shoot.';

      function report(r) {
        const p = r.shooter;
        if (r.winner != null) {
          const w = r.winner;
          const wins = verb(w, 'win', 'wins') + '!';
          const text = r.eight === 'win' ? verb(p, 'pot', 'pots') + ' the 8 — ' + wins
            : r.eight === 'early' ? verb(p, 'pot', 'pots') + ' the 8 too early — ' + wins
              : verb(p, 'foul', 'fouls') + ' on the 8 — ' + wins;
          ctx.setStatus(text);
          ctx.end({ winner: w, text });
          return;
        }
        const n = s.turn;
        let text;
        if (r.foul) {
          text = 'Foul — ' + (r.foul === 'scratch' ? 'cue ball potted' : r.foul === 'nohit' ? 'no ball hit' : 'wrong ball hit first') + '. '
            + verb(n, 'have', 'has') + ' ball in hand' + (ctx.isCpu(n) ? '.' : ': drag the cue ball, then shoot.');
        } else {
          const bits = [];
          if (r.respot8) bits.push('The 8 comes back up.');
          if (r.assigned) bits.push(verb(p, 'are', 'is') + ' ' + LABEL[r.assigned].toLowerCase() + '.');
          if (r.keep) bits.push(r.assigned ? verb(p, 'shoot', 'shoots') + ' again.' : 'Potted — ' + verb(p, 'shoot', 'shoots').replace(/^You/, 'you') + ' again.');
          else bits.push(poss(n) + ' turn' + (onEight(s, n) ? ' — on the 8.' : '.'));
          text = bits.join(' ');
        }
        ctx.setStatus(text);
      }

      function nextTurn() {
        ctx.setTurn(s.turn);
        chips();
        if (ctx.isCpu(s.turn)) ctx.after(650, cpuTurn);
      }

      const powerOf = (speed) => (speed - VMIN) / (VMAX - VMIN);

      function fire(ang, speed) {
        const c = s.balls[0];
        strike = { x: c.x, y: c.y, ang, t: 0, gap: 6 + powerOf(speed) * 70 };
        aim = null;
        shoot(s, ang, speed);
      }

      function cpuTurn() {
        if (ctx.over || s.phase !== 'aim') return;
        const shot = aiShot(s, ctx.opt.level, Math.random);
        let wait = 0;
        if (shot.place) {
          const c = s.balls[0];
          glide = { fx: c.x, fy: c.y, t: 0 };
          placeCue(s, shot.place.x, shot.place.y);
          wait = 550;
        }
        // Show the line for a moment so the shot can be read before it is played.
        ctx.after(wait, () => {
          aim = { ang: shot.ang, power: 0, target: powerOf(shot.speed), cpu: true };
          ctx.after(1000, () => fire(shot.ang, shot.speed));
        });
      }

      // ---------- pointer ----------

      function tryPlace(x, y) {
        const maxX = s.inHand === 'kitchen' ? HX : X1 - R;
        const clamp = () => { x = Math.max(X0 + R, Math.min(maxX, x)); y = Math.max(Y0 + R, Math.min(Y1 - R, y)); };
        clamp();
        // Slide off any ball the finger is over instead of refusing to move.
        for (let it = 0; it < 6; it++) {
          for (const b of s.balls) {
            if (!b.on || !b.id) continue;
            const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy);
            if (d < 2 * R + 0.8) { const k = (2 * R + 0.8) / (d || 1); x = b.x + (d ? dx : 1) * k; y = b.y + dy * k; }
          }
          clamp();
        }
        placeCue(s, x, y);
      }

      ctx.on(cv.canvas, 'pointerdown', (e) => {
        if (drag || !human() || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const p = cv.point(e), c = s.balls[0];
        try { cv.canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        if (s.inHand && Math.hypot(p.x - c.x, p.y - c.y) < Math.max(2.2 * R, 26 * unit)) {
          drag = { id: e.pointerId, type: 'place', ox: c.x - p.x, oy: c.y - p.y };
        } else {
          drag = { id: e.pointerId, type: 'aim', sx: e.clientX, sy: e.clientY };
          aim = { ang: 0, power: 0, idle: true };
        }
        e.preventDefault();
      });
      ctx.on(cv.canvas, 'pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!human()) { drag = null; aim = null; return; }
        if (drag.type === 'place') {
          const p = cv.point(e);
          tryPlace(p.x + drag.ox, p.y + drag.oy);
          return;
        }
        // Measured in CSS pixels so a thumb-sized pull means the same on any screen.
        const dx = drag.sx - e.clientX, dy = drag.sy - e.clientY, len = Math.hypot(dx, dy);
        const dead = 12, full = Math.max(90, Math.min(160, (W / unit) * 0.32));
        if (len < dead) { aim.idle = true; aim.power = 0; return; }
        aim.idle = false;
        aim.ang = Math.atan2(dy, dx);
        aim.power = Math.min(1, (len - dead) / (full - dead));
      });
      const release = (cancel) => (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag;
        drag = null;
        if (d.type !== 'aim') return;
        const a = aim;
        aim = null;
        if (cancel || !a || a.idle || !human()) return;
        ctx.setStatus('');
        fire(a.ang, VMIN + a.power * (VMAX - VMIN));
      };
      ctx.on(cv.canvas, 'pointerup', release(false));
      ctx.on(cv.canvas, 'pointercancel', release(true));

      // ---------- frame ----------

      function drawAim() {
        const c = s.balls[0];
        const pv = preview(s, aim.ang);
        const dx = Math.cos(aim.ang), dy = Math.sin(aim.ang);
        const lw = Math.max(1.6, 1.5 * unit);
        const bad = pv.hit != null && !legalFirst(s, pv.hit);
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(255, 255, 255, .8)'; g.lineWidth = lw;
        g.beginPath(); g.moveTo(c.x + dx * (R + 2), c.y + dy * (R + 2)); g.lineTo(pv.x, pv.y); g.stroke();
        if (pv.hit != null) {
          // Where the object ball goes, and where the cue ball glances off to.
          const ol = 34 + 90 * pv.cut, cl = 60 * Math.sqrt(Math.max(0, 1 - pv.cut * pv.cut));
          g.strokeStyle = bad ? 'rgba(255, 120, 110, .9)' : 'rgba(255, 255, 255, .8)';
          g.beginPath(); g.moveTo(pv.bx + pv.nx * R, pv.by + pv.ny * R); g.lineTo(pv.bx + pv.nx * (R + ol), pv.by + pv.ny * (R + ol)); g.stroke();
          if (cl > 4) {
            g.strokeStyle = 'rgba(255, 255, 255, .45)';
            g.beginPath(); g.moveTo(pv.x + pv.tx * R, pv.y + pv.ty * R); g.lineTo(pv.x + pv.tx * (R + cl), pv.y + pv.ty * (R + cl)); g.stroke();
          }
        }
        g.fillStyle = 'rgba(255, 255, 255, .16)';
        g.strokeStyle = bad ? 'rgba(255, 120, 110, .95)' : 'rgba(255, 255, 255, .9)';
        g.beginPath(); g.arc(pv.x, pv.y, R - lw / 2, 0, TAU); g.fill(); g.stroke();
      }

      function drawCue(x, y, ang, gap, alpha) {
        g.save();
        g.globalAlpha = alpha;
        g.translate(x, y);
        g.rotate(ang + Math.PI);
        const a = R + gap, len = 330;
        g.fillStyle = 'rgba(0, 0, 0, .25)';
        g.beginPath(); g.moveTo(a, 1); g.lineTo(a + len, -1); g.lineTo(a + len, 11); g.lineTo(a, 7); g.closePath(); g.fill();
        const wood = g.createLinearGradient(0, -6, 0, 6);
        wood.addColorStop(0, '#f0d9a8'); wood.addColorStop(0.5, '#d9b574'); wood.addColorStop(1, '#a97f45');
        g.fillStyle = wood;
        g.beginPath(); g.moveTo(a, -2.6); g.lineTo(a + len, -5.5); g.lineTo(a + len, 5.5); g.lineTo(a, 2.6); g.closePath(); g.fill();
        g.fillStyle = '#3a2a20';
        g.beginPath(); g.moveTo(a + len * 0.66, -4.5); g.lineTo(a + len, -5.5); g.lineTo(a + len, 5.5); g.lineTo(a + len * 0.66, 4.5); g.closePath(); g.fill();
        g.fillStyle = '#eef0f2'; g.fillRect(a + 3, -2.7, 7, 5.4);
        g.fillStyle = '#3f79c9'; g.fillRect(a, -2.6, 3.5, 5.2);
        g.restore();
      }

      function drawStrip() {
        g.fillStyle = C.card; g.fillRect(0, HT, W, STRIP);
        g.fillStyle = C.line; g.fillRect(0, HT, W, 1.5);
        const y = HT + STRIP / 2 + 1, r = 11;
        [0, 1].forEach((i) => {
          // Before groups are settled, solids collect on the left and stripes on the right.
          const grp = s.groups[i] || (i ? 'stripe' : 'solid');
          const dir = i ? -1 : 1, x0 = i ? W - 18 : 18;
          g.fillStyle = s.groups[i] ? C.p[i] : C.line;
          g.beginPath(); g.arc(x0, y, 6.5, 0, TAU); g.fill();
          const got = s.potted.filter((id) => groupOf(id) === grp);
          for (let k = 0; k < 7; k++) {
            const x = x0 + dir * (26 + k * 26);
            if (k < got.length) drawBall(x, y, r, got[k], flat);
            else { g.strokeStyle = C.line; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r - 1, 0, TAU); g.stroke(); }
          }
        });
        if (aim && !aim.idle) {
          const bw = 190, bh = 12, bx = XM - bw / 2, by = y - bh / 2;
          g.fillStyle = C.line;
          g.beginPath(); g.roundRect(bx, by, bw, bh, 6); g.fill();
          if (aim.power > 0.005) {
            const grad = g.createLinearGradient(bx, 0, bx + bw, 0);
            grad.addColorStop(0, '#39b36b'); grad.addColorStop(0.6, '#e9b824'); grad.addColorStop(1, '#de4a35');
            g.save();
            g.beginPath(); g.roundRect(bx, by, bw, bh, 6); g.clip();
            g.fillStyle = grad; g.fillRect(bx, by, bw * aim.power, bh);
            g.restore();
          }
        } else if (s.potted.includes(8)) {
          drawBall(XM, y, r, 8, flat);
        }
      }

      function draw() {
        g.clearRect(0, 0, W, H);
        g.drawImage(table, 0, 0, W, HT);
        const c = s.balls[0];
        const showHand = s.inHand && human();
        if (showHand && s.inHand === 'kitchen') {
          g.strokeStyle = 'rgba(255, 255, 255, .5)'; g.lineWidth = Math.max(1.5, unit);
          g.setLineDash([8, 8]);
          g.beginPath(); g.moveTo(HX + R, Y0 + 2); g.lineTo(HX + R, Y1 - 2); g.stroke();
          g.setLineDash([]);
        }
        for (const k of sinking) {
          const p = POCKETS[k.pocket], f = Math.min(1, k.t / 0.22);
          drawBall(k.x + (p.hx - k.x) * f, k.y + (p.hy - k.y) * f, R * (1 - 0.45 * f), k.id, look[k.id]);
          g.fillStyle = 'rgba(0, 0, 0, ' + (0.75 * f).toFixed(2) + ')';
          g.beginPath(); g.arc(k.x + (p.hx - k.x) * f, k.y + (p.hy - k.y) * f, R * (1 - 0.45 * f) + 0.5, 0, TAU); g.fill();
        }
        let cx = c.x, cy = c.y;
        if (glide) { const f = Math.min(1, glide.t / 0.45), e = f * f * (3 - 2 * f); cx = glide.fx + (c.x - glide.fx) * e; cy = glide.fy + (c.y - glide.fy) * e; }
        g.fillStyle = 'rgba(0, 0, 0, .28)';
        for (const b of s.balls) {
          if (!b.on) continue;
          g.beginPath(); g.ellipse((b.id ? b.x : cx) + 2.5, (b.id ? b.y : cy) + 3.5, R, R * 0.95, 0, 0, TAU); g.fill();
        }
        const lining = aim && !aim.idle && s.phase === 'aim' && !glide;
        if (lining) drawAim();
        for (const b of s.balls) {
          if (b.on) drawBall(b.id ? b.x : cx, b.id ? b.y : cy, R, b.id, look[b.id]);
        }
        if (showHand && !lining) {
          // A breathing ring says "pick me up".
          const pulse = 0.5 + 0.5 * Math.sin(clock * 4);
          g.strokeStyle = 'rgba(255, 255, 255, ' + (0.55 + 0.35 * pulse).toFixed(2) + ')';
          g.lineWidth = Math.max(2, 1.6 * unit);
          g.setLineDash([6, 6]);
          g.beginPath(); g.arc(c.x, c.y, R + 7 + 3 * pulse, 0, TAU); g.stroke();
          g.setLineDash([]);
        }
        if (lining) drawCue(c.x, c.y, aim.ang, 6 + aim.power * 70, 1);
        if (strike) {
          const f = strike.t / 0.3;
          drawCue(strike.x, strike.y, strike.ang, Math.max(-4, strike.gap * (1 - f * 5)), Math.max(0, 1 - f));
        }
        drawStrip();
      }

      function rest() {
        const r = resolve(s);
        report(r);
        if (r.winner != null) { chips(); return; }
        nextTurn();
      }

      ctx.onFrame((dt) => {
        clock += dt;
        const w = cv.canvas.getBoundingClientRect().width;
        unit = w > 0 ? W / w : 1;
        if (s.phase === 'moving') {
          acc += dt;
          let seen = s.shot.pots.length, live = true;
          while (acc >= DT && live) {
            acc -= DT;
            live = step(s);
            while (seen < s.shot.pots.length) { const k = s.shot.pots[seen++]; sinking.push({ id: k.id, pocket: k.pocket, x: k.x, y: k.y, t: 0 }); }
          }
          if (!live) { acc = 0; rest(); }
        }
        updateLook();
        if (aim && aim.cpu) aim.power = Math.min(aim.target, aim.power + dt * 1.6); // the computer draws the cue back
        if (strike) { strike.t += dt; if (strike.t > 0.3) strike = null; }
        if (glide) { glide.t += dt; if (glide.t > 0.45) glide = null; }
        for (let i = sinking.length - 1; i >= 0; i--) { sinking[i].t += dt; if (sinking[i].t > 0.22) sinking.splice(i, 1); }
        draw();
      });

      ctx.setStatus(ctx.isCpu(s.turn) ? 'Computer to break.' : verb(s.turn, 'break', 'breaks') + '. ' + AIM_HINT + ' You can move the cue ball behind the line first.');
      nextTurn();
    },
  });
})();
