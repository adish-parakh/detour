// Grand Prix — a top-down open-wheel circuit race for Detour's head-to-head shell.
// The file has two halves: a DOM-free simulation (track geometry, car physics, lap logic, AI)
// that also runs headless in node, and the canvas/input layer that plugs it into Duo.
(() => {
  'use strict';

  // =====================================================================================
  // Simulation (no DOM in here)
  // =====================================================================================
  const Sim = (() => {
    const W = 800;
    const H = 520;
    const BAND = 40; // HUD strip along the top of the canvas; cars are kept below it
    const HALF = 24; // half the track width
    const CAR_R = 8; // collision radius

    // Car handling. Units are canvas pixels and seconds.
    const TOP = 290; // speed at which the engine runs out of push (drag makes the real top lower)
    const ACC = 205;
    const BRAKE = 390;
    const REV_TOP = 70;
    const DRAG = 0.25;
    const GRASS_DRAG = 1.7;
    const LAT = 500; // most sideways grip the tyres can give (px/s^2)
    const GRASS_LAT = 170;
    const GRIP = 14; // how fast sideways slip is scrubbed off while there is grip to spare
    const GRASS_GRIP = 3.2;
    const TURN_R0 = 12; // turning radius at walking pace ...
    const TURN_V2 = 625; // ... growing with speed squared, so full lock always asks a bit more than the tyres have
    const COAST = 38; // engine braking off the throttle
    const STEER_RATE = 7;

    // What the computer drivers plan with: comfortably inside the real limits.
    const AI_LAT = 345;
    const AI_BRAKE = 290;
    // Real top speed on tarmac: ACC * (1 - x^2) = DRAG * TOP * x.
    const VMAX = (() => {
      const b = (DRAG * TOP) / ACC;
      return TOP * ((-b + Math.sqrt(b * b + 4)) / 2);
    })();

    const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
    const wrap = (a) => {
      while (a > Math.PI) a -= 2 * Math.PI;
      while (a < -Math.PI) a += 2 * Math.PI;
      return a;
    };
    const rng = (seed) => {
      let s = seed >>> 0;
      return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };

    // Invented circuits. Each is a closed loop of control points, driven in the order given;
    // the first point is the start/finish line and sits on a straight.
    const TRACKS = [
      {
        id: 'harbour', name: 'Harbour Loop',
        pts: [[380, 96], [590, 96], [704, 128], [748, 232], [722, 350], [640, 436], [505, 452], [400, 398], [296, 446], [160, 454], [72, 388], [58, 250], [110, 132], [222, 96]],
      },
      {
        id: 'pinewood', name: 'Pinewood Ring',
        pts: [[300, 92], [500, 92], [668, 100], [744, 176], [716, 268], [610, 288], [556, 352], [604, 408], [606, 448], [550, 474], [400, 470], [250, 474], [150, 440], [176, 352], [270, 310], [280, 236], [196, 214], [118, 262], [62, 228], [64, 160], [130, 96]],
      },
      {
        id: 'copper', name: 'Copper Canyon',
        pts: [[430, 470], [240, 470], [100, 452], [58, 360], [110, 280], [240, 276], [330, 330], [420, 300], [400, 210], [280, 190], [150, 198], [84, 180], [64, 134], [120, 88], [300, 86], [520, 92], [690, 96], [746, 170], [700, 250], [590, 250], [540, 320], [610, 380], [716, 374], [750, 412], [742, 452], [660, 472]],
      },
      {
        id: 'saltmarsh', name: 'Saltmarsh Circuit',
        pts: [[420, 92], [600, 92], [716, 112], [744, 200], [690, 262], [580, 240], [500, 200], [420, 230], [430, 320], [540, 350], [680, 350], [744, 410], [690, 470], [520, 474], [330, 474], [150, 470], [62, 420], [80, 330], [190, 318], [300, 340], [330, 270], [250, 220], [130, 224], [58, 170], [110, 96], [260, 92]],
      },
      {
        id: 'foxglove', name: 'Foxglove Park',
        pts: [[600, 472], [440, 472], [300, 440], [200, 470], [90, 440], [60, 330], [120, 250], [230, 270], [300, 340], [400, 350], [470, 280], [420, 200], [300, 182], [170, 176], [84, 166], [64, 132], [84, 98], [170, 86], [330, 90], [540, 84], [700, 100], [746, 190], [700, 258], [636, 296], [646, 348], [700, 368], [740, 386], [752, 420], [738, 454], [690, 470]],
      },
    ];

    function catmull(p0, p1, p2, p3, t) {
      const t2 = t * t;
      const t3 = t2 * t;
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
    }

    const built = {};
    // Turns a circuit definition into evenly spaced centre-line samples with tangents,
    // normals, curvature, a target-speed profile for the AI and the lap-counting gates.
    function buildTrack(id) {
      if (built[id]) return built[id];
      const def = TRACKS.find((t) => t.id === id) || TRACKS[0];
      const cp = def.pts;
      const m = cp.length;
      const dense = [];
      for (let i = 0; i < m; i++) {
        const a = cp[(i - 1 + m) % m];
        const b = cp[i];
        const c = cp[(i + 1) % m];
        const d = cp[(i + 2) % m];
        for (let k = 0; k < 32; k++) dense.push([catmull(a[0], b[0], c[0], d[0], k / 32), catmull(a[1], b[1], c[1], d[1], k / 32)]);
      }
      const cum = [0];
      for (let i = 0; i < dense.length; i++) {
        const q = dense[(i + 1) % dense.length];
        cum.push(cum[i] + Math.hypot(q[0] - dense[i][0], q[1] - dense[i][1]));
      }
      const length = cum[dense.length];
      const n = Math.round(length / 4);
      const ds = length / n;
      const x = new Float64Array(n);
      const y = new Float64Array(n);
      let j = 0;
      for (let i = 0; i < n; i++) {
        const s = i * ds;
        while (cum[j + 1] < s) j++;
        const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
        const p = dense[j];
        const q = dense[(j + 1) % dense.length];
        x[i] = p[0] + (q[0] - p[0]) * f;
        y[i] = p[1] + (q[1] - p[1]) * f;
      }
      const tx = new Float64Array(n);
      const ty = new Float64Array(n);
      const nx = new Float64Array(n);
      const ny = new Float64Array(n);
      let k = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const a = (i - 1 + n) % n;
        const b = (i + 1) % n;
        const dx = x[b] - x[a];
        const dy = y[b] - y[a];
        const l = Math.hypot(dx, dy) || 1;
        tx[i] = dx / l; ty[i] = dy / l;
        nx[i] = -ty[i]; ny[i] = tx[i];
        const h1 = Math.atan2(y[i] - y[a], x[i] - x[a]);
        const h2 = Math.atan2(y[b] - y[i], x[b] - x[i]);
        k[i] = wrap(h2 - h1) / ds;
      }
      // Smooth the curvature a little so kerbs and braking points don't flicker.
      for (let pass = 0; pass < 2; pass++) {
        const out = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          let s = 0;
          for (let d = -2; d <= 2; d++) s += k[(i + d + n) % n];
          out[i] = s / 5;
        }
        k = out;
      }
      // Corner speed, then a backwards sweep so the AI starts braking early enough.
      const prof = new Float64Array(n);
      for (let i = 0; i < n; i++) prof[i] = Math.min(VMAX, Math.sqrt(AI_LAT / Math.max(Math.abs(k[i]), 1e-4)));
      for (let pass = 0; pass < 2; pass++) {
        for (let i = n - 1; i >= 0; i--) {
          const nxt = prof[(i + 1) % n];
          prof[i] = Math.min(prof[i], Math.sqrt(nxt * nxt + 2 * AI_BRAKE * ds));
        }
      }
      const tr = { id: def.id, name: def.name, n, ds, length, half: HALF, x, y, tx, ty, nx, ny, k, prof, gates: [], gateGap: 0 };
      // Checkpoint gates across the track. Each reaches sideways until it would enter ground
      // that is closer to a different part of the circuit, so a gate can only be crossed by
      // a car that is really on (or just beside) that stretch of road.
      const count = Math.max(10, Math.round(length / 110));
      tr.gateGap = n / count;
      const reach = (i, side) => {
        let ext = HALF + 6;
        while (ext < 84) {
          const px = x[i] + nx[i] * side * (ext + 4);
          const py = y[i] + ny[i] * side * (ext + 4);
          if (px < 0 || px > W || py < BAND || py > H) break;
          const near = nearest(tr, px, py);
          const d = Math.abs(near.i - i);
          if (Math.min(d, n - d) > 10 && near.d < ext) break;
          ext += 4;
        }
        return ext;
      };
      for (let g = 0; g < count; g++) {
        const i = Math.round((g * n) / count) % n;
        tr.gates.push({ i, x: x[i], y: y[i], tx: tx[i], ty: ty[i], nx: nx[i], ny: ny[i], lo: reach(i, -1), hi: reach(i, 1) });
      }
      built[id] = tr;
      return tr;
    }

    // Closest centre-line sample to a point, with the signed sideways offset from it.
    function nearest(tr, px, py) {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < tr.n; i++) {
        const dx = px - tr.x[i];
        const dy = py - tr.y[i];
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = i; }
      }
      return { i: best, d: Math.sqrt(bd), lat: (px - tr.x[best]) * tr.nx[best] + (py - tr.y[best]) * tr.ny[best] };
    }

    const AI_NAMES = ['Vesper', 'Kestrel', 'Onyx'];
    const PACE = { easy: 0.8, normal: 0.91, hard: 1.06 };

    function createRace({ track, laps, level, mode, seed }) {
      const tr = buildTrack(track);
      const rand = rng(seed == null ? 1 : seed);
      const two = mode === '2p';
      const humans = two ? 2 : 1;
      const total = 4;
      // Grid slots, two abreast. Two players share the front row; alone you start on row two.
      const slots = two ? [0, 1, 2, 3] : [2, 0, 1, 3];
      const cars = [];
      let aiSeen = 0;
      for (let id = 0; id < total; id++) {
        const slot = slots[id];
        const back = 20 + (slot >> 1) * 26;
        const side = slot & 1 ? 1 : -1;
        const i = (tr.n - Math.round(back / tr.ds)) % tr.n;
        const human = id < humans;
        const base = PACE[level] || PACE.normal;
        const c = {
          id, human,
          name: human ? (two ? 'Player ' + (id + 1) : 'You') : AI_NAMES[aiSeen],
          x: tr.x[i] + tr.nx[i] * side * 11,
          y: tr.y[i] + tr.ny[i] * side * 11,
          a: Math.atan2(tr.ty[i], tr.tx[i]),
          vx: 0, vy: 0, steer: 0,
          ni: i, off: 11, lat: side * 11, grass: false, skid: false,
          next: 0, gates: 0, lap: 0, lapStart: 0, last: null, best: null,
          finished: false, finishTime: null, wrong: 0, missed: false,
          ai: {
            // A human who has finished is driven home by the AI at cool-down pace.
            pace: human ? 0.85 : base - aiSeen * 0.028 + rand() * 0.012,
            offset: human ? 0 : (aiSeen - 1) * 7 + (rand() - 0.5) * 4,
            cut: human ? 6 : 5 + rand() * 5,
            line: side * 11, stuck: 0, rev: 0,
          },
        };
        if (!human) aiSeen++;
        cars.push(c);
      }
      return {
        track: tr, laps, mode, humans, cars,
        phase: 'lights', t: 0, lights: 0, goAt: 3.4 + rand() * 1.1,
        time: 0, sinceGo: 0, result: null, order: null,
        limit: 60 + laps * 90, // an abandoned race still has to end
      };
    }

    const ZERO = { throttle: 0, brake: 0, steer: 0 };
    const aiOut = { throttle: 0, brake: 0, steer: 0 };

    function aiInput(race, c, dt) {
      const tr = race.track;
      const ai = c.ai;
      const v = Math.hypot(c.vx, c.vy);
      const ca = Math.cos(c.a);
      const sa = Math.sin(c.a);
      // Traffic: match the speed of a car just ahead and pull out to the side with more room.
      let cap = Infinity;
      let want = null;
      for (const o of race.cars) {
        if (o === c) continue;
        const dx = o.x - c.x;
        const dy = o.y - c.y;
        const fwd = dx * ca + dy * sa;
        const lat = -dx * sa + dy * ca;
        if (fwd > 2 && fwd < 56 && Math.abs(lat) < 17) {
          const vo = o.vx * ca + o.vy * sa;
          cap = Math.min(cap, Math.max(vo < 40 ? 26 : 35, vo + (fwd - 22) * 4));
          const side = o.lat > 3 ? -1 : o.lat < -3 ? 1 : c.lat < o.lat ? -1 : 1;
          want = o.lat + side * 23;
        }
      }
      // Steer at a point further up the road the faster we go.
      const ahead = Math.max(3, Math.round((20 + v * 0.2) / tr.ds));
      const ti = (c.ni + ahead) % tr.n;
      if (want == null) want = c.grass ? 0 : ai.offset + clamp(tr.k[ti] * 600, -1, 1) * ai.cut;
      want = clamp(want, -(tr.half - 7), tr.half - 7);
      ai.line += clamp(want - ai.line, -70 * dt, 70 * dt);
      const gx = tr.x[ti] + tr.nx[ti] * ai.line;
      const gy = tr.y[ti] + tr.ny[ti] * ai.line;
      const diff = wrap(Math.atan2(gy - c.y, gx - c.x) - c.a);
      if (ai.rev > 0) {
        // Backing out of trouble, turning the nose towards the road.
        ai.rev -= dt;
        aiOut.throttle = 0; aiOut.brake = 1; aiOut.steer = diff > 0 ? -1 : 1;
        return aiOut;
      }
      ai.stuck = v < 12 ? ai.stuck + dt : 0;
      if (ai.stuck > 1.2) { ai.stuck = 0; ai.rev = 0.75; }
      let vt = tr.prof[(c.ni + 2) % tr.n] * ai.pace * (c.finished ? 0.6 : 1);
      vt = Math.min(vt, cap, 70 + 220 * Math.max(0, 1 - Math.abs(diff)));
      aiOut.throttle = clamp((vt - v) / 14, 0, 1);
      aiOut.brake = v > vt + 8 ? 1 : 0;
      aiOut.steer = clamp(diff * 3.2, -1, 1);
      return aiOut;
    }

    function stepCar(tr, c, inp, dt) {
      c.steer += clamp(inp.steer - c.steer, -STEER_RATE * dt, STEER_RATE * dt);
      const ca = Math.cos(c.a);
      const sa = Math.sin(c.a);
      let vf = c.vx * ca + c.vy * sa; // along the car
      let vl = -c.vx * sa + c.vy * ca; // sideways slip
      const grass = c.grass;
      const top = grass ? TOP * 0.5 : TOP;
      if (inp.throttle > 0) {
        const r = vf / top;
        vf += ACC * (grass ? 0.6 : 1) * inp.throttle * (1 - r * Math.abs(r)) * dt;
      }
      if (inp.brake > 0) {
        if (vf > 4) vf = Math.max(0, vf - (grass ? 210 : BRAKE) * inp.brake * dt);
        else if (vf > -REV_TOP) vf -= 130 * inp.brake * dt;
      }
      vf -= vf * (grass ? GRASS_DRAG : DRAG) * dt;
      if (!(inp.throttle > 0) && !(inp.brake > 0)) vf -= clamp(vf, -COAST * dt, COAST * dt);
      // Tyres pull the slip back to zero, but only as hard as the surface allows: ask for
      // more than that (too fast into a corner, or braking while turning) and the car slides.
      const cap = (grass ? GRASS_LAT : LAT) * (inp.brake > 0 && vf > 40 ? 0.8 : 1) * dt;
      const want = vl * (1 - Math.exp(-(grass ? GRASS_GRIP : GRIP) * dt));
      vl -= clamp(want, -cap, cap);
      c.skid = Math.abs(vl) > 36 && Math.abs(vf) > 50;
      c.a = wrap(c.a + (c.steer * vf) / (TURN_R0 + (vf * vf) / TURN_V2) * dt);
      // The velocity keeps its world direction while the nose turns: that lag is the slide.
      c.vx = vf * ca - vl * sa;
      c.vy = vf * sa + vl * ca;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      // Soft barrier around the edge of the canvas.
      const x0 = 8;
      const x1 = W - 8;
      const y0 = BAND + 8;
      const y1 = H - 8;
      const soft = 10;
      if (c.x < x0 + soft) c.vx += (x0 + soft - c.x) * 90 * dt;
      if (c.x > x1 - soft) c.vx -= (c.x - (x1 - soft)) * 90 * dt;
      if (c.y < y0 + soft) c.vy += (y0 + soft - c.y) * 90 * dt;
      if (c.y > y1 - soft) c.vy -= (c.y - (y1 - soft)) * 90 * dt;
      if (c.x < x0) { c.x = x0; c.vx = Math.max(c.vx, 0); }
      if (c.x > x1) { c.x = x1; c.vx = Math.min(c.vx, 0); }
      if (c.y < y0) { c.y = y0; c.vy = Math.max(c.vy, 0); }
      if (c.y > y1) { c.y = y1; c.vy = Math.min(c.vy, 0); }
    }

    function bump(a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= CAR_R * 2 || d === 0) return;
      const ux = dx / d;
      const uy = dy / d;
      const push = (CAR_R * 2 - d) / 2;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const j = (-(1 + 0.55) * rel) / 2; // equal masses, a bit of bounce
        a.vx -= j * ux; a.vy -= j * uy;
        b.vx += j * ux; b.vy += j * uy;
      }
    }

    // How far round the race a car is, in gates, for sorting the running order.
    function progress(race, c) {
      const tr = race.track;
      let d = (tr.gates[c.next].i - c.ni + tr.n) % tr.n;
      if (d > tr.n / 2) d = 0;
      return c.gates + 1 - Math.min(1, d / tr.gateGap);
    }

    function standings(race) {
      return race.cars.slice().sort((a, b) => {
        if (a.finished || b.finished) {
          if (a.finished && b.finished) return a.finishTime - b.finishTime;
          return a.finished ? -1 : 1;
        }
        return progress(race, b) - progress(race, a);
      });
    }

    // Did the move (px,py) -> car position take the car forwards through gate g?
    // Returns how far into the move it happened (0..1), or -1.
    function crossed(g, c, px, py) {
      const a0 = (px - g.x) * g.tx + (py - g.y) * g.ty;
      const a1 = (c.x - g.x) * g.tx + (c.y - g.y) * g.ty;
      if (!(a0 < 0 && a1 >= 0)) return -1;
      const f = a0 / (a0 - a1);
      const lat = (px + (c.x - px) * f - g.x) * g.nx + (py + (c.y - py) * f - g.y) * g.ny;
      return lat < -g.lo || lat > g.hi ? -1 : f;
    }

    function gateCheck(race, c, px, py, dt) {
      const tr = race.track;
      const count = tr.gates.length;
      let f = crossed(tr.gates[c.next], c, px, py);
      let hit = 1;
      if (f < 0 && c.next !== 0) {
        // Forgive one skipped gate (a wide moment, a clipped apex) so a small mistake never
        // strands a driver. The start/finish line itself always has to be crossed, and two
        // gates in a row can't be skipped, so real short cuts still don't pay.
        f = crossed(tr.gates[(c.next + 1) % count], c, px, py);
        hit = 2;
      }
      if (f < 0) return;
      const when = race.time - dt * (1 - f);
      for (let k = 0; k < hit; k++) {
        if (c.next === 0) {
          if (c.lap > 0) {
            c.last = when - c.lapStart;
            if (c.best == null || c.last < c.best) c.best = c.last;
          }
          c.lapStart = when;
          if (c.lap >= race.laps) {
            if (!c.finished) { c.finished = true; c.finishTime = when; }
          } else {
            c.lap++;
          }
        }
        c.next = (c.next + 1) % count;
        c.gates++;
      }
    }

    function decide(race) {
      if (race.result) return;
      const cars = race.cars;
      let winner;
      if (race.mode === '2p') {
        const a = cars[0];
        const b = cars[1];
        if (a.finished || b.finished) {
          if (a.finished && b.finished) winner = a.finishTime === b.finishTime ? null : a.finishTime < b.finishTime ? 0 : 1;
          else winner = a.finished ? 0 : 1;
        } else if (race.time > race.limit) {
          const pa = progress(race, a);
          const pb = progress(race, b);
          winner = Math.abs(pa - pb) < 0.05 ? null : pa > pb ? 0 : 1;
        }
      } else {
        // Alone you need the outright win; any rival home first settles it.
        const rival = cars.slice(1).filter((c) => c.finished).sort((p, q) => p.finishTime - q.finishTime)[0];
        const me = cars[0];
        if (me.finished) winner = rival && rival.finishTime <= me.finishTime ? 1 : 0;
        else if (rival || race.time > race.limit) winner = 1;
      }
      if (winner === undefined) return;
      race.order = standings(race);
      race.result = { winner };
    }

    // Advance the race by dt seconds. inputs[i] = { throttle, brake, steer } for human i.
    function step(race, dt, inputs) {
      const tr = race.track;
      if (race.phase === 'lights') {
        race.t += dt;
        race.lights = clamp(Math.floor(race.t / 0.6), 0, 5);
        if (race.t >= race.goAt) { race.phase = 'race'; race.lights = 0; }
      } else {
        race.time += dt;
        race.sinceGo += dt;
      }
      const racing = race.phase === 'race';
      for (const c of race.cars) {
        // Before lights out every input is simply ignored, so nobody can jump the start.
        const inp = !racing ? ZERO : c.human && !c.finished ? inputs[c.id] || ZERO : aiInput(race, c, dt);
        const px = c.x;
        const py = c.y;
        stepCar(tr, c, inp, dt);
        const nr = nearest(tr, c.x, c.y);
        c.ni = nr.i; c.off = nr.d; c.lat = nr.lat;
        c.grass = nr.d > tr.half + 3;
        if (racing) gateCheck(race, c, px, py, dt);
        if (c.human) {
          const along = c.vx * tr.tx[c.ni] + c.vy * tr.ty[c.ni];
          c.wrong = along < -25 ? c.wrong + dt : 0;
          // On the road but more than two gates past one that is still owed: the track was cut.
          const past = (c.ni - tr.gates[c.next].i + tr.n) % tr.n;
          c.missed = !c.finished && c.off < tr.half + 12 && past > tr.gateGap * 2.3 && past < tr.n / 2;
        }
      }
      const cars = race.cars;
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) bump(cars[i], cars[j]);
      if (racing) decide(race);
    }

    return { W, H, BAND, HALF, CAR_R, VMAX, TRACKS, buildTrack, nearest, createRace, step, standings, progress, rng, clamp };
  })();

  // Headless use: `require('./racing.js')` in node hands back the simulation only.
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Sim;
    return;
  }

  // =====================================================================================
  // Canvas, input and shell glue
  // =====================================================================================
  const { W, H, BAND } = Sim;
  const STEP = 1 / 120;
  const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const ORD = ['1st', '2nd', '3rd', '4th'];

  const fmt = (t) => {
    if (t == null) return '–';
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return m ? m + ':' + (s < 10 ? '0' : '') + s.toFixed(2) : s.toFixed(2);
  };

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function centreLine(g, tr) {
    g.beginPath();
    g.moveTo(tr.x[0], tr.y[0]);
    for (let i = 1; i < tr.n; i++) g.lineTo(tr.x[i], tr.y[i]);
    g.closePath();
  }

  // The scenery never changes during a race, so it is painted once into its own canvas.
  function paintTrack(tr, scale) {
    const cv = document.createElement('canvas');
    cv.width = W * scale;
    cv.height = H * scale;
    const g = cv.getContext('2d');
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const half = tr.half;
    const rand = Sim.rng(tr.n * 7919 + 17);
    const clear = (x, y, gap) => x > gap && x < W - gap && y > BAND + gap && y < H - gap && Sim.nearest(tr, x, y).d > half + gap;

    // Grass with mowing stripes.
    g.fillStyle = '#4c9648';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255, 255, 255, .045)';
    for (let x = -H; x < W; x += 56) {
      g.beginPath();
      g.moveTo(x, H); g.lineTo(x + 28, H); g.lineTo(x + 28 + H, 0); g.lineTo(x + H, 0);
      g.fill();
    }

    // A pond or two where there is room.
    let ponds = 0;
    for (let tries = 0; tries < 200 && ponds < 2; tries++) {
      const x = 40 + rand() * (W - 80);
      const y = BAND + 40 + rand() * (H - BAND - 80);
      const r = 20 + rand() * 12;
      if (!clear(x, y, r + 22)) continue;
      g.fillStyle = '#3d7f3a';
      g.beginPath(); g.ellipse(x, y, r + 5, r * 0.62 + 5, 0.3, 0, 7); g.fill();
      g.fillStyle = '#5aa7cf';
      g.beginPath(); g.ellipse(x, y, r, r * 0.62, 0.3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, .25)';
      g.beginPath(); g.ellipse(x - r * 0.25, y - r * 0.15, r * 0.4, r * 0.16, 0.3, 0, 7); g.fill();
      ponds++;
    }

    // Gravel on the outside of the sharper corners.
    g.fillStyle = '#d8c58d';
    for (let i = 0; i < tr.n; i += 2) {
      const k = tr.k[i];
      if (Math.abs(k) < 0.012) continue;
      const s = k > 0 ? -1 : 1;
      g.beginPath();
      g.arc(tr.x[i] + tr.nx[i] * s * (half + 13), tr.y[i] + tr.ny[i] * s * (half + 13), 13, 0, 7);
      g.fill();
    }

    // Verge, white edge lines, tarmac.
    g.lineJoin = 'round';
    g.lineCap = 'round';
    centreLine(g, tr);
    g.strokeStyle = '#5ea755'; g.lineWidth = half * 2 + 14; g.stroke();
    g.strokeStyle = '#f1f0ea'; g.lineWidth = half * 2 + 3; g.stroke();
    g.strokeStyle = '#3c4048'; g.lineWidth = half * 2; g.stroke();
    // Rubbered-in line down the middle.
    g.strokeStyle = 'rgba(0, 0, 0, .1)'; g.lineWidth = 16; g.stroke();

    // Red and white kerbs on both sides of every proper corner.
    for (let i = 0; i < tr.n; i++) {
      if (Math.abs(tr.k[i]) < 0.0105) continue;
      const j = (i + 1) % tr.n;
      g.fillStyle = (i >> 1) % 2 ? '#f4f2ec' : '#d6453c';
      for (const s of [-1, 1]) {
        const a = half - 1;
        const b = half + 5;
        g.beginPath();
        g.moveTo(tr.x[i] + tr.nx[i] * s * a, tr.y[i] + tr.ny[i] * s * a);
        g.lineTo(tr.x[i] + tr.nx[i] * s * b, tr.y[i] + tr.ny[i] * s * b);
        g.lineTo(tr.x[j] + tr.nx[j] * s * b, tr.y[j] + tr.ny[j] * s * b);
        g.lineTo(tr.x[j] + tr.nx[j] * s * a, tr.y[j] + tr.ny[j] * s * a);
        g.fill();
      }
    }

    // Chequered start/finish line and the grid boxes behind it.
    const ang = Math.atan2(tr.ty[0], tr.tx[0]);
    g.save();
    g.translate(tr.x[0], tr.y[0]);
    g.rotate(ang);
    const sq = 4;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < (half * 2) / sq; c++) {
        g.fillStyle = (r + c) % 2 ? '#15181d' : '#f4f2ec';
        g.fillRect(-sq + r * sq, -half + c * sq, sq, sq);
      }
    }
    g.strokeStyle = 'rgba(255, 255, 255, .7)';
    g.lineWidth = 1.2;
    for (let slot = 0; slot < 4; slot++) {
      const bx = -(20 + (slot >> 1) * 26) + 13;
      const by = (slot & 1 ? 1 : -1) * 11;
      g.beginPath();
      g.moveTo(bx - 7, by - 8); g.lineTo(bx, by - 8); g.lineTo(bx, by + 8); g.lineTo(bx - 7, by + 8);
      g.stroke();
    }
    g.restore();

    // A grandstand beside the start straight, on whichever side has room.
    for (const s of [-1, 1]) {
      const i = Math.round(tr.n * 0.012) % tr.n;
      const x = tr.x[i] + tr.nx[i] * s * (half + 30);
      const y = tr.y[i] + tr.ny[i] * s * (half + 30);
      const ok = [-40, 0, 40].every((d) => clear(x + tr.tx[i] * d, y + tr.ty[i] * d, 20));
      if (!ok) continue;
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.fillStyle = 'rgba(0, 0, 0, .18)';
      g.fillRect(-46, -9, 96, 22);
      g.fillStyle = '#c9ccd3';
      g.fillRect(-48, -11, 96, 22);
      const seats = ['#e2574c', '#f0c24b', '#4a90d9', '#f4f2ec'];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 22; c++) {
          g.fillStyle = seats[Math.floor(rand() * seats.length)];
          g.fillRect(-45 + c * 4.2, -8 + r * 6, 2.6, 3.4);
        }
      }
      g.restore();
      break;
    }

    // Trees and bushes scattered wherever the road isn't.
    for (let tries = 0, made = 0; tries < 400 && made < 46; tries++) {
      const x = 10 + rand() * (W - 20);
      const y = BAND + 10 + rand() * (H - BAND - 20);
      const r = 6 + rand() * 6;
      if (x < r || x > W - r || y < BAND + r || y > H - r || Sim.nearest(tr, x, y).d < half + 22 + r) continue;
      g.fillStyle = 'rgba(0, 0, 0, .16)';
      g.beginPath(); g.arc(x + 2.5, y + 3, r, 0, 7); g.fill();
      g.fillStyle = rand() < 0.5 ? '#2f6f38' : '#2a6540';
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, .13)';
      g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.5, 0, 7); g.fill();
      made++;
    }
    return cv;
  }

  function drawCar(g, c, body, helmet) {
    g.save();
    g.translate(c.x, c.y);
    g.rotate(c.a);
    g.scale(1.22, 1.22);
    // Shadow.
    g.fillStyle = 'rgba(0, 0, 0, .22)';
    g.fillRect(-8, -3.4, 17, 8.4);
    // Wheels; the fronts turn with the steering.
    g.fillStyle = '#17191d';
    g.fillRect(-7.6, -6, 4.6, 2.8);
    g.fillRect(-7.6, 3.2, 4.6, 2.8);
    for (const s of [-1, 1]) {
      g.save();
      g.translate(4.6, s * 4.6);
      g.rotate(c.steer * 0.45);
      g.fillRect(-2, -1.2, 4, 2.4);
      g.restore();
    }
    // Wings.
    g.fillStyle = '#22262d';
    g.fillRect(-9.4, -4.6, 2.2, 9.2);
    g.fillRect(7.2, -5, 1.9, 10);
    // Body: wide at the sidepods, tapering to the nose.
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(-8, -2);
    g.lineTo(-3.5, -3.3);
    g.lineTo(1.5, -3.1);
    g.lineTo(3.2, -1.4);
    g.lineTo(9.2, -0.9);
    g.lineTo(9.2, 0.9);
    g.lineTo(3.2, 1.4);
    g.lineTo(1.5, 3.1);
    g.lineTo(-3.5, 3.3);
    g.lineTo(-8, 2);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, .28)';
    g.fillRect(-7, -0.5, 15, 1);
    // Cockpit and helmet.
    g.fillStyle = '#17191d';
    g.beginPath(); g.ellipse(-0.6, 0, 2.6, 1.9, 0, 0, 7); g.fill();
    g.fillStyle = helmet;
    g.beginPath(); g.arc(-0.9, 0, 1.5, 0, 7); g.fill();
    g.restore();
  }

  Duo.init({
    id: 'racing',
    title: 'Grand Prix',
    accent: '#c2452f',
    accentDark: '#f0735a',
    players: ['Player 1', 'Player 2'],
    keys: true,
    options: [
      { id: 'track', label: 'Circuit', value: 'harbour', choices: Sim.TRACKS.map((t) => [t.id, t.name]) },
      { id: 'laps', label: 'Laps', value: '5', choices: [['3', '3'], ['5', '5'], ['8', '8']] },
      { id: 'level', label: 'Rivals', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    help:
      '<p>Race open-wheel cars around the circuit. Wait for the five red lights to go out, then be first across the line after the last lap.</p>' +
      '<ul>' +
      '<li><b>Player 1:</b> <kbd>W</kbd> accelerate, <kbd>S</kbd> brake / reverse, <kbd>A</kbd> <kbd>D</kbd> steer.</li>' +
      '<li><b>Player 2:</b> <kbd>↑</kbd> accelerate, <kbd>↓</kbd> brake / reverse, <kbd>←</kbd> <kbd>→</kbd> steer. Against the computer the arrow keys drive your car too.</li>' +
      '<li><b>Touch:</b> the car accelerates by itself; use the ◀ ▶ pads to steer and Brake to slow down (hold it at a standstill to reverse).</li>' +
      '<li>Brake before the kerbs: steering gets heavier with speed and the car slides if you ask too much of the tyres. Grass is slow and slippery.</li>' +
      '<li>A lap only counts if you follow the road. Cut a corner and the checkpoint you skipped flashes until you go back through it.</li>' +
      '<li><b>vs Computer:</b> you start behind three rivals and win only by finishing first; the Computer chip follows the best of them. <b>2 players:</b> whoever of you two finishes first wins, the other two cars are just traffic.</li>' +
      '</ul>',

    start(ctx) {
      const css = getComputedStyle(document.documentElement);
      const pick = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
      const col = {
        p0: pick('--p0', '#d1478b'), p1: pick('--p1', '#3566e0'),
        ink: pick('--ink', '#18202b'), card: pick('--card', '#fffdf8'),
        muted: pick('--muted', '#646d7a'), line: pick('--line', '#dbd5c5'),
      };
      const two = ctx.mode === '2p';
      const laps = Number(ctx.opt.laps) || 5;
      const race = Sim.createRace({
        track: ctx.opt.track, laps, level: ctx.opt.level, mode: ctx.mode,
        seed: Math.floor(Math.random() * 1e9),
      });
      const tr = race.track;
      // Alone, all three rivals wear the Computer's colour and differ by helmet;
      // with two players the extra cars get colours of their own.
      const paint = two
        ? [[col.p0, '#fff'], [col.p1, '#fff'], ['#e39a2d', '#fff'], ['#2aa79b', '#fff']]
        : [[col.p0, '#fff'], [col.p1, '#ffd34d'], [col.p1, '#ffffff'], [col.p1, '#ff8a5c']];

      const view = ctx.canvas(W, H);
      const g = view.g;
      const scale = 2;
      const scenery = paintTrack(tr, scale);
      const marks = document.createElement('canvas');
      marks.width = W * scale;
      marks.height = H * scale;
      const mg = marks.getContext('2d');
      mg.setTransform(scale, 0, 0, scale, 0, 0);
      mg.lineCap = 'round';
      const trail = race.cars.map(() => null);

      // ---------- input ----------
      const usedKeys = [false, false];
      const pads = [null, null];
      if (ctx.coarse) {
        const bar = ctx.el('div', 'touchbar racing-touch' + (two ? ' racing-two' : ''));
        const left = ctx.el('div', 'side');
        const right = ctx.el('div', 'side');
        bar.append(left, right);
        ctx.stage.append(bar);
        if (two) {
          pads[0] = { l: ctx.pad(left, '◀'), r: ctx.pad(left, '▶'), b: ctx.pad(left, 'Brake') };
          pads[1] = { b: ctx.pad(right, 'Brake'), l: ctx.pad(right, '◀'), r: ctx.pad(right, '▶') };
          [pads[0], pads[1]].forEach((p, i) => Object.values(p).forEach((b) => b.el.classList.add('racing-p' + i)));
        } else {
          // One driver gets both thumbs: steering on the left, brake on the right.
          pads[0] = { l: ctx.pad(left, '◀'), r: ctx.pad(left, '▶'), b: ctx.pad(right, 'Brake') };
        }
      }
      const KEYS = [
        { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'] },
        { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'] },
      ];
      if (!two) Object.keys(KEYS[0]).forEach((k) => KEYS[0][k].push(KEYS[1][k][0]));
      const inputs = [{ throttle: 0, brake: 0, steer: 0 }, { throttle: 0, brake: 0, steer: 0 }];
      const held = (list) => list.some((code) => ctx.keys.has(code));
      function readInputs() {
        for (let i = 0; i < race.humans; i++) {
          const k = KEYS[i];
          const up = held(k.up);
          const down = held(k.down);
          const left = held(k.left);
          const right = held(k.right);
          if (up || down || left || right) usedKeys[i] = true;
          const p = pads[i];
          // On a touch screen the throttle is held for you, until that player picks up a keyboard.
          const auto = !!p && !usedKeys[i];
          const brake = down || (p && p.b.down);
          inputs[i].throttle = up || (auto && !brake) ? 1 : 0;
          inputs[i].brake = brake ? 1 : 0;
          inputs[i].steer = (right || (p && p.r.down) ? 1 : 0) - (left || (p && p.l.down) ? 1 : 0);
        }
      }

      // ---------- chips and status ----------
      let lastStatus = null;
      const say = (text) => { if (text !== lastStatus) { lastStatus = text; ctx.setStatus(text); } };
      const lastScore = [null, null];
      const score = (i, text) => { if (text !== lastScore[i]) { lastScore[i] = text; ctx.setScore(i, text); } };
      let lastTurn;
      const turn = (i) => { if (i !== lastTurn) { lastTurn = i; ctx.setTurn(i); } };
      const lapText = (c, pos) => (c.finished ? ORD[pos] : 'Lap ' + Math.max(1, c.lap) + '/' + laps);

      function updateChips() {
        const order = race.order || Sim.standings(race);
        const pos = (c) => order.indexOf(c);
        const a = race.cars[0];
        // Chip 1 is the other player, or the best-placed rival when racing the computer.
        const b = two ? race.cars[1] : order.find((c) => !c.human);
        score(0, lapText(a, pos(a)));
        score(1, lapText(b, pos(b)));
        if (race.result) return;
        if (race.phase === 'lights') {
          turn(null);
          say(race.lights ? 'Wait for the lights to go out…' : 'On the grid — get ready.');
          return;
        }
        turn(pos(a) < pos(b) ? 0 : 1);
        if (race.sinceGo < 1.6) { say('Lights out — go!'); return; }
        if (two) {
          const lead = pos(a) < pos(b) ? a : b;
          say(lead.name + ' leads · ' + ORD[pos(a)] + ' and ' + ORD[pos(b)] + ' of 4');
        } else {
          say('You are ' + ORD[pos(a)] + ' of 4' + (a.best != null ? ' · best lap ' + fmt(a.best) : ''));
        }
      }

      function finish() {
        const res = race.result;
        const order = race.order;
        let text;
        if (two) {
          text = res.winner == null ? 'Dead heat — nobody could be separated.' : race.cars[res.winner].name + ' wins the race!';
        } else if (res.winner === 0) {
          text = 'You win the Grand Prix!';
        } else {
          const me = race.cars[0];
          text = order[0].human ? 'Race abandoned.' : order[0].name + ' wins — you were ' + ORD[order.indexOf(me)] + '.';
        }
        say(two || res.winner === 0 ? 'Chequered flag!' : 'Chequered flag for ' + order[0].name + '.');
        ctx.end({ winner: res.winner, text });
      }

      // ---------- drawing ----------
      function layMarks() {
        race.cars.forEach((c, i) => {
          const sp = Math.hypot(c.vx, c.vy);
          const on = c.skid || (c.grass && sp > 35);
          const ca = Math.cos(c.a);
          const sa = Math.sin(c.a);
          // Rear wheel positions.
          const pts = [-1, 1].map((s) => [c.x - ca * 6.4 - sa * s * 5.6, c.y - sa * 6.4 + ca * s * 5.6]);
          const prev = trail[i];
          if (on && prev) {
            mg.strokeStyle = c.grass ? 'rgba(70, 52, 30, .16)' : 'rgba(12, 12, 14, .3)';
            mg.lineWidth = c.grass ? 2.6 : 2.2;
            mg.beginPath();
            for (let w = 0; w < 2; w++) { mg.moveTo(prev[w][0], prev[w][1]); mg.lineTo(pts[w][0], pts[w][1]); }
            mg.stroke();
          }
          trail[i] = on ? pts : null;
        });
      }

      function hudBlock(c, pos, right) {
        const x = right ? W - 12 : 12;
        const dir = right ? -1 : 1;
        g.fillStyle = paint[c.id][0];
        g.beginPath(); g.arc(x + dir * 7, 14, 6, 0, 7); g.fill();
        g.textAlign = right ? 'right' : 'left';
        g.fillStyle = col.ink;
        g.font = '800 15px ' + FONT;
        const head = c.name + '  ·  ' + (c.finished ? 'Finished' : 'Lap ' + Math.max(1, c.lap) + '/' + laps) + '  ·  ' + ORD[pos];
        g.fillText(head, x + dir * 19, 19);
        g.fillStyle = col.muted;
        g.font = '600 12px ' + FONT;
        g.fillText('Last ' + fmt(c.last) + '   Best ' + fmt(c.best), x + dir * 19, 34);
      }

      function drawLights() {
        const show = race.phase === 'lights' || race.sinceGo < 0.9;
        if (!show) return;
        const cx = W / 2;
        const cy = BAND + (H - BAND) / 2;
        g.globalAlpha = race.phase === 'lights' ? 1 : Math.max(0, 1 - race.sinceGo / 0.9);
        g.fillStyle = 'rgba(16, 18, 22, .92)';
        roundRect(g, cx - 118, cy - 30, 236, 60, 14);
        g.fill();
        for (let i = 0; i < 5; i++) {
          const lit = race.phase === 'lights' && i < race.lights;
          g.fillStyle = lit ? '#ff3b30' : '#3a2a2a';
          g.beginPath(); g.arc(cx - 88 + i * 44, cy, 15, 0, 7); g.fill();
          if (lit) {
            g.fillStyle = 'rgba(255, 255, 255, .35)';
            g.beginPath(); g.arc(cx - 93 + i * 44, cy - 5, 5, 0, 7); g.fill();
          }
        }
        g.globalAlpha = 1;
      }

      function drawWarnings(now) {
        let row = 0;
        for (let i = 0; i < race.humans; i++) {
          const c = race.cars[i];
          if (c.finished || race.phase !== 'race') continue;
          const wrong = c.wrong > 0.8;
          if (c.missed && Math.floor(now / 250) % 2) {
            // Flash the gate that still has to be driven through.
            const gate = tr.gates[c.next];
            g.strokeStyle = paint[i][0];
            g.lineWidth = 4;
            g.setLineDash([6, 5]);
            g.beginPath();
            g.moveTo(gate.x - gate.nx * tr.half, gate.y - gate.ny * tr.half);
            g.lineTo(gate.x + gate.nx * tr.half, gate.y + gate.ny * tr.half);
            g.stroke();
            g.setLineDash([]);
          }
          if (!wrong && !c.missed) continue;
          const text = (two ? c.name + ': ' : '') + (wrong ? 'WRONG WAY' : 'CUT THE TRACK — GO BACK TO THE FLASHING LINE');
          g.font = '800 15px ' + FONT;
          g.textAlign = 'center';
          const w = g.measureText(text).width + 24;
          const y = BAND + 12 + row * 30;
          g.fillStyle = 'rgba(16, 18, 22, .85)';
          roundRect(g, W / 2 - w / 2, y, w, 25, 12);
          g.fill();
          g.fillStyle = paint[i][0];
          g.fillText(text, W / 2, y + 18);
          row++;
        }
      }

      function drawResults() {
        const order = race.order;
        const rowH = 34;
        const pw = 430;
        const ph = 62 + order.length * rowH;
        const x = (W - pw) / 2;
        const y = BAND + (H - BAND - ph) / 2;
        g.fillStyle = 'rgba(0, 0, 0, .35)';
        g.fillRect(0, BAND, W, H - BAND);
        g.fillStyle = col.card;
        roundRect(g, x, y, pw, ph, 16);
        g.fill();
        g.strokeStyle = col.line;
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = col.ink;
        g.textAlign = 'left';
        g.font = '800 19px ' + FONT;
        g.fillText('Results — ' + tr.name, x + 20, y + 30);
        g.fillStyle = col.muted;
        g.font = '700 11px ' + FONT;
        g.textAlign = 'right';
        g.fillText('RACE', x + pw - 110, y + 50);
        g.fillText('BEST LAP', x + pw - 20, y + 50);
        const lead = order[0];
        order.forEach((c, i) => {
          const ry = y + 58 + i * rowH;
          if (c.human) {
            g.fillStyle = col.line;
            g.globalAlpha = 0.55;
            roundRect(g, x + 10, ry, pw - 20, rowH - 4, 9);
            g.fill();
            g.globalAlpha = 1;
          }
          g.fillStyle = col.ink;
          g.textAlign = 'left';
          g.font = '800 16px ' + FONT;
          g.fillText(String(i + 1), x + 22, ry + 21);
          g.fillStyle = paint[c.id][0];
          g.beginPath(); g.arc(x + 54, ry + 15, 7, 0, 7); g.fill();
          g.fillStyle = paint[c.id][1];
          g.beginPath(); g.arc(x + 54, ry + 15, 3, 0, 7); g.fill();
          g.fillStyle = col.ink;
          g.font = '700 16px ' + FONT;
          g.fillText(c.name, x + 72, ry + 21);
          g.textAlign = 'right';
          g.font = '600 15px ' + FONT;
          let total;
          if (c.finished) total = c === lead ? fmt(c.finishTime) : '+' + fmt(c.finishTime - lead.finishTime);
          else total = 'on lap ' + Math.max(1, c.lap);
          g.fillText(total, x + pw - 110, ry + 21);
          g.fillStyle = col.muted;
          g.fillText(fmt(c.best), x + pw - 20, ry + 21);
        });
      }

      function draw(now) {
        g.drawImage(scenery, 0, 0, W, H);
        g.drawImage(marks, 0, 0, W, H);
        // Humans last so they are never hidden under a rival.
        for (let i = race.cars.length - 1; i >= 0; i--) drawCar(g, race.cars[i], paint[i][0], paint[i][1]);
        // A ring under each human car makes it easy to find on a small screen.
        for (let i = 0; i < race.humans; i++) {
          const c = race.cars[i];
          g.strokeStyle = paint[i][0];
          g.globalAlpha = 0.55;
          g.lineWidth = 1.6;
          g.beginPath(); g.arc(c.x, c.y, 15, 0, 7); g.stroke();
          g.globalAlpha = 1;
        }

        // HUD strip.
        const order = race.order || Sim.standings(race);
        g.fillStyle = col.card;
        g.fillRect(0, 0, W, BAND);
        g.fillStyle = col.line;
        g.fillRect(0, BAND - 1, W, 1);
        hudBlock(race.cars[0], order.indexOf(race.cars[0]), false);
        const other = two ? race.cars[1] : order.find((c) => !c.human);
        hudBlock(other, order.indexOf(other), true);
        g.textAlign = 'center';
        g.fillStyle = col.ink;
        g.font = '800 15px ' + FONT;
        g.fillText(fmt(race.time), W / 2, 17);
        order.forEach((c, i) => {
          g.fillStyle = paint[c.id][0];
          g.beginPath(); g.arc(W / 2 - 27 + i * 18, 29, 5.5, 0, 7); g.fill();
          g.fillStyle = paint[c.id][1];
          g.beginPath(); g.arc(W / 2 - 27 + i * 18, 29, 2.2, 0, 7); g.fill();
        });

        drawLights();
        if (race.result) drawResults();
        else drawWarnings(now);
      }

      // ---------- main loop ----------
      let acc = 0;
      let frozen = 0; // the results stay up over a few more seconds of cars rolling on
      ctx.onFrame((dt, now) => {
        readInputs();
        if (!race.result || frozen < 6) {
          acc += dt;
          while (acc >= STEP) {
            Sim.step(race, STEP, inputs);
            acc -= STEP;
            if (race.result && !ctx.over) finish();
          }
          if (race.result) frozen += dt;
          layMarks();
        }
        updateChips();
        draw(now);
      });

      updateChips();
      draw(0);
    },
  });
})();
