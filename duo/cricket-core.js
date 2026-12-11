// Cricket core: everything Cricket and Super Over share that has no DOM in it.
// A match is plain data (createMatch). One ball goes: makeDelivery -> playShot -> planField ->
// stepRun (until run.done) -> finishBall. The computer's choices (cpuBowl, cpuShot, cpuWantRun,
// cpuPickBowler, cpuField) are separate, so node can play whole matches with simBall().
// Units: metres and seconds. x runs across the pitch (positive = off side for the right-handed
// batter), y runs up the pitch from the batter's stumps (0) to the bowler's (PITCH), z is height.
(() => {
  'use strict';

  const TAU = Math.PI * 2, DEG = Math.PI / 180, G = 9.81;
  const PITCH = 20.12;
  const HIT_Y = 1.8;      // where the batter meets the ball
  const REL_Y = 19.0;     // where the bowler lets go
  const SLOW = 0.45;      // the delivery is shown slowed down; times on a delivery are screen seconds
  const FC = { x: 0, y: PITCH / 2 };
  const FIELD_R = 64, RING_R = 27.4;
  const ENDS = [{ x: 0, y: 0 }, { x: 0, y: PITCH }];
  const RUN_TIME = 2.6;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function rnd(m) { // mulberry32 kept in the match, so a match replays from its seed
    m.seed = (m.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(m.seed ^ (m.seed >>> 15), 1 | m.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function gauss(m) {
    let u = 0;
    while (!u) u = rnd(m);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * rnd(m));
  }
  function pick(m, weights) {
    let total = 0;
    for (const w of weights) total += w;
    let r = rnd(m) * total;
    for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i; }
    return weights.length - 1;
  }

  // ---------- the two sides (all invented) ----------
  const P = (name, bat, bowl, kind, wk) => ({ name, bat, bowl, kind, wk: !!wk });
  const TEAMS = [
    { name: 'Harbour Kites', short: 'Kites', players: [
      P('A. Fenwright', 86, 22, 'spin'), P('J. Marrowby', 79, 18, 'pace'), P('K. Sallowell', 88, 30, 'spin'),
      P('R. Tanderly', 82, 46, 'spin'), P('O. Quillon', 76, 28, 'pace'), P('N. Brackwater', 74, 5, 'pace', true),
      P('S. Thistlewood', 68, 74, 'pace'), P('T. Lindenmoor', 55, 80, 'spin'), P('B. Oxcroft', 40, 88, 'pace'),
      P('Z. Harrowmere', 30, 83, 'spin'), P('E. Stormholt', 22, 85, 'pace'),
    ] },
    { name: 'Marsh Lanterns', short: 'Lanterns', players: [
      P('M. Ashgrove', 83, 20, 'pace'), P('C. Wetherby', 85, 35, 'spin'), P('I. Pellwick', 87, 15, 'spin'),
      P('H. Farrowdale', 78, 50, 'pace'), P('L. Underhay', 80, 26, 'spin'), P('D. Kestrelby', 77, 5, 'pace', true),
      P('N. Vantling', 66, 76, 'spin'), P('F. Greywater', 52, 82, 'pace'), P('J. Sedgemoor', 42, 86, 'pace'),
      P('A. Copperthwaite', 28, 87, 'spin'), P('B. Tindlemere', 20, 84, 'pace'),
    ] },
  ];

  // ---------- deliveries ----------
  // len = how far up the pitch from the batter's stumps the ball may be aimed to land.
  const DELIVERIES = {
    pace: [
      { id: 'good', name: 'Good length', len: [5.2, 8.6], speed: 1 },
      { id: 'yorker', name: 'Yorker', len: [0.9, 3.2], speed: 1.02 },
      { id: 'bouncer', name: 'Bouncer', len: [9.2, 11.8], speed: 1.03 },
      { id: 'slower', name: 'Slower ball', len: [3.6, 8.6], speed: 0.78 },
    ],
    spin: [
      { id: 'off', name: 'Off-break', len: [2.6, 7.6], speed: 1, turn: -1 },
      { id: 'leg', name: 'Leg-break', len: [2.6, 7.6], speed: 1, turn: 1 },
      { id: 'arm', name: 'Arm ball', len: [2.6, 7.6], speed: 1.12, turn: 0 },
    ],
  };
  const SWINGS = [['in', 'In-swing'], ['none', 'Straight'], ['out', 'Out-swing']];
  const LINE = [-0.9, 1.1];             // how far across the marker may go
  const METER = { sweet: 0.78, noBall: 0.95 };
  const spec = (kind, id) => DELIVERIES[kind].find((d) => d.id === id) || DELIVERIES[kind][0];
  const sweetBand = (skill) => 0.05 + 0.05 * skill;

  // ---------- field settings ----------
  // [name, x, y, close-catcher?]. Nine fielders; the keeper and the bowler are added by fielders().
  const POS = {
    slip1: ['First slip', 2.1, -10.6, 1], slip2: ['Second slip', 3.6, -9.8, 1], gully: ['Gully', 8.5, -4, 1],
    point: ['Point', 26, 6], cover: ['Cover', 21, 22], midoff: ['Mid-off', 10, 32], midon: ['Mid-on', -10, 32],
    midwicket: ['Midwicket', -22, 20], squareleg: ['Square leg', -26, 6], shortfine: ['Short fine leg', -14, -10],
    shortthird: ['Short third', 14, -10],
    third: ['Third man', 28, -42], fineleg: ['Fine leg', -26, -42], deepsquare: ['Deep square leg', -60, 6],
    deepmid: ['Deep midwicket', -52, 38], longon: ['Long-on', -22, 66], longoff: ['Long-off', 22, 66],
    deepcover: ['Deep cover', 56, 30], deeppoint: ['Deep point', 60, 4],
  };
  const SPIN_CLOSE = { slip1: [1.5, -3.2], slip2: [2.9, -2.8], gully: [5, -0.5] };
  const FIELDS = {
    attacking: { name: 'Attacking', set: ['slip1', 'slip2', 'gully', 'point', 'cover', 'midoff', 'midon', 'midwicket', 'fineleg'] },
    balanced: { name: 'Balanced', set: ['slip1', 'point', 'cover', 'midoff', 'midwicket', 'third', 'deepsquare', 'longon', 'deepcover'],
      pp: ['slip1', 'gully', 'point', 'cover', 'midoff', 'midon', 'midwicket', 'third', 'deepsquare'] },
    defensive: { name: 'Defensive', set: ['cover', 'midwicket', 'shortfine', 'shortthird', 'deepcover', 'longoff', 'longon', 'deepmid', 'deepsquare'],
      pp: ['point', 'cover', 'midoff', 'midon', 'midwicket', 'shortfine', 'shortthird', 'deepmid', 'deepcover'] },
  };
  const outsideRing = (f) => Math.hypot(f.x - FC.x, f.y - FC.y) > RING_R;

  // ---------- match ----------
  function createMatch(cfg) {
    const overs = Math.max(1, cfg.overs | 0);
    const m = {
      seed: (cfg.seed | 0) || 1,
      overs, wickets: clamp(cfg.wickets | 0 || 10, 1, 10),
      levels: cfg.levels || ['normal', 'normal'],
      superOver: !!cfg.superOver,
      quota: Math.max(1, Math.ceil(overs / 5)),
      ppOvers: overs >= 5 ? Math.ceil(overs * 0.3) : 0,
      first: cfg.first ? 1 : 0,
      innings: [], inn: null, done: false, result: null,
    };
    startInnings(m, m.first);
    return m;
  }

  function startInnings(m, bat) {
    const inn = {
      bat, bowl: 1 - bat, runs: 0, wkts: 0, balls: 0, wides: 0, noBalls: 0,
      target: m.innings.length ? m.innings[0].runs + 1 : null,
      batters: TEAMS[bat].players.map((p, i) => ({ i, runs: 0, balls: 0, fours: 0, sixes: 0, out: null, came: false })),
      bowlers: TEAMS[1 - bat].players.map((p, i) => ({ i, balls: 0, overs: 0, runs: 0, wkts: 0, maidens: 0, overRuns: 0 })),
      striker: 0, non: 1, next: 2, bowler: -1, lastBowler: -1, field: 'balanced', freeHit: false,
      over: [], fow: [], part: { runs: 0, balls: 0 }, parts: [], needBowler: true, done: false,
    };
    inn.batters[0].came = inn.batters[1].came = true;
    m.innings.push(inn);
    m.inn = inn;
    return inn;
  }

  const oversText = (balls) => Math.floor(balls / 6) + '.' + (balls % 6);
  const inPowerplay = (m) => m.inn.balls < m.ppOvers * 6;
  const ballsLeft = (m) => m.overs * 6 - m.inn.balls;

  function eligibleBowlers(m) {
    const inn = m.inn, team = TEAMS[inn.bowl].players;
    const ok = (relax) => inn.bowlers.filter((b) => !team[b.i].wk && b.i !== inn.lastBowler && (relax || b.overs < m.quota)).map((b) => b.i);
    let list = ok(false);
    if (!list.length) list = ok(true);
    return list.sort((a, b) => team[b].bowl - team[a].bowl);
  }
  function setBowler(m, i) {
    const inn = m.inn;
    if (!eligibleBowlers(m).includes(i)) i = eligibleBowlers(m)[0];
    inn.bowler = i;
    inn.bowlers[i].overs += 1;
    inn.bowlers[i].overRuns = 0;
    inn.needBowler = false;
    inn.over = [];
  }
  function setField(m, id) { if (FIELDS[id]) m.inn.field = id; }

  // Where the eleven stand for the next ball: keeper, bowler, then nine in the field.
  function fielders(m) {
    const inn = m.inn, team = TEAMS[inn.bowl].players;
    const kind = team[inn.bowler < 0 ? 0 : inn.bowler].kind;
    const f = FIELDS[inn.field] || FIELDS.balanced;
    const set = inPowerplay(m) && f.pp ? f.pp : f.set;
    const list = [
      { role: 'wk', name: 'Keeper', pi: team.findIndex((p) => p.wk), x: 0, y: kind === 'spin' ? -1.7 : -10.5, speed: 5.6, react: 0.16, reach: 1.5, grab: 1.7 },
      { role: 'bowler', name: 'Bowler', pi: inn.bowler, x: -1.2, y: 15.5, speed: 4.6, react: 0.7, reach: 1, grab: 0.9 },
    ];
    let pi = 0;
    set.forEach((id) => {
      while (team[pi].wk || pi === inn.bowler) pi++;
      const p = POS[id], close = kind === 'spin' && SPIN_CLOSE[id];
      list.push({ role: 'f', id, name: p[0], pi: pi++, x: close ? close[0] : p[1], y: close ? close[1] : p[2], speed: 7.3, react: p[3] ? 0.22 : 0.32, reach: 1.1, grab: 1.35 });
    });
    return list;
  }

  // ---------- one delivery ----------
  // choice: { type, swing, x, y, meter }. Returns the ball's whole path to the batter.
  function makeDelivery(m, choice) {
    const inn = m.inn, bw = TEAMS[inn.bowl].players[inn.bowler];
    const kind = bw.kind, sp = spec(kind, choice.type), skill = bw.bowl / 100;
    const meter = clamp(Number(choice.meter) || 0, 0, 1);
    // Outside the sweet band the ball strays; right at the top of the meter the bowler oversteps.
    const err = Math.max(0, Math.abs(meter - METER.sweet) - sweetBand(skill)) / 0.6;
    const noBall = meter > METER.noBall;
    const sigX = (0.07 + 0.2 * (1 - skill)) * (1 + 4 * err), sigY = (0.35 + 0.8 * (1 - skill)) * (1 + 4 * err);
    const px = clamp(Number(choice.x) || 0, LINE[0], LINE[1]) + gauss(m) * sigX;
    const py = clamp(clamp(Number(choice.y) || 0, sp.len[0], sp.len[1]) + gauss(m) * sigY, 0.3, 14);
    const kph = (kind === 'pace' ? 124 + 0.24 * bw.bowl : 76 + 0.12 * bw.bowl) * sp.speed * (0.85 + 0.15 * Math.min(1, meter / METER.sweet));
    const v = kph / 3.6;
    const x0 = -0.75, z0 = kind === 'pace' ? 2.15 : 1.95;
    const t1 = (REL_Y - py) / v;
    // Movement in the air: swing for pace, a little drift for the arm ball.
    let s = 0, dev = 0;
    if (kind === 'pace') {
      s = choice.swing === 'in' ? -1 : choice.swing === 'out' ? 1 : 0;
      dev = (0.18 + 0.3 * skill) * (sp.id === 'good' ? 1 : sp.id === 'yorker' ? 0.8 : 0.45) * (err > 0.15 ? 0.6 : 1);
    } else if (sp.id === 'arm') { s = -1; dev = 0.12 + 0.2 * skill; }
    const ax = (2 * s * dev) / (t1 * t1), vx0 = (px - x0 - s * dev) / t1;
    const vz0 = (0.5 * G * t1 * t1 - z0) / t1;
    const keep = kind === 'pace' ? 0.9 : 0.82;
    // Off the pitch: spin turns, pace seams a touch either way.
    const turn = kind === 'spin' ? (sp.turn || 0) * (0.03 + 0.055 * skill) * (0.8 + 0.4 * rnd(m)) : gauss(m) * 0.012;
    const vx1 = (vx0 + ax * t1) * 0.45 + turn * v;
    const vz1 = -(vz0 - G * t1) * (kind === 'pace' ? 0.55 : 0.58);
    const d = {
      kind, type: sp.id, name: sp.name, swing: s, noBall, meter, kph: Math.round(kph), freeHit: inn.freeHit,
      px, py, v, x0, z0, t1, ax, vx0, vz0, keep, vx1, vz1, skill,
    };
    const real = (y) => (y >= py ? (REL_Y - y) / v : t1 + (py - y) / (v * keep));
    d.tBounce = t1 / SLOW;
    d.tHit = real(HIT_Y) / SLOW;
    d.tStumps = real(0) / SLOW;
    d.tEnd = real(kind === 'spin' ? -1.7 : -6) / SLOW;
    const h = ballAt(d, d.tHit), st = ballAt(d, d.tStumps);
    d.hx = h.x; d.hz = h.z; d.sx = st.x; d.sz = st.z;
    d.move = Math.abs(s * dev) * 0.7 + Math.abs(turn * v) * Math.max(0, d.tHit * SLOW - t1);
    d.hitsStumps = Math.abs(d.sx) < 0.16 && d.sz < 0.76;
    d.wide = !noBall && (d.hx > 0.95 || d.hx < -0.55 || d.hz > 2.05);
    return d;
  }

  // Ball position at screen time t after release.
  function ballAt(d, t) {
    const r = Math.max(0, t) * SLOW;
    if (r <= d.t1) {
      return { x: d.x0 + d.vx0 * r + 0.5 * d.ax * r * r, y: REL_Y - d.v * r, z: Math.max(0.036, d.z0 + d.vz0 * r - 0.5 * G * r * r) };
    }
    const q = r - d.t1;
    let z = d.vz1 * q - 0.5 * G * q * q;
    if (z < 0) { // a second, lower hop
      const q1 = (2 * d.vz1) / G, q2 = q - q1, vz2 = d.vz1 * 0.45;
      z = Math.max(0, vz2 * q2 - 0.5 * G * q2 * q2);
    }
    return { x: d.px + d.vx1 * q, y: d.py - d.v * d.keep * q, z: z + 0.036 };
  }

  const STYLES = { defend: { name: 'Defend', win: 1.55 }, ground: { name: 'Stroke', win: 1 }, loft: { name: 'Loft', win: 0.82 } };

  // How well a stroke in this direction suits the ball (0.3..1).
  function shotFit(d, angle, style) {
    const sx = Math.sin(angle), f = Math.cos(angle);
    const line = clamp((d.hx - 0.05) / 0.45, -1, 1); // + = outside off
    let fit = 1 - 0.35 * Math.max(0, -sx * line);
    if (d.hz > 1) fit -= 0.4 * Math.max(0, f - 0.2) * Math.min(1, (d.hz - 1) / 0.5); // driving a short ball
    if (d.hz < 0.25) fit -= 0.25 * Math.max(0, -f) + (style === 'loft' ? 0.15 : 0); // a yorker is hard to get under
    if (d.hz > 1.5) fit -= 0.15;
    return clamp(fit, 0.3, 1);
  }

  // Timing windows in screen seconds for this batter, ball and stroke.
  function windows(m, d, shot) {
    const bat = TEAMS[m.inn.bat].players[m.inn.striker], skill = bat.bat / 100;
    const fit = shotFit(d, shot.angle, shot.style);
    const paceK = 1 - 0.22 * clamp((d.v - 30) / 12, -1, 1);
    const mvK = 1 - 0.3 * clamp(d.move / 0.5, 0, 1);
    const k = (0.7 + 0.6 * skill) * fit * paceK * mvK * (STYLES[shot.style] || STYLES.ground).win * (shot.assist || 1);
    return { mid: 0.05 * k, ok: 0.105 * k + 0.01, edge: 0.16 * k + 0.02, fit, late: d.tStumps - d.tHit };
  }

  const SHOT_NAMES = [
    [22.5, 'straight drive', 'straight drive'], [67.5, 'cover drive', 'cover drive'], [112.5, 'square drive', 'cut'],
    [157.5, 'late cut', 'late cut'], [180.1, 'glide', 'ramp'],
  ];
  const LEG_NAMES = [
    [22.5, 'straight drive', 'straight drive'], [67.5, 'on drive', 'pull'], [112.5, 'flick', 'pull'],
    [157.5, 'glance', 'hook'], [180.1, 'glide', 'ramp'],
  ];
  function shotName(angle, style, hz) {
    if (style === 'defend') return Math.abs(angle) > 100 * DEG ? 'soft hands' : 'defence';
    const a = Math.abs(angle) / DEG, row = (angle >= 0 ? SHOT_NAMES : LEG_NAMES).find((r) => a < r[0]);
    const name = row[hz > 0.95 ? 2 : 1];
    return style === 'loft' && name !== 'ramp' && name !== 'hook' ? 'lofted ' + name : name;
  }

  // shot: null (leave) or { angle, style, t } with t = screen seconds after release.
  // angle 0 = straight back past the bowler, positive = off side, +-180 = behind the keeper.
  function playShot(m, d, shot) {
    const inn = m.inn, safe = d.noBall || d.freeHit;
    const bat = TEAMS[inn.bat].players[inn.striker], skill = bat.bat / 100;
    const c = { kind: 'leave', label: '', out: null, voided: null, wide: false, inPlay: false, hit: null, dt: 0, shot };
    const dead = (type) => { if (safe) c.voided = type; else c.out = type; };
    const through = () => {
      if (d.hitsStumps) {
        // Pad or stumps? A ball that pitched outside leg cannot be leg before.
        if (shot && rnd(m) < 0.45) { if (d.px >= -0.18) dead('lbw'); else c.label = 'Hit the pad, pitched outside leg'; } else dead('bowled');
      } else if (d.wide) c.wide = true;
      else if (shot && d.kind === 'spin' && !safe && shot.style !== 'defend' && rnd(m) < (shot.style === 'loft' ? 0.32 : 0.14)) c.out = 'stumped';
      return c;
    };
    if (!shot) return through();

    const w = windows(m, d, shot), dt = shot.t - d.tHit, ad = Math.abs(dt);
    c.dt = dt;
    const reach = d.hx <= 1.05 && d.hx >= -0.75 && d.hz <= 2.15;
    if (!reach || ad > w.edge || dt > w.late) {
      c.kind = 'miss';
      c.label = !reach ? 'Could not reach it' : dt < 0 ? 'Missed, too early' : 'Missed, too late';
      return through();
    }
    c.inPlay = true;
    const style = shot.style, power = 0.8 + 0.3 * skill;
    const ballK = 0.85 + 0.15 * clamp(d.v / 38, 0.5, 1.05);
    if (ad > w.ok && rnd(m) < 0.5) {
      // An edge. Outside edges fly behind on the off side; inside edges can find the stumps.
      c.kind = 'edge';
      const soft = style === 'defend';
      if (rnd(m) < 0.3) {
        if (Math.abs(d.sx) < 0.45 && d.sz < 0.9 && rnd(m) < 0.3) { c.inPlay = false; c.label = 'Inside edge'; dead('bowled'); return c; }
        c.label = 'Inside edge';
        c.hit = { angle: -(140 + 35 * rnd(m)) * DEG, speed: d.v * (soft ? 0.25 : 0.5) * (0.6 + 0.6 * rnd(m)), elev: 0 };
      } else {
        c.label = dt < 0 ? 'Edged, early' : 'Edged, late';
        const air = rnd(m) < (soft ? 0.25 : 0.5);
        c.hit = { angle: (150 + 28 * rnd(m)) * DEG, speed: d.v * (soft ? 0.3 : 0.56) * (0.7 + 0.5 * rnd(m)), elev: air ? (7 + 14 * rnd(m)) * DEG : 0 };
      }
      return c;
    }
    const middled = ad <= w.mid;
    let q = middled ? 1 - 0.15 * (ad / w.mid) : ad > w.ok ? 0.3 : 0.75 - 0.4 * ((ad - w.mid) / (w.ok - w.mid));
    q = clamp(q + gauss(m) * 0.05, 0.2, 1);
    c.kind = 'hit';
    c.quality = q;
    c.label = middled ? 'Middled' : dt < 0 ? 'Mistimed, early' : 'Mistimed, late';
    // Early pulls the ball round to leg, late pushes it squarer on the off side.
    let angle = shot.angle + dt * 4 + gauss(m) * 0.07 * (1.3 - skill);
    const behind = Math.abs(shot.angle) > 100 * DEG ? 0.78 : 1;
    const dug = d.hz < 0.2 && !middled ? 0.7 : 1;
    let speed, elev = 0;
    if (style === 'defend') speed = 2.5 + 4.5 * q;
    else if (style === 'loft') {
      speed = (16.5 + 18.5 * q) * power * ballK * behind * dug;
      // The worse the timing, the higher and shorter it goes.
      elev = (middled ? 27 + gauss(m) * 4 : 30 + 62 * (0.75 - q) + gauss(m) * 4) * DEG;
      if (d.hz < 0.2) elev *= 0.7;
    } else {
      speed = (10 + 20.5 * q) * power * ballK * behind * dug;
      if (!middled && rnd(m) < 0.08) { elev = (14 + 26 * rnd(m)) * DEG; speed *= 0.62; } // popped up
    }
    c.hit = { angle, speed, elev: clamp(elev, 0, 70 * DEG) };
    return c;
  }

  // ---------- the ball in the field ----------
  function flightPath(hit) {
    const dt = 0.02, s = [];
    const c = Math.cos(hit.elev);
    let x = 0, y = HIT_Y, z = hit.elev > 0 ? 0.8 : 0, t = 0;
    let vx = hit.speed * c * Math.sin(hit.angle), vy = hit.speed * c * Math.cos(hit.angle), vz = hit.speed * Math.sin(hit.elev);
    let air = hit.elev > 0, bounced = !air, end = null;
    while (t < 14) {
      s.push({ t, x, y, z, air: air && !bounced });
      if (air) {
        const sp = Math.hypot(vx, vy, vz), k = 1 - 0.0052 * sp * dt;
        vx *= k; vy *= k; vz = vz * k - G * dt;
        x += vx * dt; y += vy * dt; z += vz * dt;
        if (z <= 0) {
          z = 0; bounced = true;
          if (-vz * 0.45 < 1.5) { air = false; vz = 0; vx *= 0.8; vy *= 0.8; } else { vz = -vz * 0.45; vx *= 0.74; vy *= 0.74; }
        }
      } else {
        const sp = Math.hypot(vx, vy);
        if (sp < 0.25) vx = vy = 0;
        else { const k = Math.max(0, sp - (3.2 + 0.16 * sp) * dt) / sp; vx *= k; vy *= k; }
        x += vx * dt; y += vy * dt;
      }
      t += dt;
      if (Math.hypot(x - FC.x, y - FC.y) >= FIELD_R) { end = { runs: bounced ? 4 : 6, t, x, y }; s.push({ t, x, y, z, air: false }); break; }
    }
    return { samples: s, end };
  }

  function planField(m, d, c) {
    const field = fielders(m), fl = flightPath(c.hit), S = fl.samples;
    const plan = { samples: S, field, boundary: null, touch: null, caught: null, gather: null, safe: d.noBall || d.freeHit };
    let best = null;
    field.forEach((f, fi) => {
      for (let i = 0; i < S.length; i++) {
        const p = S[i];
        if (best && i > best.i) break;
        if (p.z > 2.6 || (p.air && p.z < 0.12)) continue;
        const room = f.speed * (p.air ? 0.72 : 1) * Math.max(0, p.t - f.react) + (p.air ? f.grab : f.reach) - Math.hypot(p.x - f.x, p.y - f.y);
        if (room >= 0) { if (!best || i < best.i || room > best.room) best = { i, fi, room }; break; }
      }
    });
    if (!best || (fl.end && S[best.i].t >= fl.end.t)) {
      if (fl.end) { plan.boundary = fl.end; return plan; }
      // Nobody got there in time: the nearest fielder walks over to the stopped ball.
      const last = S[S.length - 1];
      let fi = 0, far = Infinity;
      field.forEach((f, k) => { const dd = Math.hypot(last.x - f.x, last.y - f.y); if (dd < far) { far = dd; fi = k; } });
      plan.touch = { t: last.t, x: last.x, y: last.y, fi, air: false };
      plan.gather = { t: last.t, x: last.x, y: last.y, fi };
      return plan;
    }
    const p = S[best.i], f = field[best.fi];
    plan.touch = { t: p.t, x: p.x, y: p.y, z: p.z, fi: best.fi, air: p.air };
    if (p.air) {
      // A catch: easier with time to get under it, harder at full stretch or off a rocket.
      const prob = clamp(0.62 + 0.12 * best.room + 0.2 * Math.min(1, p.t / 1.5) - 0.022 * Math.hypot(p.x - f.x, p.y - f.y), 0.25, 0.95);
      const held = rnd(m) < prob;
      plan.caught = { held, t: p.t, fi: best.fi, name: f.name, pi: f.pi };
      if (!held) plan.gather = { t: p.t + 1.1, x: p.x, y: p.y, fi: best.fi };
    } else {
      plan.gather = { t: p.t + (rnd(m) < 0.04 ? 1 : 0), x: p.x, y: p.y, fi: best.fi };
      plan.misfield = plan.gather.t > p.t;
    }
    return plan;
  }

  const throwTime = (g, end) => 0.8 + Math.hypot(g.x - ENDS[end].x, g.y - ENDS[end].y) / 31 + 0.2;

  function newRun(m, plan) {
    return { t: 0, plan, completed: 0, running: false, prog: 0, thrown: null, done: false, result: null, noise: gauss(m), hitRoll: rnd(m) };
  }

  // Advances the running between the wickets. want = the batters set off for another run.
  function stepRun(m, run, dt, want) {
    if (run.done) return run;
    const plan = run.plan;
    run.t += dt;
    const finish = (res) => { run.done = true; run.running = false; run.result = Object.assign({ runs: run.completed, boundary: 0, caught: null, runOut: null }, res); return run; };
    if (plan.boundary && run.t >= plan.boundary.t) return finish({ runs: plan.boundary.runs, boundary: plan.boundary.runs });
    if (plan.caught && plan.caught.held && run.t >= plan.caught.t) {
      return plan.safe ? finish({ notOut: 'caught' }) : finish({ runs: 0, caught: plan.caught });
    }
    if (!run.running && want && !run.arrived && run.completed < 6) { run.running = true; run.prog = 0; }
    if (run.running) {
      run.prog += dt / RUN_TIME;
      if (run.prog >= 1) { run.completed += 1; run.running = false; run.prog = 0; }
    }
    const g = plan.gather;
    if (g && !run.thrown && run.t >= g.t + 0.8) {
      // Throw to the end the ball reaches soonest; with nobody running it just comes back to the keeper.
      const end = run.running ? (throwTime(g, 0) <= throwTime(g, 1) ? 0 : 1) : 0;
      run.thrown = { end, t0: run.t, at: g.t + throwTime(g, end), from: { x: g.x, y: g.y } };
    }
    if (run.thrown && run.t >= run.thrown.at) {
      run.arrived = true;
      if (run.running) {
        const end = run.thrown.end;
        // On run k the striker heads for the far end when k is odd.
        const strikerDest = run.completed % 2 === 0 ? 1 : 0;
        const victim = strikerDest === end ? 'striker' : 'non';
        if (run.hitRoll < (end === 0 ? 0.8 : 0.6)) {
          const crossed = run.prog >= 0.5;
          // Where the surviving batter finishes: on to the end they were running to once they have crossed.
          const survivorDest = 1 - end, survivorEnd = crossed ? survivorDest : 1 - survivorDest;
          return finish({ runOut: { victim, end, survivorEnd } });
        }
        run.completed += 1; // the throw missed and they scramble home
        return finish({ missed: true });
      }
      return finish({});
    }
    return run;
  }

  // ---------- scoring ----------
  const OUT_TEXT = { bowled: 'Bowled', lbw: 'LBW', caught: 'Caught', stumped: 'Stumped', runout: 'Run out' };

  // r: { wide, noBall, runs, boundary, out: { type, who, fielder, survivorEnd } }
  function applyBall(m, r) {
    const inn = m.inn, team = TEAMS[inn.bat].players, bteam = TEAMS[inn.bowl].players;
    const bat = inn.batters[inn.striker], bw = inn.bowlers[inn.bowler];
    const events = [];
    const legal = !r.wide && !r.noBall;
    const extra = legal ? 0 : 1;
    const total = r.runs + extra;
    inn.runs += total;
    bw.runs += total;
    bw.overRuns += total;
    inn.part.runs += total;
    if (r.wide) inn.wides += 1;
    if (r.noBall) inn.noBalls += 1;
    if (!r.wide) {
      bat.balls += 1;
      bat.runs += r.runs;
      inn.part.balls += 1;
      if (r.boundary === 4) bat.fours += 1;
      if (r.boundary === 6) bat.sixes += 1;
    }
    if (legal) { inn.balls += 1; bw.balls += 1; }
    inn.freeHit = r.noBall || (r.wide && inn.freeHit);
    let mark = r.out ? 'W' : r.wide ? 'Wd' : r.noBall ? 'Nb' + (r.runs || '') : r.runs ? String(r.runs) : '·';
    if (r.out && r.runs) mark = r.runs + 'W';
    inn.over.push(mark);

    let sEnd = r.runs % 2, strikerI = inn.striker, nonI = inn.non; // sEnd: which end the striker finished at
    if (r.out) {
      const who = r.out.who === 'non' ? inn.non : inn.striker;
      const rec = inn.batters[who];
      const bn = bteam[inn.bowler].name;
      rec.out = r.out.type === 'bowled' ? 'b ' + bn : r.out.type === 'lbw' ? 'lbw b ' + bn
        : r.out.type === 'stumped' ? 'st ' + bteam[bteam.findIndex((p) => p.wk)].name + ' b ' + bn
        : r.out.type === 'caught' ? (r.out.fielder === inn.bowler ? 'c & b ' + bn : 'c ' + bteam[r.out.fielder].name + ' b ' + bn)
        : 'run out';
      inn.wkts += 1;
      if (r.out.type !== 'runout') bw.wkts += 1;
      inn.fow.push({ runs: inn.runs, wkt: inn.wkts, name: team[who].name, balls: inn.balls });
      inn.parts.push(Object.assign({ a: inn.striker, b: inn.non }, inn.part));
      inn.part = { runs: 0, balls: 0 };
      events.push('wicket');
      const more = inn.wkts < m.wickets && inn.next < team.length;
      let fresh = -1;
      if (more) { fresh = inn.next++; inn.batters[fresh].came = true; }
      if (r.out.type === 'runout') {
        const survivor = who === inn.striker ? inn.non : inn.striker;
        // The survivor's end decides who faces; the new batter takes the other one.
        if (r.out.survivorEnd === 0) { strikerI = survivor; nonI = fresh; } else { strikerI = fresh; nonI = survivor; }
        sEnd = 0;
      } else { strikerI = fresh; sEnd = 0; }
    }
    if (sEnd === 1) { const t = strikerI; strikerI = nonI; nonI = t; }
    inn.striker = strikerI;
    inn.non = nonI;

    const chased = inn.target != null && inn.runs >= inn.target;
    if (legal && inn.balls % 6 === 0) {
      if (bw.overRuns === 0) bw.maidens += 1;
      inn.lastBowler = inn.bowler;
      inn.needBowler = true;
      const t = inn.striker; inn.striker = inn.non; inn.non = t;
      events.push('over');
    }
    if (chased || inn.wkts >= m.wickets || inn.balls >= m.overs * 6 || inn.striker < 0 || inn.non < 0) {
      inn.done = true;
      inn.needBowler = false;
      if (inn.part.balls || inn.part.runs) inn.parts.push(Object.assign({ a: inn.striker, b: inn.non, unbroken: true }, inn.part));
      events.push('innings');
      if (m.innings.length === 2) {
        m.done = true;
        const a = m.innings[0], b = m.innings[1];
        if (b.runs > a.runs) m.result = { winner: b.bat, by: 'wickets', margin: m.wickets - b.wkts, ballsLeft: m.overs * 6 - b.balls };
        else if (a.runs > b.runs) m.result = { winner: a.bat, by: 'runs', margin: a.runs - b.runs };
        else m.result = { winner: null, by: 'tie' };
        events.push('match');
      }
    }
    return events;
  }

  function nextInnings(m) {
    if (m.innings.length === 1 && m.inn.done) return startInnings(m, 1 - m.first);
    return null;
  }

  function resultText(m, names) {
    const r = m.result;
    if (!r) return '';
    if (r.winner == null) return 'Scores level';
    const n = names ? names[r.winner] : TEAMS[r.winner].short;
    const win = n + (n === 'You' || /s$/.test(n) ? ' win' : ' wins');
    return win + ' by ' + r.margin + ' ' + (r.by === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : r.margin === 1 ? 'wicket' : 'wickets');
  }

  // Turns what happened into the scorebook entry and the words for the screen.
  function finishBall(m, d, c, run) {
    const inn = m.inn;
    const r = { wide: false, noBall: d.noBall, runs: 0, boundary: 0, out: null };
    let big = '', sub = c.label || '';
    const stroke = c.shot && c.inPlay ? shotName(c.shot.angle, c.shot.style, d.hz) : '';
    if (!c.inPlay) {
      if (c.out) r.out = { type: c.out, who: 'striker' };
      else if (c.wide) r.wide = true;
      if (c.voided) sub = OUT_TEXT[c.voided] + (d.noBall ? ', but it is a no-ball' : ', but it is a free hit');
    } else {
      const res = run.result;
      r.runs = res.runs;
      r.boundary = res.boundary;
      if (res.caught) r.out = { type: 'caught', who: 'striker', fielder: res.caught.pi, name: res.caught.name };
      else if (res.runOut) r.out = { type: 'runout', who: res.runOut.victim, survivorEnd: res.runOut.survivorEnd };
      sub = stroke + (c.label ? ' · ' + c.label.toLowerCase() : '');
      if (res.notOut) sub = 'Caught, but it is a ' + (d.noBall ? 'no-ball' : 'free hit');
      else if (run.plan.caught && !run.plan.caught.held) sub = 'Dropped by ' + run.plan.caught.name.toLowerCase();
      else if (res.missed) sub = 'The throw misses the stumps';
    }
    if (r.out) {
      big = r.out.type === 'runout' ? 'RUN OUT!' : r.out.type === 'caught' ? 'CAUGHT!' : r.out.type === 'lbw' ? 'LBW!' : r.out.type === 'stumped' ? 'STUMPED!' : 'BOWLED!';
      if (r.out.type === 'caught') sub = 'by ' + (r.out.name === 'Bowler' ? 'the bowler' : r.out.name === 'Keeper' ? 'the keeper' : r.out.name.toLowerCase()) + (c.kind === 'edge' ? ' off the edge' : '');
      if (r.out.type === 'runout' && r.runs) sub = 'going for run ' + (r.runs + 1);
    } else if (r.wide) { big = 'WIDE'; sub = '1 extra'; }
    else if (r.boundary === 6) big = 'SIX!';
    else if (r.boundary === 4) big = 'FOUR!';
    else if (r.runs) big = r.runs + (r.runs === 1 ? ' RUN' : ' RUNS');
    else big = d.noBall ? 'NO-BALL' : 'DOT BALL';
    if (d.noBall && !r.out) { if (big !== 'NO-BALL') big = 'NO-BALL + ' + big.replace('!', ''); sub = (sub ? sub + ' · ' : '') + 'free hit next'; }
    const striker = TEAMS[inn.bat].players[inn.striker].name, bowler = TEAMS[inn.bowl].players[inn.bowler].name;
    const events = applyBall(m, r);
    return { r, big, sub, events, striker, bowler, text: bowler + ' to ' + striker + ': ' + big.toLowerCase().replace('!', '') + (sub ? ' (' + sub + ')' : '') };
  }

  // ---------- the computer ----------
  const CPU = {
    easy: { timing: 0.085, meter: 0.082, line: 0.29, margin: 0.45, noise: 0.34, loft: 0.75, read: 0.3 },
    normal: { timing: 0.064, meter: 0.07, line: 0.22, margin: 0.3, noise: 0.24, loft: 1, read: 0.6 },
    hard: { timing: 0.05, meter: 0.05, line: 0.15, margin: 0.22, noise: 0.16, loft: 1.1, read: 0.85 },
  };
  const cpuOf = (m, team) => CPU[m.levels[team]] || CPU.normal;

  function aggression(m) {
    const inn = m.inn, left = Math.max(1, ballsLeft(m)), prog = inn.balls / (m.overs * 6);
    if (inn.freeHit) return 1;
    let a;
    if (inn.target != null) a = 0.3 + (((inn.target - inn.runs) / left) * 6 - 6) / 9;
    else a = 0.4 + 0.4 * prog * prog + (m.overs <= 2 ? 0.18 : m.overs <= 5 ? 0.04 : 0);
    const cushion = (m.wickets - inn.wkts) / Math.max(1, left / 9);
    a += 0.15 * clamp(cushion - 1, -1.5, 1);
    if (inPowerplay(m)) a += 0.08;
    return clamp(a, 0.05, 1);
  }

  function cpuPickBowler(m) {
    const list = eligibleBowlers(m), team = TEAMS[m.inn.bowl].players;
    const main = list.filter((i) => team[i].bowl >= 60);
    const from = main.length ? main : list.slice(0, 1);
    return from[pick(m, from.map((i) => (team[i].bowl - 55) ** 2))];
  }

  function cpuField(m) {
    const inn = m.inn, a = aggression(m), prog = inn.balls / (m.overs * 6);
    if (inn.target != null && (inn.target - inn.runs) <= 8) return 'attacking';
    if (inPowerplay(m) && inn.wkts >= 1 + Math.floor(prog * 3)) return 'attacking';
    if (a > 0.62 || prog > 0.75) return 'defensive';
    if (prog < 0.2 && inn.runs < inn.balls * 1.2) return 'attacking';
    return 'balanced';
  }

  function cpuBowl(m) {
    const inn = m.inn, L = cpuOf(m, inn.bowl), bw = TEAMS[inn.bowl].players[inn.bowler];
    const death = inn.balls >= m.overs * 6 * 0.75 || m.overs <= 2;
    let sp, swing = 'none', x;
    if (bw.kind === 'pace') {
      sp = DELIVERIES.pace[pick(m, death ? [28, 34, 12, 26] : [50, 14, 13, 23])];
      swing = ['in', 'none', 'out'][pick(m, sp.id === 'bouncer' ? [1, 4, 1] : [3, 2, 3])];
      x = (sp.id === 'yorker' ? -0.05 : sp.id === 'bouncer' ? -0.15 : -0.04) - (swing === 'out' ? 0.16 : swing === 'in' ? -0.14 : 0);
    } else {
      sp = DELIVERIES.spin[pick(m, [4, 4, 2])];
      x = sp.id === 'off' ? 0.3 : sp.id === 'leg' ? -0.28 : 0.02;
    }
    x += gauss(m) * L.line;
    const span = sp.len[1] - sp.len[0];
    const y = sp.len[0] + span * (sp.id === 'bouncer' ? 0.05 + 0.45 * rnd(m) : 0.15 + 0.7 * rnd(m));
    return { type: sp.id, swing, x: clamp(x, LINE[0], LINE[1]), y, meter: rnd(m) < 0.005 ? 0.97 : clamp(METER.sweet + gauss(m) * L.meter, 0.2, 1) };
  }

  // Picks a stroke for the ball it sees, aims for a gap, and swings with a human-sized timing error.
  function cpuShot(m, d) {
    const inn = m.inn, L = cpuOf(m, inn.bat), bat = TEAMS[inn.bat].players[inn.striker], skill = bat.bat / 100;
    const a = aggression(m);
    if (d.wide && !d.hitsStumps && rnd(m) < L.read) return null;
    if (!d.hitsStumps && d.hx > 0.7 && a < 0.5 && rnd(m) < 0.35) return null; // leave it alone
    const hz = d.hz + gauss(m) * 0.08, hx = d.hx + gauss(m) * 0.06;
    let cands;
    if (hz > 1.0) cands = hx > 0.35 ? [95, 120, 75] : [-80, -100, -120, -60];
    else if (hz < 0.45) cands = hx > 0.15 ? [0, 25, 50, 70] : hx < -0.05 ? [0, -25, -50, -75] : [0, 20, -20, 45, -45];
    else cands = hx > 0.3 ? [50, 75, 95, 140] : hx < -0.02 ? [-45, -75, -100, -140] : [0, 25, -25, 55, -55];
    const danger = d.hitsStumps && (d.type === 'yorker' || d.v > 36);
    let pLoft = (0.05 + 0.42 * a) * L.loft, pDef = Math.max(0, 0.26 - 0.34 * a) + (danger ? 0.18 * (1 - a) : 0);
    if (d.hz < 0.2) pLoft *= 0.5;
    const roll = rnd(m);
    const style = roll < pLoft ? 'loft' : roll < pLoft + pDef ? 'defend' : 'ground';
    // The widest gap: among the fielders that matter for this stroke, the nearest one by angle.
    const field = fielders(m).filter((f) => f.role === 'f' && (style !== 'loft' || outsideRing(f)));
    let bestA = cands[0], bestGap = -1;
    cands.forEach((deg) => {
      const ang = deg * DEG;
      let gap = Math.PI;
      field.forEach((f) => {
        let df = Math.abs(Math.atan2(f.x, f.y - HIT_Y) - ang);
        if (df > Math.PI) df = TAU - df;
        if (df < gap) gap = df;
      });
      const score = Math.min(gap, 0.6) * (0.75 + 0.5 * rnd(m)) * shotFit(d, ang, style);
      if (score > bestGap) { bestGap = score; bestA = ang; }
    });
    const sigma = L.timing * (1.3 - 0.55 * skill) * (1 + 0.5 * clamp(d.move / 0.5, 0, 1));
    return { angle: bestA + gauss(m) * 0.1, style, t: d.tHit + gauss(m) * sigma - 0.004 };
  }

  // Should the batters set off (again)? Judged from where the ball is, with an error that causes run-outs.
  function cpuWantRun(m, run) {
    const plan = run.plan, L = cpuOf(m, m.inn.bat);
    if (run.running || run.arrived || plan.boundary) return false;
    if (plan.caught && (plan.caught.held || run.t < plan.caught.t)) return false;
    const g = plan.gather;
    if (!g) return false;
    if (run.thrown) return false;
    const inn = m.inn;
    if (inn.target != null && inn.runs + run.completed >= inn.target) return false;
    const arrive = g.t + Math.min(throwTime(g, 0), throwTime(g, 1));
    return run.t + RUN_TIME + L.margin + run.noise * L.noise < arrive;
  }

  // Plays the next ball with the computer on both sides. Returns what finishBall returns.
  function simBall(m) {
    const inn = m.inn;
    if (inn.needBowler) { setBowler(m, cpuPickBowler(m)); setField(m, cpuField(m)); }
    const d = makeDelivery(m, cpuBowl(m));
    const c = playShot(m, d, cpuShot(m, d));
    let run = null;
    if (c.inPlay) {
      run = newRun(m, planField(m, d, c));
      let guard = 0;
      while (!run.done && guard++ < 2000) stepRun(m, run, 1 / 30, cpuWantRun(m, run));
      if (!run.done) throw new Error('run never finished');
    }
    const out = finishBall(m, d, c, run);
    out.d = d; out.c = c; out.run = run;
    return out;
  }

  const Core = {
    PITCH, HIT_Y, REL_Y, SLOW, FC, FIELD_R, RING_R, ENDS, RUN_TIME, TEAMS, DELIVERIES, SWINGS, LINE, METER, FIELDS, STYLES, OUT_TEXT,
    spec, sweetBand, outsideRing, createMatch, nextInnings, oversText, inPowerplay, ballsLeft, eligibleBowlers, setBowler, setField,
    fielders, makeDelivery, ballAt, shotFit, windows, shotName, playShot, flightPath, planField, throwTime, newRun, stepRun,
    applyBall, finishBall, resultText, aggression, cpuPickBowler, cpuField, cpuBowl, cpuShot, cpuWantRun, simBall, rnd,
  };
  if (typeof module === 'object' && module.exports) module.exports = Core;
  if (typeof window !== 'undefined') window.CricketCore = Core;
})();
