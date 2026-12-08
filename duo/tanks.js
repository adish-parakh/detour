(() => {
  'use strict';

  // =====================================================================================
  // Simulation. Nothing in this half touches the DOM, so it can be run headless in node.
  // =====================================================================================

  const COLS = 8, ROWS = 5, CELL = 90;
  const W = COLS * CELL, H = ROWS * CELL;
  const WALL = 6;            // wall thickness
  const R = 16;              // tank collision radius
  const SR = 3.5;            // shell radius
  const STEP = 1 / 120;      // fixed time step: a shell moves < 2px per step, far less than a wall is thick
  const SPEED = 100, REVERSE = 70, TURN = 3.3;
  const SHELL_SPEED = 215, SHELL_LIFE = 8, MAX_BOUNCES = 5, MAX_SHELLS = 4, RELOAD = 0.22;
  const HIT = R + 1;         // shell centre this close to a tank centre is a hit
  const MUZZLE = R - 6.5;    // shells start inside the tank's own circle, which is never inside a wall
  const ROUND_LIMIT = 90;    // seconds before a round is called off
  const OPEN = 0.5;          // share of the maze's leftover walls that get knocked out
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  };
  const angDiff = (to, from) => wrap(to - from);
  const cellOf = (x, y) => clamp(Math.floor(y / CELL), 0, ROWS - 1) * COLS + clamp(Math.floor(x / CELL), 0, COLS - 1);
  const centreX = (cell) => ((cell % COLS) + 0.5) * CELL;
  const centreY = (cell) => (Math.floor(cell / COLS) + 0.5) * CELL;

  // ---------- arena ----------

  // A depth-first maze is connected by construction; knocking more walls out keeps it connected
  // and turns the corridors into an open arena with cover.
  function makeMaze(rng) {
    const n = COLS * ROWS;
    const wallR = new Array(n).fill(true); // wall on the right edge of each cell
    const wallD = new Array(n).fill(true); // wall on the bottom edge of each cell
    const seen = new Array(n).fill(false);
    const stack = [Math.floor(rng() * n)];
    seen[stack[0]] = true;
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const c = cur % COLS, r = (cur - c) / COLS;
      const opts = [];
      for (let d = 0; d < 4; d++) {
        const nc = c + DX[d], nr = r + DY[d];
        if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && !seen[nr * COLS + nc]) opts.push(d);
      }
      if (!opts.length) { stack.pop(); continue; }
      const d = opts[Math.floor(rng() * opts.length)];
      const nxt = (r + DY[d]) * COLS + c + DX[d];
      if (d === 0) wallR[cur] = false;
      else if (d === 2) wallR[nxt] = false;
      else if (d === 1) wallD[cur] = false;
      else wallD[nxt] = false;
      seen[nxt] = true;
      stack.push(nxt);
    }
    for (let i = 0; i < n; i++) {
      const c = i % COLS, r = (i - c) / COLS;
      if (c < COLS - 1 && wallR[i] && rng() < OPEN) wallR[i] = false;
      if (r < ROWS - 1 && wallD[i] && rng() < OPEN) wallD[i] = false;
    }
    return { wallR, wallD, rects: buildRects(wallR, wallD) };
  }

  // Can you drive from cell (c, r) in direction d (0 right, 1 down, 2 left, 3 up)?
  function open(maze, c, r, d) {
    const i = r * COLS + c;
    if (d === 0) return c < COLS - 1 && !maze.wallR[i];
    if (d === 2) return c > 0 && !maze.wallR[i - 1];
    if (d === 1) return r < ROWS - 1 && !maze.wallD[i];
    return r > 0 && !maze.wallD[i - COLS];
  }

  // Walls as axis-aligned rectangles; runs along one grid line are merged into one long rectangle.
  function buildRects(wallR, wallD) {
    const rects = [];
    const h = WALL / 2;
    for (let k = 0; k <= ROWS; k++) {
      let from = -1;
      for (let c = 0; c <= COLS; c++) {
        const has = c < COLS && (k === 0 || k === ROWS || wallD[(k - 1) * COLS + c]);
        if (has && from < 0) from = c;
        if (!has && from >= 0) {
          rects.push({ x0: from * CELL - h, y0: k * CELL - h, x1: c * CELL + h, y1: k * CELL + h });
          from = -1;
        }
      }
    }
    for (let k = 0; k <= COLS; k++) {
      let from = -1;
      for (let r = 0; r <= ROWS; r++) {
        const has = r < ROWS && (k === 0 || k === COLS || wallR[r * COLS + k - 1]);
        if (has && from < 0) from = r;
        if (!has && from >= 0) {
          rects.push({ x0: k * CELL - h, y0: from * CELL - h, x1: k * CELL + h, y1: r * CELL + h });
          from = -1;
        }
      }
    }
    return rects;
  }

  // Breadth-first search over cells. order lists cells nearest first.
  function bfs(maze, start) {
    const n = COLS * ROWS;
    const dist = new Array(n).fill(-1);
    const prev = new Array(n).fill(-1);
    const order = [start];
    dist[start] = 0;
    for (let q = 0; q < order.length; q++) {
      const cur = order[q];
      const c = cur % COLS, r = (cur - c) / COLS;
      for (let d = 0; d < 4; d++) {
        if (!open(maze, c, r, d)) continue;
        const nxt = (r + DY[d]) * COLS + c + DX[d];
        if (dist[nxt] >= 0) continue;
        dist[nxt] = dist[cur] + 1;
        prev[nxt] = cur;
        order.push(nxt);
      }
    }
    return { dist, prev, order };
  }

  function newRound(rng) {
    const maze = makeMaze(rng);
    // One tank starts near the left edge, the other in a cell that is (almost) as far away as the maze allows.
    const a = Math.floor(rng() * ROWS) * COLS + Math.floor(rng() * 2);
    const { dist } = bfs(maze, a);
    const max = Math.max(...dist);
    const far = [];
    dist.forEach((d, i) => { if (d >= max - 1) far.push(i); });
    const b = far[Math.floor(rng() * far.length)];
    const cells = rng() < 0.5 ? [a, b] : [b, a];
    const tanks = cells.map((cell) => {
      const c = cell % COLS, r = (cell - c) / COLS;
      const ways = [0, 1, 2, 3].filter((d) => open(maze, c, r, d));
      const d = ways.length ? ways[Math.floor(rng() * ways.length)] : 0;
      return { x: centreX(cell), y: centreY(cell), a: wrap(d * Math.PI / 2), cool: 0, tread: 0 };
    });
    return { maze, rects: maze.rects, tanks, shells: [], time: 0, over: false, winner: null, hit: [false, false], timeout: false };
  }

  // ---------- geometry ----------

  // Slide a circle out of every wall it overlaps. Returns false if it cannot be freed (caller keeps the old spot).
  const pushed = { x: 0, y: 0 };
  function pushOut(rects, x, y) {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (let i = 0; i < rects.length; i++) {
        const q = rects[i];
        const dx = x - clamp(x, q.x0, q.x1), dy = y - clamp(y, q.y0, q.y1);
        const d2 = dx * dx + dy * dy;
        if (d2 >= R * R) continue;
        if (d2 < 1e-9) return false;
        const d = Math.sqrt(d2);
        x += (dx / d) * (R - d);
        y += (dy / d) * (R - d);
        moved = true;
      }
      if (!moved) break;
    }
    for (let i = 0; i < rects.length; i++) {
      const q = rects[i];
      const dx = x - clamp(x, q.x0, q.x1), dy = y - clamp(y, q.y0, q.y1);
      if (dx * dx + dy * dy < (R - 0.01) * (R - 0.01)) return false;
    }
    pushed.x = x;
    pushed.y = y;
    return true;
  }

  // Is a shell centred here touching a wall? (Walls grown by the shell radius.)
  function shellBlocked(rects, x, y) {
    for (let i = 0; i < rects.length; i++) {
      const q = rects[i];
      if (x > q.x0 - SR && x < q.x1 + SR && y > q.y0 - SR && y < q.y1 + SR) return true;
    }
    return false;
  }

  // First wall (grown by pad) a ray meets. Result in ray.t (distance) and ray.axis (0 = hit a vertical face).
  const ray = { t: Infinity, axis: 0 };
  function castRay(rects, x, y, dx, dy, pad) {
    let best = Infinity, axis = 0;
    for (let i = 0; i < rects.length; i++) {
      const q = rects[i];
      const x0 = q.x0 - pad, x1 = q.x1 + pad, y0 = q.y0 - pad, y1 = q.y1 + pad;
      let ex, lx, ey, ly;
      if (dx !== 0) {
        const a = (x0 - x) / dx, b = (x1 - x) / dx;
        ex = a < b ? a : b; lx = a < b ? b : a;
      } else {
        if (x <= x0 || x >= x1) continue;
        ex = -Infinity; lx = Infinity;
      }
      if (dy !== 0) {
        const a = (y0 - y) / dy, b = (y1 - y) / dy;
        ey = a < b ? a : b; ly = a < b ? b : a;
      } else {
        if (y <= y0 || y >= y1) continue;
        ey = -Infinity; ly = Infinity;
      }
      const enter = ex > ey ? ex : ey, leave = lx < ly ? lx : ly;
      // Rays that start inside a grown wall (a tank hugging it) ignore that wall instead of counting as blocked.
      if (enter < leave && enter > -1e-7 && enter < best) { best = enter; axis = ex > ey ? 0 : 1; }
    }
    ray.t = best;
    ray.axis = axis;
    return best;
  }

  const clearLine = (rects, x0, y0, x1, y1, pad) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-6) return true;
    return castRay(rects, x0, y0, (x1 - x0) / len, (y1 - y0) / len, pad) >= len;
  };

  // Distance along a ray (up to len) at which it enters a circle, or -1.
  function rayCircle(px, py, dx, dy, cx, cy, rad, len) {
    const mx = cx - px, my = cy - py;
    const c = mx * mx + my * my - rad * rad;
    if (c <= 0) return 0;
    const b = mx * dx + my * dy;
    const disc = b * b - c;
    if (disc < 0) return -1;
    const t = b - Math.sqrt(disc);
    return t < 0 || t > len ? -1 : t;
  }

  // ---------- one fixed step of the round ----------

  // inputs[i] = { turn: -1..1, drive: -1..1, fire: boolean }
  function step(state, inputs, dt) {
    if (state.over) return;
    state.time += dt;
    const { rects, tanks, shells } = state;

    for (let i = 0; i < 2; i++) {
      const t = tanks[i], inp = inputs[i] || {};
      const turn = clamp(+inp.turn || 0, -1, 1), drive = clamp(+inp.drive || 0, -1, 1);
      t.a = wrap(t.a + turn * TURN * dt);
      if (drive) {
        const v = drive * (drive > 0 ? SPEED : REVERSE);
        const other = tanks[1 - i];
        if (pushOut(rects, t.x + Math.cos(t.a) * v * dt, t.y + Math.sin(t.a) * v * dt) &&
            Math.hypot(pushed.x - other.x, pushed.y - other.y) >= 2 * R) {
          t.x = pushed.x;
          t.y = pushed.y;
          t.tread += v * dt;
        }
      }
      t.cool = Math.max(0, t.cool - dt);
      if (inp.fire && t.cool <= 0) {
        let live = 0;
        for (const s of shells) if (s.owner === i) live++;
        if (live < MAX_SHELLS) {
          const cx = Math.cos(t.a), cy = Math.sin(t.a);
          shells.push({ x: t.x + cx * MUZZLE, y: t.y + cy * MUZZLE, vx: cx * SHELL_SPEED, vy: cy * SHELL_SPEED,
            owner: i, life: SHELL_LIFE, bounces: 0, armed: false });
          t.cool = RELOAD;
        }
      }
    }

    for (let k = shells.length - 1; k >= 0; k--) {
      const s = shells[k];
      s.life -= dt;
      // Move one axis at a time; a blocked axis flips its velocity, which is the bounce.
      let bounced = false;
      const nx = s.x + s.vx * dt;
      if (shellBlocked(rects, nx, s.y)) { s.vx = -s.vx; bounced = true; } else s.x = nx;
      const ny = s.y + s.vy * dt;
      if (shellBlocked(rects, s.x, ny)) { s.vy = -s.vy; bounced = true; } else s.y = ny;
      if (bounced) s.bounces++;
      // A shell cannot hurt its own tank until it has left the barrel or come back off a wall.
      const own = tanks[s.owner];
      if (!s.armed && (bounced || Math.hypot(s.x - own.x, s.y - own.y) > R + SR + 2)) s.armed = true;
      let gone = s.life <= 0 || s.bounces > MAX_BOUNCES;
      for (let i = 0; i < 2; i++) {
        if (s.owner === i && !s.armed) continue;
        if (Math.hypot(s.x - tanks[i].x, s.y - tanks[i].y) < HIT) { state.hit[i] = true; gone = true; }
      }
      if (gone) shells.splice(k, 1);
    }

    if (state.hit[0] || state.hit[1]) {
      state.over = true;
      state.winner = state.hit[0] && state.hit[1] ? null : state.hit[0] ? 1 : 0;
    } else if (state.time >= ROUND_LIMIT) {
      state.over = true;
      state.timeout = true;
    }
  }

  // Turn towards a heading and drive once roughly lined up. Used by the computer and by the touch stick.
  function steer(t, ang, canReverse) {
    let diff = angDiff(ang, t.a), dir = 1;
    if (canReverse && Math.abs(diff) > Math.PI / 2) { diff = angDiff(ang + Math.PI, t.a); dir = -1; }
    const off = Math.abs(diff);
    return { turn: clamp(diff * 6, -1, 1), drive: dir * (off < 0.35 ? 1 : off < 1.1 ? 0.45 : 0) };
  }

  // ---------- computer player ----------

  const LEVELS = {
    //        reaction     aim error   bank shots     lead target  dodge horizon  pause between shots  own shells  self-check bounces
    easy:   { think: 0.42, err: 0.17,  bounce: false, lead: false, dodge: 0,      wait: 1.3,           shells: 2,  safe: 1, pace: 0.8 },
    normal: { think: 0.2,  err: 0.06,  bounce: true,  lead: false, dodge: 0.7,    wait: 0.75,          shells: 3,  safe: 3, pace: 1 },
    hard:   { think: 0.1,  err: 0.012, bounce: true,  lead: true,  dodge: 1.4,    wait: 0.4,           shells: 4,  safe: 5, pace: 1 },
  };

  function newAI(level, rng) {
    return { lv: LEVELS[level] || LEVELS.normal, rng: rng || Math.random, t: 0, wait: 0.7,
      aim: null, way: null, dodge: null, unstick: 0, unTurn: 1, stuck: 0,
      lastX: 0, lastY: 0, seenX: null, seenY: 0, seenAt: 0, evx: 0, evy: 0 };
  }

  // Follow a shot from tank `me` fired at angle `ang` through up to maxBounces bounces.
  function trace(state, me, ang, maxBounces) {
    const t = state.tanks[me], e = state.tanks[1 - me];
    let dx = Math.cos(ang), dy = Math.sin(ang);
    let px = t.x + dx * MUZZLE, py = t.y + dy * MUZZLE;
    let total = 0, first = -1;
    for (let seg = 0; seg <= maxBounces; seg++) {
      const len = castRay(state.rects, px, py, dx, dy, SR);
      const axis = ray.axis;
      if (first < 0) first = len;
      const te = rayCircle(px, py, dx, dy, e.x, e.y, HIT, len);
      const ts = seg > 0 ? rayCircle(px, py, dx, dy, t.x, t.y, HIT, len) : -1;
      if (te >= 0 && (ts < 0 || te <= ts)) return { hit: 'enemy', dist: total + te, bounces: seg, first };
      if (ts >= 0) return { hit: 'self', dist: total + ts, bounces: seg, first };
      if (!isFinite(len)) break;
      px += dx * len;
      py += dy * len;
      total += len;
      if (axis === 0) dx = -dx; else dy = -dy;
    }
    return { hit: null, dist: total, bounces: maxBounces, first };
  }

  // Bank shot: mirror the target across each wall face line and aim at the reflection;
  // trace() then confirms there really is a wall where the shell needs to bounce.
  function bankShot(state, me) {
    const t = state.tanks[me], e = state.tanks[1 - me];
    const off = WALL / 2 + SR;
    let best = null, bestDist = Infinity;
    const test = (ang) => {
      const res = trace(state, me, ang, 1);
      if (res.hit === 'enemy' && res.bounces === 1 && res.dist < bestDist) { best = ang; bestDist = res.dist; }
    };
    for (let k = 0; k <= COLS; k++) {
      for (let s = -1; s <= 1; s += 2) {
        const line = k * CELL + s * off;
        if ((t.x - line) * (e.x - line) > 0) test(Math.atan2(e.y - t.y, 2 * line - e.x - t.x));
      }
    }
    for (let k = 0; k <= ROWS; k++) {
      for (let s = -1; s <= 1; s += 2) {
        const line = k * CELL + s * off;
        if ((t.y - line) * (e.y - line) > 0) test(Math.atan2(2 * line - e.y - t.y, e.x - t.x));
      }
    }
    return best;
  }

  // Predict every live shell along its bounces; if one is about to pass through us, pick a sideways escape heading.
  function findDodge(state, me, horizon) {
    const t = state.tanks[me];
    let soon = Infinity, sx = 0, sy = 0, sdx = 0, sdy = 0;
    for (const s of state.shells) {
      let px = s.x, py = s.y;
      let dx = s.vx / SHELL_SPEED, dy = s.vy / SHELL_SPEED;
      let left = SHELL_SPEED * Math.min(horizon, s.life), gone = 0, bounces = s.bounces;
      for (let seg = 0; left > 0 && bounces <= MAX_BOUNCES; seg++) {
        const wall = castRay(state.rects, px, py, dx, dy, SR);
        const axis = ray.axis;
        const len = Math.min(wall, left);
        const u = clamp((t.x - px) * dx + (t.y - py) * dy, 0, len);
        const near = Math.hypot(px + dx * u - t.x, py + dy * u - t.y);
        if (near < R + SR + 5 && (s.owner !== me || s.armed || seg > 0)) {
          const when = (gone + u) / SHELL_SPEED;
          if (when < soon) { soon = when; sx = px; sy = py; sdx = dx; sdy = dy; }
          break;
        }
        if (wall >= left) break;
        px += dx * wall;
        py += dy * wall;
        gone += wall;
        left -= wall;
        bounces++;
        if (axis === 0) dx = -dx; else dy = -dy;
      }
    }
    if (soon === Infinity) return null;
    // Step off the shell's line on the side we are already on, if there is room; otherwise the other side.
    const side = sdx * (t.y - sy) - sdy * (t.x - sx) >= 0 ? 1 : -1;
    for (const sg of [side, -side]) {
      const ex = -sdy * sg, ey = sdx * sg;
      if (clearLine(state.rects, t.x, t.y, t.x + ex * R * 2.4, t.y + ey * R * 2.4, R - 1)) return Math.atan2(ey, ex);
    }
    return Math.atan2(sdx * side, -sdy * side);
  }

  // Next point to drive to: BFS to the nearest cell whose centre can see the enemy, else to the enemy's cell.
  function findWay(state, me) {
    const t = state.tanks[me], e = state.tanks[1 - me];
    const mine = cellOf(t.x, t.y), theirs = cellOf(e.x, e.y);
    const { prev, order } = bfs(state.maze, mine);
    const atCentre = Math.hypot(t.x - centreX(mine), t.y - centreY(mine)) < 5;
    let goal = theirs;
    for (const cell of order) {
      if (cell === mine && atCentre) continue; // already here and still no shot: keep closing in
      if (clearLine(state.rects, centreX(cell), centreY(cell), e.x, e.y, SR + 0.5)) { goal = cell; break; }
    }
    if (goal === mine) return atCentre ? null : { x: centreX(mine), y: centreY(mine) };
    let next = goal;
    while (prev[next] !== mine && prev[next] >= 0) next = prev[next];
    let wx = centreX(next), wy = centreY(next);
    // Off-centre and the straight line would clip a corner: square up in our own cell first.
    if (!atCentre && !clearLine(state.rects, t.x, t.y, wx, wy, R - 1)) { wx = centreX(mine); wy = centreY(mine); }
    return { x: wx, y: wy };
  }

  function think(state, me, ai) {
    const lv = ai.lv, t = state.tanks[me], e = state.tanks[1 - me];

    // Enemy velocity from the last two looks, for leading the target.
    if (ai.seenX != null && state.time > ai.seenAt) {
      const span = state.time - ai.seenAt;
      ai.evx = (e.x - ai.seenX) / span;
      ai.evy = (e.y - ai.seenY) / span;
    }
    ai.seenX = e.x; ai.seenY = e.y; ai.seenAt = state.time;

    ai.dodge = lv.dodge ? findDodge(state, me, lv.dodge) : null;

    let aim = null;
    if (clearLine(state.rects, t.x, t.y, e.x, e.y, SR + 0.5)) {
      let tx = e.x, ty = e.y;
      if (lv.lead) {
        const fly = Math.hypot(e.x - t.x, e.y - t.y) / SHELL_SPEED;
        const lx = e.x + ai.evx * fly, ly = e.y + ai.evy * fly;
        if (clearLine(state.rects, t.x, t.y, lx, ly, SR + 0.5)) { tx = lx; ty = ly; }
      }
      aim = Math.atan2(ty - t.y, tx - t.x);
    } else if (lv.bounce) {
      aim = bankShot(state, me);
    }
    ai.aim = aim == null ? null : aim + (ai.rng() * 2 - 1) * lv.err;
    ai.way = aim == null ? findWay(state, me) : null;

    // Wedged against something while trying to drive: back off for a moment.
    if (ai.way && ai.dodge == null && Math.hypot(t.x - ai.lastX, t.y - ai.lastY) < 1) {
      ai.stuck += lv.think;
      if (ai.stuck > 1.2) { ai.stuck = 0; ai.unstick = 0.5; ai.unTurn = ai.rng() < 0.5 ? -1 : 1; }
    } else {
      ai.stuck = 0;
    }
    ai.lastX = t.x;
    ai.lastY = t.y;
  }

  // Called once per fixed step; returns the computer's controls for tank `me`.
  function aiStep(state, me, ai, dt) {
    const lv = ai.lv, t = state.tanks[me];
    ai.t -= dt;
    ai.wait = Math.max(0, ai.wait - dt);
    // Re-plan on the reaction timer, or straight away on reaching a waypoint so it does not overshoot.
    if (ai.t <= 0 || (ai.way && Math.hypot(ai.way.x - t.x, ai.way.y - t.y) < 4)) {
      ai.t = lv.think * (0.8 + 0.4 * ai.rng());
      think(state, me, ai);
    }
    const out = { turn: 0, drive: 0, fire: false };
    if (ai.unstick > 0) {
      ai.unstick -= dt;
      out.turn = ai.unTurn;
      out.drive = -1;
    } else if (ai.dodge != null) {
      // Forwards or backwards, whichever end already points nearer the escape heading.
      const s = steer(t, ai.dodge, true);
      out.turn = s.turn;
      out.drive = Math.cos(angDiff(ai.dodge, t.a));
    } else if (ai.aim != null) {
      out.turn = clamp(angDiff(ai.aim, t.a) * 8, -1, 1);
    } else if (ai.way) {
      const s = steer(t, Math.atan2(ai.way.y - t.y, ai.way.x - t.x), false);
      out.turn = s.turn;
      out.drive = s.drive * lv.pace;
    }
    if (ai.aim != null && ai.wait <= 0 && t.cool <= 0 && Math.abs(angDiff(ai.aim, t.a)) < 0.045) {
      let live = 0;
      for (const s of state.shells) if (s.owner === me) live++;
      if (live < lv.shells) {
        // Do not fire point-blank into a wall or along a path that comes straight back.
        const res = trace(state, me, t.a, lv.safe);
        if (res.hit !== 'self' && res.first > 30) {
          out.fire = true;
          ai.wait = lv.wait * (0.8 + 0.4 * ai.rng());
        }
      }
    }
    return out;
  }

  const logic = { COLS, ROWS, CELL, W, H, WALL, R, SR, STEP, MAX_SHELLS, MAX_BOUNCES, newRound, step, newAI, aiStep, open, bfs, steer };

  // =====================================================================================
  // Page: input, drawing and the match around the simulation.
  // =====================================================================================

  const PAD = 5; // room around the arena so the outer wall is fully on the canvas
  const KEYS = [
    { left: 'KeyA', right: 'KeyD', fwd: 'KeyW', back: 'KeyS' },
    { left: 'ArrowLeft', right: 'ArrowRight', fwd: 'ArrowUp', back: 'ArrowDown' },
  ];
  const FIRE = { Space: 0, KeyF: 0, Enter: 1, Slash: 1 };

  function start(ctx) {
    const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const col = { tank: [css('--p0') || '#d1478b', css('--p1') || '#3566e0'], floor: css('--card') || '#fffdf8',
      ink: css('--ink') || '#18202b', line: css('--line') || '#dbd5c5', font: css('--display') || 'system-ui, sans-serif' };
    const target = parseInt(ctx.opt.target, 10) || 5;
    const cv = ctx.canvas(W + PAD * 2, H + PAD * 2);
    cv.canvas.classList.add('tanks-canvas');
    const g = cv.g;

    // A focused button or select would swallow Space / Enter / WASD, so hand focus back to the page.
    const focused = document.activeElement;
    if (focused && focused !== document.body && /^(BUTTON|SELECT)$/.test(focused.tagName)) focused.blur();

    // Touch controls: stick + fire for player 1 on the left, mirrored for player 2 on the right.
    const sticks = [null, null];
    const wantFire = [false, false];
    if (ctx.coarse) {
      const bar = ctx.el('div', 'touchbar tanks-bar');
      const left = ctx.el('div', 'side');
      const right = ctx.el('div', 'side');
      bar.append(left, right);
      ctx.stage.append(bar);
      sticks[0] = ctx.stick(left, ctx.names[0] + ' drive');
      ctx.pad(left, 'Fire', () => { wantFire[0] = true; });
      if (!ctx.cpu) {
        ctx.pad(right, 'Fire', () => { wantFire[1] = true; });
        sticks[1] = ctx.stick(right, ctx.names[1] + ' drive');
      }
      left.classList.add('tanks-p0');
      right.classList.add('tanks-p1');
    }

    const helpOpen = () => !!document.querySelector('dialog[open]');
    ctx.on(window, 'keydown', (e) => {
      if (!(e.code in FIRE) || helpOpen()) return;
      if (e.target !== document.body && e.target !== document.documentElement) return; // leave focused controls alone
      e.preventDefault();
      if (e.repeat) return;
      // Against the computer both sets of keys drive your tank.
      wantFire[ctx.cpu ? 0 : FIRE[e.code]] = true;
    });

    const score = [0, 0];
    let round = 0, state = null, ai = null;
    let phase = 'ready', phaseT = 0, acc = 0;
    let sparks = [], rings = [];
    ctx.setTurn(null);
    ctx.setScore(0, 0);
    ctx.setScore(1, 0);

    function nextRound(replay) {
      if (!replay) round++;
      state = newRound(Math.random);
      ai = ctx.cpu ? newAI(ctx.opt.level, Math.random) : null;
      phase = 'ready';
      phaseT = 1;
      acc = 0;
      sparks = [];
      rings = [];
      wantFire[0] = wantFire[1] = false;
      ctx.setStatus('Round ' + round + ' · first to ' + target);
    }

    function human(i) {
      const k = ctx.keys;
      const sets = i === 0 ? (ctx.cpu ? KEYS : [KEYS[0]]) : [KEYS[1]];
      let turn = 0, drive = 0;
      for (const s of sets) {
        turn += (k.has(s.right) ? 1 : 0) - (k.has(s.left) ? 1 : 0);
        drive += (k.has(s.fwd) ? 1 : 0) - (k.has(s.back) ? 1 : 0);
      }
      const st = sticks[i];
      if (st && !turn && !drive) {
        const m = Math.hypot(st.x, st.y);
        if (m > 0.25) {
          // Stick points where the tank should go; it swings round and drives that way.
          const s = steer(state.tanks[i], Math.atan2(st.y, st.x), false);
          turn = s.turn;
          drive = s.drive * Math.min(1, m * 1.3);
        }
      }
      const fire = wantFire[i];
      wantFire[i] = false;
      return { turn, drive, fire };
    }

    function explode(i) {
      const t = state.tanks[i];
      rings.push({ x: t.x, y: t.y, age: 0 });
      for (let n = 0; n < 30; n++) {
        const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 190;
        sparks.push({ x: t.x, y: t.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.7,
          size: 2 + Math.random() * 4, col: n % 3 === 0 ? '#ffb347' : n % 3 === 1 ? col.tank[i] : col.ink });
      }
    }

    function finishRound() {
      phase = 'boom';
      phaseT = 1.5;
      if (state.hit[0]) explode(0);
      if (state.hit[1]) explode(1);
      const w = state.winner;
      if (w != null) {
        score[w]++;
        ctx.setScore(w, score[w]);
        ctx.setStatus(ctx.names[w] + (ctx.names[w] === 'You' ? ' take' : ' takes') + ' round ' + round + '.');
      } else {
        ctx.setStatus(state.timeout ? 'Time ran out. Nobody scores — fresh arena.' : 'Both tanks hit. Nobody scores.');
      }
    }

    ctx.onFrame((dt) => {
      if (!helpOpen()) {
        if (phase === 'ready') {
          phaseT -= dt;
          if (phaseT <= 0) phase = 'play';
        } else if (phase === 'play') {
          acc += dt;
          while (acc >= STEP && !state.over) {
            acc -= STEP;
            step(state, [human(0), ai ? aiStep(state, 1, ai, STEP) : human(1)], STEP);
          }
          if (state.over) finishRound();
        } else if (phase === 'boom') {
          phaseT -= dt;
          if (phaseT <= 0) {
            const w = score[0] >= target ? 0 : score[1] >= target ? 1 : null;
            if (w != null) {
              phase = 'done';
              ctx.setStatus('Final score ' + score[0] + ' – ' + score[1] + '.');
              ctx.end({ winner: w });
            } else {
              nextRound(state.winner == null);
            }
          }
        }
        for (const p of sparks) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 1 - 2.2 * dt;
          p.vy *= 1 - 2.2 * dt;
          p.life -= dt;
        }
        sparks = sparks.filter((p) => p.life > 0);
        for (const r of rings) r.age += dt;
        rings = rings.filter((r) => r.age < 0.6);
      }
      draw();
    });

    function box(x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    }

    function drawTank(t, colour) {
      g.save();
      g.translate(t.x, t.y);
      g.rotate(t.a);
      // tracks, with cleats that scroll as the tank moves
      g.fillStyle = col.ink;
      box(-13.5, -11.5, 27, 6.5, 2);
      g.fill();
      box(-13.5, 5, 27, 6.5, 2);
      g.fill();
      g.strokeStyle = col.floor;
      g.globalAlpha = 0.45;
      g.lineWidth = 1.2;
      const shift = ((t.tread % 5) + 5) % 5;
      g.beginPath();
      for (let x = -12 + shift; x < 13; x += 5) {
        g.moveTo(x, -11);
        g.lineTo(x, -5.5);
        g.moveTo(x, 5.5);
        g.lineTo(x, 11);
      }
      g.stroke();
      g.globalAlpha = 1;
      // hull
      g.fillStyle = colour;
      box(-11.5, -8, 23, 16, 3);
      g.fill();
      // barrel and turret
      g.fillStyle = col.ink;
      box(2, -2.4, 16.5, 4.8, 1.2);
      g.fill();
      g.beginPath();
      g.arc(0, 0, 6.2, 0, Math.PI * 2);
      g.fillStyle = colour;
      g.fill();
      g.lineWidth = 1.6;
      g.strokeStyle = col.ink;
      g.stroke();
      g.restore();
    }

    function draw() {
      g.clearRect(0, 0, cv.w, cv.h);
      g.fillStyle = col.floor;
      g.fillRect(0, 0, cv.w, cv.h);
      g.save();
      g.translate(PAD, PAD);

      // faint floor grid so distance and heading are easier to read
      g.strokeStyle = col.line;
      g.globalAlpha = 0.5;
      g.lineWidth = 1;
      g.beginPath();
      for (let c = 1; c < COLS; c++) { g.moveTo(c * CELL, 0); g.lineTo(c * CELL, H); }
      for (let r = 1; r < ROWS; r++) { g.moveTo(0, r * CELL); g.lineTo(W, r * CELL); }
      g.stroke();
      g.globalAlpha = 1;

      g.fillStyle = col.ink;
      for (const q of state.rects) {
        box(q.x0, q.y0, q.x1 - q.x0, q.y1 - q.y0, 2);
        g.fill();
      }

      for (let i = 0; i < 2; i++) if (!state.hit[i]) drawTank(state.tanks[i], col.tank[i]);

      for (const s of state.shells) {
        g.beginPath();
        g.arc(s.x, s.y, SR, 0, Math.PI * 2);
        g.fillStyle = col.ink;
        g.fill();
        g.lineWidth = 1.4;
        g.strokeStyle = col.tank[s.owner];
        g.stroke();
      }

      for (const r of rings) {
        const k = r.age / 0.6;
        g.beginPath();
        g.arc(r.x, r.y, 8 + k * 46, 0, Math.PI * 2);
        g.strokeStyle = '#ffb347';
        g.globalAlpha = 1 - k;
        g.lineWidth = 6 * (1 - k) + 1;
        g.stroke();
      }
      for (const p of sparks) {
        g.globalAlpha = Math.min(1, p.life * 2);
        g.fillStyle = p.col;
        g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      g.globalAlpha = 1;
      g.restore();

      if (phase === 'ready') {
        const label = 'Round ' + round;
        g.font = '800 30px ' + col.font;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const tw = g.measureText(label).width + 44;
        g.globalAlpha = 0.92;
        g.fillStyle = col.ink;
        box(cv.w / 2 - tw / 2, cv.h / 2 - 28, tw, 56, 28);
        g.fill();
        g.globalAlpha = 1;
        g.fillStyle = col.floor;
        g.fillText(label, cv.w / 2, cv.h / 2 + 1);
      }
    }

    nextRound(false);
  }

  Duo.init({
    id: 'tanks',
    title: 'Tank Duel',
    accent: '#a2591b',
    accentDark: '#e59a52',
    players: ['Player 1', 'Player 2'],
    keys: true,
    logic,
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'target', label: 'First to', value: '5', choices: [['3', '3 rounds'], ['5', '5 rounds'], ['7', '7 rounds']] },
    ],
    help:
      '<p>Two tanks, one walled arena that is rebuilt every round. Land one shell on the other tank to take the round; ' +
      'first to the chosen number of rounds wins.</p>' +
      '<ul>' +
      '<li><b>Player 1:</b> <kbd>A</kbd> <kbd>D</kbd> turn, <kbd>W</kbd> <kbd>S</kbd> drive forwards and back, <kbd>Space</kbd> fire.</li>' +
      '<li><b>Player 2:</b> <kbd>←</kbd> <kbd>→</kbd> turn, <kbd>↑</kbd> <kbd>↓</kbd> drive, <kbd>Enter</kbd> fire. ' +
      'Against the computer either set of keys drives your tank.</li>' +
      '<li><b>Touch:</b> push the stick in the direction you want to go — the tank swings round to face that way and drives. ' +
      'Tap <b>Fire</b> to shoot where the barrel points.</li>' +
      '<li>Shells bounce off walls up to five times and last a few seconds. They hit anything, including the tank that fired them, ' +
      'so firing point-blank into a wall is a bad idea.</li>' +
      '<li>Each tank can have four shells in the air at once.</li>' +
      '<li>If both tanks are hit at the same instant, or nobody is hit in 90 seconds, nobody scores and a new arena is built.</li>' +
      '</ul>',
    start,
  });
})();
