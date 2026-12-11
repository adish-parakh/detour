// Matchday: the match simulation. Eleven a side on a full pitch with the laws that matter in an
// arcade game: kick-offs, throw-ins, goal kicks, corners, free kicks, penalties, offside, cards,
// stoppage time, extra time and a shootout. Like football.js this half is plain data and maths
// (createState / step, a seeded generator, no DOM), so whole matches run computer-v-computer in node.
(() => {
  'use strict';

  // ---------- pitch geometry: 1 unit = 10 cm ----------
  const PL = 1050, PW = 680;          // length (x) and width (y)
  const CX = PL / 2, CY = PW / 2;
  const GH = 40;                      // half the goal mouth
  const GD = 22;                      // depth of the net
  const BAR = 25;                     // crossbar height
  const BOX_D = 165, BOX_H = 201;     // penalty area: depth and half-width
  const SIX_D = 55, SIX_H = 92;       // goal area
  const SPOT = 110, CIRCLE = 92;
  const PR = 7, BR = 3.2, POST = 1.6;
  const G = 300;                      // gravity, exaggerated so lobs come down quickly
  const STEP = 1 / 60;
  const REACH_Z = 13;                 // a ball lower than this can be played with the feet
  const HEAD_Z = 20;                  // and lower than this with the head

  const LEVELS = {
    easy: { react: 0.5, err: 1.7, rating: -9, tackle: 0.35, vision: 0.45, gkReact: 0.1 },
    normal: { react: 0.34, err: 1.3, rating: -4, tackle: 0.55, vision: 0.7, gkReact: 0.05 },
    hard: { react: 0.24, err: 1.0, rating: 0, tackle: 0.75, vision: 0.88, gkReact: 0 },
    vhard: { react: 0.15, err: 0.8, rating: 5, tackle: 0.9, vision: 1, gkReact: -0.03 },
  };
  // The computer-run team-mates and keeper of a human side.
  const MATE = { react: 0.22, err: 1, rating: 0, tackle: 0.7, vision: 0.9, gkReact: 0 };

  // Formation slots as [role, depth 0..1 from own goal line, width 0..1]. Slot 0 is the keeper.
  const D4 = [['DF', 0.2, 0.13], ['DF', 0.17, 0.38], ['DF', 0.17, 0.62], ['DF', 0.2, 0.87]];
  const D3 = [['DF', 0.18, 0.26], ['DF', 0.17, 0.5], ['DF', 0.18, 0.74]];
  const D5 = [['DF', 0.23, 0.08], ['DF', 0.18, 0.3], ['DF', 0.17, 0.5], ['DF', 0.18, 0.7], ['DF', 0.23, 0.92]];
  const K = [['GK', 0.02, 0.5]];
  const FORMATIONS = {
    '4-4-2': K.concat(D4, [['MF', 0.47, 0.12], ['MF', 0.43, 0.38], ['MF', 0.43, 0.62], ['MF', 0.47, 0.88], ['FW', 0.74, 0.38], ['FW', 0.74, 0.62]]),
    '4-3-3': K.concat(D4, [['MF', 0.4, 0.5], ['MF', 0.48, 0.28], ['MF', 0.48, 0.72], ['FW', 0.72, 0.13], ['FW', 0.77, 0.5], ['FW', 0.72, 0.87]]),
    '4-2-3-1': K.concat(D4, [['MF', 0.37, 0.38], ['MF', 0.37, 0.62], ['MF', 0.58, 0.14], ['MF', 0.6, 0.5], ['MF', 0.58, 0.86], ['FW', 0.78, 0.5]]),
    '4-5-1': K.concat(D4, [['MF', 0.48, 0.1], ['MF', 0.44, 0.32], ['MF', 0.4, 0.5], ['MF', 0.44, 0.68], ['MF', 0.48, 0.9], ['FW', 0.76, 0.5]]),
    '3-5-2': K.concat(D3, [['MF', 0.46, 0.08], ['MF', 0.42, 0.32], ['MF', 0.39, 0.5], ['MF', 0.42, 0.68], ['MF', 0.46, 0.92], ['FW', 0.74, 0.4], ['FW', 0.74, 0.6]]),
    '3-4-3': K.concat(D3, [['MF', 0.46, 0.1], ['MF', 0.42, 0.38], ['MF', 0.42, 0.62], ['MF', 0.46, 0.9], ['FW', 0.72, 0.15], ['FW', 0.77, 0.5], ['FW', 0.72, 0.85]]),
    '5-3-2': K.concat(D5, [['MF', 0.45, 0.27], ['MF', 0.42, 0.5], ['MF', 0.45, 0.73], ['FW', 0.74, 0.4], ['FW', 0.74, 0.6]]),
  };
  const ROLE_RANK = { GK: 0, DF: 1, MF: 2, FW: 3 };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hyp = Math.hypot;

  function rnd(s) { // mulberry32, kept in the state so a match can be replayed from its seed
    s.seed = (s.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const gauss = (s) => (rnd(s) + rnd(s) + rnd(s) - 1.5) * 1.15;

  const ownGX = (s, t) => (s.dirs[t] > 0 ? 0 : PL);
  const oppGX = (s, t) => (s.dirs[t] > 0 ? PL : 0);
  const toU = (s, t, x) => (s.dirs[t] > 0 ? x / PL : 1 - x / PL);
  const fromU = (s, t, u) => (s.dirs[t] > 0 ? u * PL : PL - u * PL);
  // Is (x, y) inside team t's own penalty area?
  const inBox = (s, t, x, y) => x >= 0 && x <= PL && toU(s, t, x) * PL < BOX_D && Math.abs(y - CY) < BOX_H;

  function roleRating(p, role) {
    if (role === 'GK') return p.gk;
    if (role === 'DF') return p.def * 0.55 + p.pac * 0.2 + p.pas * 0.15 + p.sta * 0.1;
    if (role === 'MF') return p.pas * 0.45 + p.sta * 0.15 + p.def * 0.15 + p.sho * 0.1 + p.pac * 0.15;
    return p.sho * 0.5 + p.pac * 0.3 + p.pas * 0.15 + p.sta * 0.05;
  }

  // The best eleven a squad can field in a formation: squad indexes by slot, and the bench.
  function pickLineup(squad, formation) {
    const slots = FORMATIONS[formation] || FORMATIONS['4-4-2'];
    const free = squad.map((_, i) => i);
    const lineup = [];
    for (const [role] of slots) {
      let best = -1, bs = -1e9;
      for (const i of free) {
        const p = squad[i];
        const sc = roleRating(p, role) - (p.pos === role ? 0 : p.pos === 'GK' || role === 'GK' ? 60 : 9);
        if (sc > bs) { bs = sc; best = i; }
      }
      lineup.push(best);
      free.splice(free.indexOf(best), 1);
    }
    return { lineup, bench: free };
  }

  // ---------- state ----------
  function fit(s, p, sq) {
    const R = s.teams[p.team].L.rating;
    p.sq = sq;
    p.name = sq.short || sq.name;
    p.num = sq.num;
    const e = (k) => clamp(sq[k] + R, 20, 99);
    p.e = { pac: e('pac'), pas: e('pas'), sho: e('sho'), def: e('def'), sta: e('sta'), gk: e('gk') };
    p.gkReact = clamp(0.1 + (100 - p.e.gk) / 100 * 0.3 + s.teams[p.team].L.gkReact, 0.04, 0.5);
  }

  function createState(cfg) {
    const s = {
      seed: (cfg.seed | 0) || 1,
      halfLen: cfg.halfLen || 180,           // real seconds of play in a 45-minute half
      pace: clamp(Math.pow(180 / (cfg.halfLen || 180), 0.6), 0.5, 1.3), // long matches are cagier, so scores stay sensible
      needWinner: cfg.needWinner || null,    // null | 'et' (extra time, then penalties) | 'pens'
      period: 1, t: 0, limit: 0, addMin: 0, wasted: 0,
      phase: 'restart', timer: 0, score: [0, 0], dirs: [1, -1], kick0: 0,
      teams: [], players: [], act: [], tp: [[], []],
      ball: { x: CX, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, held: false, lastTeam: -1, lastTouch: -1, noPick: -1, noPickT: 0,
        protect: 0, lock: 0, passTo: -1, passT: 0, age: 9, kind: null, offs: null, shot: null, pen: 0 },
      ctrl: [-1, -1], rs: null, so: null, poss: 0,
      stats: [0, 1].map(() => ({ poss: 0, shots: 0, onTarget: 0, passes: 0, passesOk: 0, fouls: 0, corners: 0, offsides: 0, yellows: 0, reds: 0, saves: 0, tackles: 0 })),
      goals: [], events: [], frame: 0, trajF: -1, trajA: [],
      stall: { x: CX, y: CY, t: 0 }, nudges: 0, fixes: 0, over: false, winner: null, penScore: null,
    };
    for (let i = 0; i < 60; i++) s.trajA.push({ x: 0, y: 0, z: 0, out: false });
    for (let t = 0; t < 2; t++) {
      const c = cfg.teams[t];
      const formation = FORMATIONS[c.formation] ? c.formation : '4-4-2';
      const pick = c.lineup && c.lineup.length === 11 ? { lineup: c.lineup.slice(), bench: c.squad.map((_, i) => i).filter((i) => !c.lineup.includes(i)) } : pickLineup(c.squad, formation);
      s.teams.push({
        name: c.name || (t ? 'Away' : 'Home'), code: c.code || (t ? 'AWY' : 'HOM'),
        human: !!c.human, level: c.level || 'normal', L: c.human ? MATE : LEVELS[c.level] || LEVELS.normal,
        formation, mentality: c.mentality == null ? 1 : c.mentality, press: c.press == null ? 1 : c.press,
        squad: c.squad, start: pick.lineup, bench: pick.bench, subsLeft: 5, used: [],
        prev: {}, charge: null, buf: null, switchCd: 0, lockT: 0, callPress: false, aiT: 0, subT: 0,
      });
      const slots = FORMATIONS[formation];
      for (let k = 0; k < 11; k++) {
        const p = {
          idx: t * 11 + k, team: t, gk: k === 0, role: slots[k][0], su: slots[k][1], sv: slots[k][2],
          x: 0, y: 0, vx: 0, vy: 0, a: 0, mx: 0, my: 0, sprint: false, boost: 1, energy: 1, off: false, yellow: 0,
          state: 'ok', stateT: 0, sx: 0, sy: 0, hit: false, stun: 0, tackleCd: 0, think: 0, kickT: 0, holdT: 0,
          ax: 0, ay: 0, asp: false, tx: 0, ty: 0, rx: 0, ry: 0, job: 'shape', run: false, diving: false, gkWait: 1.2, sloppy: false,
        };
        s.players.push(p);
      }
    }
    for (const p of s.players) fit(s, p, s.teams[p.team].squad[s.teams[p.team].start[p.idx % 11]]);
    rebuild(s);
    s.kick0 = rnd(s) < 0.5 ? 0 : 1;
    setRestart(s, 'kickoff', s.kick0, CX, CY);
    return s;
  }

  function rebuild(s) {
    s.act = s.players.filter((p) => !p.off);
    s.tp = [s.act.filter((p) => p.team === 0), s.act.filter((p) => p.team === 1)];
  }

  const perLen = (s) => (s.period <= 2 ? s.halfLen : s.halfLen / 3);
  // The minute shown on the scoreboard: { min, base, len } where min counts up within the period.
  function clockOf(s) {
    if (s.period > 4) return { base: 120, len: 1, min: 0, text: null };
    const len = s.period <= 2 ? 45 : 15, base = [0, 45, 90, 105][s.period - 1];
    const m = (s.t / perLen(s)) * len;
    return { base, len, min: m, text: m < len ? null : len + base };
  }
  const minuteOf = (s) => { const c = clockOf(s); return Math.min(c.base + Math.floor(c.min) + 1, c.base + c.len + 9); };

  function ev(s, type, more) {
    const e = Object.assign({ type, min: minuteOf(s) }, more);
    s.events.push(e);
    return e;
  }

  // ---------- geometry helpers ----------
  function moveTo(p, tx, ty, slow) {
    const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
    if (d < 1.5) { p.mx = p.my = 0; return d; }
    const f = Math.min(1, d / (slow || 12));
    p.mx = (dx / d) * f; p.my = (dy / d) * f;
    return d;
  }

  function nearestOpp(s, team, x, y) {
    let best = null, bd = 1e9;
    for (const o of s.tp[1 - team]) {
      const d = hyp(o.x - x, o.y - y);
      if (d < bd) { bd = d; best = o; }
    }
    return { o: best, d: bd };
  }

  // Smallest sideways distance from any opponent to the segment a→b (only those alongside it).
  function laneMin(s, team, ax, ay, bx, by, outfieldOnly) {
    const lx = bx - ax, ly = by - ay, len = hyp(lx, ly) || 1;
    const ux = lx / len, uy = ly / len;
    let min = 1e9;
    for (const o of s.tp[1 - team]) {
      if (outfieldOnly && o.gk) continue;
      const along = (o.x - ax) * ux + (o.y - ay) * uy;
      if (along < 6 || along > len + 4) continue;
      const side = Math.abs((o.x - ax) * uy - (o.y - ay) * ux);
      if (side < min) min = side;
    }
    return min;
  }

  const topSpeed = (p) => (50 + 0.45 * p.e.pac) * (0.8 + 0.2 * p.energy);

  // The attacking side's offside line, as a depth from its own goal: the second-last opponent,
  // the ball or the halfway line, whichever is furthest forward.
  function offsideLine(s, t) {
    let a = 0, b = 0;
    for (const o of s.tp[1 - t]) {
      const u = toU(s, t, o.x);
      if (u > a) { b = a; a = u; } else if (u > b) b = u;
    }
    return Math.max(b, 0.5, toU(s, t, s.ball.x));
  }

  // ---------- ball flight ----------
  function ballStep(b, dt) {
    if (b.z > 0 || b.vz > 0) {
      b.vz -= G * dt; b.z += b.vz * dt;
      const k = 1 - 0.22 * dt;
      b.vx *= k; b.vy *= k;
      if (b.z <= 0) {
        b.z = 0;
        if (b.vz < -70) { b.vz = -b.vz * 0.42; b.vx *= 0.74; b.vy *= 0.74; } else b.vz = 0;
      }
    } else {
      const sp = hyp(b.vx, b.vy);
      if (sp > 0) {
        const ns = Math.max(0, sp - (sp * 0.6 + 34) * dt);
        b.vx *= ns / sp; b.vy *= ns / sp;
      }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
  }

  // Where the free ball will be over the next three seconds, in 0.05 s steps (worked out once a frame).
  const TR = 0.05;
  function traj(s) {
    if (s.trajF === s.frame) return s.trajA;
    s.trajF = s.frame;
    const b = s.ball, c = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz };
    let out = false;
    for (let i = 0; i < s.trajA.length; i++) {
      if (!out) {
        ballStep(c, TR);
        if (c.x < 0 || c.x > PL || c.y < 0 || c.y > PW) { out = true; c.x = clamp(c.x, 0, PL); c.y = clamp(c.y, 0, PW); c.z = 0; }
      }
      const pt = s.trajA[i];
      pt.x = c.x; pt.y = c.y; pt.z = c.z; pt.out = out;
    }
    return s.trajA;
  }

  // The first point on the ball's path a player can get to in time, and how long that takes.
  function intercept(s, p) {
    const tr = traj(s), sp = topSpeed(p);
    for (let i = 0; i < tr.length; i++) {
      const pt = tr[i];
      if (pt.z > REACH_Z) continue;
      if (hyp(pt.x - p.x, pt.y - p.y) <= sp * (i + 1) * TR + PR + 3) return { x: clamp(pt.x, 3, PL - 3), y: clamp(pt.y, 3, PW - 3), t: (i + 1) * TR, out: pt.out };
      if (pt.out) break;
    }
    const pt = tr[tr.length - 1];
    return { x: clamp(pt.x, 3, PL - 3), y: clamp(pt.y, 3, PW - 3), t: 9, out: pt.out };
  }

  // ---------- kicking ----------
  const PASSY = { pass: 1, through: 1, lob: 1, cross: 1, throw: 1 };

  function kick(s, p, dx, dy, speed, vz, kind, passTo) {
    const b = s.ball, d = hyp(dx, dy) || 1, t = p.team;
    dx /= d; dy /= d;
    const rs = s.phase === 'restart' ? s.rs : null;
    if (rs && rs.type === 'throwin') { speed = Math.min(speed, 250); vz = Math.min(vz || 0, 150); if (kind === 'shot') kind = 'pass'; }
    b.owner = -1; b.held = false;
    if (rs) { b.x = rs.x; b.y = rs.y; } else { b.x = p.x + dx * (PR + BR + 1.5); b.y = p.y + dy * (PR + BR + 1.5); }
    b.z = vz > 0 ? 1 : 0;
    b.vx = dx * speed; b.vy = dy * speed; b.vz = vz || 0;
    b.noPick = p.idx; b.noPickT = rs ? 0.6 : 0.3;
    b.lastTeam = t; b.lastTouch = p.idx;
    b.passTo = passTo == null ? -1 : passTo; b.passT = 3;
    b.age = 0; b.kind = kind; b.shot = null; b.offs = null;
    b.pen = rs && rs.type === 'penalty' ? (rnd(s) < 0.5 ? -1 : 1) : 0; // which way the keeper guesses
    p.a = Math.atan2(dy, dx);
    p.kickT = 0.2;
    s.poss = t;
    const st = s.stats[t];
    // Offside is judged at the moment the ball is played (never from a throw-in, goal kick or corner).
    if (!(rs && (rs.type === 'throwin' || rs.type === 'goalkick' || rs.type === 'corner' || rs.type === 'penalty'))) {
      const line = offsideLine(s, t) + 0.006;
      for (const m of s.tp[t]) {
        if (m === p || toU(s, t, m.x) <= line) continue;
        (b.offs || (b.offs = [])).push({ idx: m.idx, x: m.x, y: m.y });
      }
    }
    if (PASSY[kind]) st.passes += 1;
    if (kind === 'shot') {
      const gx = oppGX(s, t);
      let on = false;
      if (b.vx * s.dirs[t] > 1) {
        const tt = (gx - b.x) / b.vx;
        const yy = b.y + b.vy * tt, zz = b.vz * tt - 0.5 * G * tt * tt;
        on = Math.abs(yy - CY) < GH - 1 && zz < BAR && tt < 3;
      }
      st.shots += 1;
      if (on) st.onTarget += 1;
      b.shot = { team: t, by: p.idx, on, saved: false };
    }
    if (rs) {
      s.phase = rs.shootout ? 'sokick' : 'play';
      if (rs.shootout) s.timer = 2.6;
      s.rs = null;
    }
    s.events.push({ type: 'kick', speed, kind });
  }

  // A pass along the ground to a team-mate, aimed where they are heading.
  function doPass(s, p, m, errK) {
    const d = hyp(m.x - p.x, m.y - p.y);
    const speed = clamp(175 + d * 0.78, 200, 410);
    const lead = (d / speed) * 0.9;
    const err = gauss(s) * (0.028 + (100 - p.e.pas) * 0.0016 + d * 0.00008) * (errK == null ? 1 : errK) * s.teams[p.team].L.err;
    const a = Math.atan2(m.y + m.vy * lead - p.y, m.x + m.vx * lead - p.x) + err;
    kick(s, p, Math.cos(a), Math.sin(a), speed, 0, 'pass', m.idx);
  }

  function doThrough(s, p, m, x, y) {
    const d = hyp(x - p.x, y - p.y);
    const err = gauss(s) * (0.03 + (100 - p.e.pas) * 0.0014) * s.teams[p.team].L.err;
    const a = Math.atan2(y - p.y, x - p.x) + err;
    kick(s, p, Math.cos(a), Math.sin(a), clamp(190 + d * 0.72, 220, 400), 0, 'through', m ? m.idx : -1);
  }

  // A ball in the air that comes down around (x, y).
  function doLob(s, p, x, y, kind, toIdx) {
    const d = Math.max(40, hyp(x - p.x, y - p.y));
    const T = clamp(0.65 + d / 430, 0.75, 1.9);
    const err = gauss(s) * (0.04 + (100 - p.e.pas) * 0.0018) * s.teams[p.team].L.err;
    const a = Math.atan2(y - p.y, x - p.x) + err;
    const sp = d / (T * (1 - 0.11 * T)) * (1 + gauss(s) * 0.07);
    kick(s, p, Math.cos(a), Math.sin(a), sp, G * T / 2, kind || 'lob', toIdx);
  }

  // A shot at (tx, ty) with power f 0..1. errK scales the wobble (1 for a person).
  function shoot(s, p, tx, ty, f, errK) {
    const dg = hyp(tx - p.x, ty - p.y);
    const sho = p.e.sho;
    const err = gauss(s) * (0.045 + (100 - sho) * 0.0016 + f * 0.03) * (1 + dg / 400) * errK;
    const a = Math.atan2(ty - p.y, tx - p.x) + err;
    const speed = 290 + 175 * f * (0.82 + sho / 550);
    const vz = 18 + f * f * 80 + rnd(s) * 30 + (f > 0.93 ? 55 : 0) + Math.max(0, gauss(s)) * (20 + (100 - sho) * 0.9);
    kick(s, p, Math.cos(a), Math.sin(a), speed, vz, 'shot');
  }

  // ---------- restarts ----------
  const SETUP = { kickoff: 1.7, throwin: 1.4, goalkick: 1.9, corner: 2.4, freekick: 2.0, penalty: 2.6 };

  function setRestart(s, type, team, x, y, more) {
    const b = s.ball;
    b.owner = -1; b.held = false; b.vx = b.vy = b.vz = 0; b.z = 0; b.x = x; b.y = y;
    b.passTo = -1; b.offs = null; b.shot = null; b.kind = null; b.noPick = -1; b.protect = 0; b.lock = 0; b.pen = 0;
    s.phase = 'restart';
    const rs = s.rs = Object.assign({ type, team, x, y, t: 0, ready: false, taker: -1, setup: SETUP[type], wait: 0.7 + rnd(s) * 0.7, shootout: false }, more);
    for (const T of s.teams) { T.charge = null; T.buf = null; }
    for (const p of s.act) { p.state = 'ok'; p.stun = 0; p.diving = false; p.boost = 1; p.think = 0.2 + rnd(s) * 0.3; p.holdT = 0; }
    if (type !== 'kickoff' && !rs.shootout) autoSubs(s);
    // Who takes it.
    const mine = s.tp[team];
    let tk = null, bs = -1e9;
    for (const p of mine) {
      let sc;
      const d = hyp(p.x - x, p.y - y);
      if (rs.taker >= 0) sc = p.idx === rs.taker ? 1 : 0;
      else if (type === 'goalkick') sc = p.gk ? 1 : 0;
      else if (p.gk) sc = -1e8;
      else if (type === 'penalty') sc = p.e.sho;
      else if (type === 'corner') sc = p.e.pas - (p.role === 'DF' ? 30 : 0) - (p.role === 'FW' && p.su > 0.75 ? 12 : 0);
      else if (type === 'kickoff') sc = p.su * 100 - Math.abs(p.sv - 0.5) * 60;
      else if (type === 'freekick' && hyp(oppGX(s, team) - x, CY - y) < 300) sc = p.e.sho * 0.6 + p.e.pas * 0.4 - d * 0.02;
      else sc = -d - (p.role === 'FW' && type === 'throwin' ? 60 : 0);
      if (sc > bs) { bs = sc; tk = p; }
    }
    rs.taker = tk.idx;
    restartTargets(s);
    ev(s, 'restart', { kind: type, team, name: tk.name });
  }

  // Formation spot for a player given where the ball is and whether their side has it.
  function anchor(s, p, has, bx, by) {
    const t = p.team, T = s.teams[t];
    const bu = toU(s, t, bx), bv = by / PW, m = T.mentality - 1;
    let line, stretch, width;
    if (has) { line = clamp(bu - 0.3 + m * 0.04, 0.16, 0.56); stretch = 0.9 + m * 0.04; width = 1; }
    else { line = clamp(bu - 0.24 + m * 0.03 + (T.press - 1) * 0.03, 0.14, 0.5); stretch = 0.55; width = 0.76; }
    const u = clamp(line + (p.su - 0.17) * stretch, 0.05, 0.94);
    const v = clamp(0.5 + (p.sv - 0.5) * width + (bv - 0.5) * (has ? 0.22 : 0.38), 0.04, 0.96);
    return { x: fromU(s, t, u), y: v * PW };
  }

  function restartTargets(s) {
    const rs = s.rs, b = s.ball;
    const att = rs.team, def = 1 - att;
    const gxA = oppGX(s, att), dA = s.dirs[att];
    for (const p of s.act) {
      const t = p.team, mine = t === att, d = s.dirs[t];
      let x, y;
      if (rs.shootout) {
        if (p.gk) { x = t === def ? gxA - dA * 3 : gxA - dA * 40; y = t === def ? CY : CY + 150; }
        else { const k = p.idx % 11; x = CX + (t === 0 ? -1 : 1) * (18 + (k % 2) * 22); y = CY - 110 + k * 22; }
      } else if (rs.type === 'kickoff') {
        if (p.gk) { x = ownGX(s, t) + d * 14; y = CY; } else {
          x = fromU(s, t, Math.min(0.47, p.su * 0.6 + 0.04)); y = p.sv * PW;
          if (!mine && hyp(x - CX, y - CY) < CIRCLE + 10) x = CX - d * (CIRCLE + 12);
        }
      } else if (rs.type === 'penalty') {
        if (p.gk) { x = ownGX(s, t) + d * (t === def ? 3 : 14); y = CY; } else {
          const k = p.idx % 11;
          x = gxA - dA * (BOX_D + 16 + (k % 3) * 20); y = CY + (p.sv - 0.5) * 2 * 175;
          const dd = hyp(x - b.x, y - b.y);
          if (dd < CIRCLE + 6) { y = CY + (y >= CY ? 1 : -1) * 70; x = gxA - dA * (BOX_D + 22); }
        }
      } else if (p.gk) {
        x = ownGX(s, t) + d * 12; y = clamp(CY + (b.y - CY) * 0.06, CY - GH, CY + GH);
      } else {
        const a = anchor(s, p, mine, rs.type === 'goalkick' ? fromU(s, att, 0.34) : b.x, b.y);
        x = a.x; y = a.y;
      }
      p.rx = x; p.ry = y;
    }
    const tk = s.players[rs.taker];
    const others = (t) => s.tp[t].filter((p) => !p.gk && p !== tk);
    if (rs.type === 'corner') {
      const sg = b.y > CY ? 1 : -1;
      const at = (depth, lat) => ({ x: gxA - dA * depth, y: CY - sg * lat });
      const A = others(att).sort((p, q) => ROLE_RANK[q.role] - ROLE_RANK[p.role] || q.su - p.su);
      const spotsA = [at(45, -22), at(72, 6), at(100, -12), at(60, 36), at(112, 46), { x: gxA - dA * 40, y: b.y - sg * 80 }, at(190, -45), at(205, 55)];
      A.forEach((p, i) => {
        const sp = spotsA[i] || { x: fromU(s, att, 0.47), y: CY + (i % 2 ? 90 : -90) };
        p.rx = sp.x + (rnd(s) - 0.5) * 10; p.ry = sp.y + (rnd(s) - 0.5) * 10;
      });
      const D = others(def).sort((p, q) => ROLE_RANK[p.role] - ROLE_RANK[q.role] || p.su - q.su);
      const spotsD = [at(34, -20), at(60, 4), at(88, -10), at(48, 30), at(98, 40), at(6, -GH + 3), at(150, -30), at(150, 40), { x: gxA - dA * 46, y: b.y - sg * 100 }];
      D.forEach((p, i) => {
        const sp = spotsD[i] || { x: fromU(s, def, 0.42), y: CY };
        p.rx = sp.x; p.ry = sp.y;
      });
      const gk = s.tp[def].find((p) => p.gk);
      if (gk) { gk.rx = gxA - dA * 6; gk.ry = CY + sg * 10; }
    }
    if (rs.type === 'throwin') {
      // Two team-mates come short for it.
      const near = others(att).sort((p, q) => hyp(p.rx - b.x, p.ry - b.y) - hyp(q.rx - b.x, q.ry - b.y));
      const inY = b.y < CY ? 1 : -1;
      if (near[0]) { near[0].rx = clamp(b.x + dA * 55, 20, PL - 20); near[0].ry = b.y + inY * 55; }
      if (near[1]) { near[1].rx = clamp(b.x - dA * 50, 20, PL - 20); near[1].ry = b.y + inY * 70; }
    }
    if (rs.type === 'freekick') {
      const gxD = ownGX(s, def), dg = hyp(gxD - b.x, CY - b.y);
      if (dg < 340 && dg > 100) {
        // A wall, ten yards back on the line to the middle of the goal.
        const ux = (gxD - b.x) / dg, uy = (CY - b.y) / dg;
        const wall = others(def).sort((p, q) => hyp(p.rx - b.x, p.ry - b.y) - hyp(q.rx - b.x, q.ry - b.y)).slice(0, 3);
        wall.forEach((p, i) => { p.rx = b.x + ux * CIRCLE - uy * (i - 1) * 13; p.ry = b.y + uy * CIRCLE + ux * (i - 1) * 13; });
      }
    }
    // Opponents keep their distance.
    const R = rs.type === 'throwin' ? 26 : CIRCLE + 2;
    if (rs.type !== 'kickoff' && rs.type !== 'penalty' && !rs.shootout) {
      for (const p of s.tp[def]) {
        if (p.gk) continue;
        let dx = p.rx - b.x, dy = p.ry - b.y, dd = hyp(dx, dy);
        if (dd < R) {
          if (dd < 1) { dx = ownGX(s, def) - b.x; dy = CY - b.y; dd = hyp(dx, dy) || 1; }
          p.rx = b.x + dx / dd * R; p.ry = b.y + dy / dd * R;
        }
        if (rs.type === 'goalkick' && inBox(s, att, p.rx, p.ry)) p.rx = fromU(s, att, (BOX_D + 14) / PL);
      }
    }
    for (const p of s.act) { p.rx = clamp(p.rx, 6, PL - 6); p.ry = clamp(p.ry, 6, PW - 6); }
    // The taker stands behind the ball, facing the way that makes sense.
    let a;
    if (rs.type === 'throwin') a = Math.atan2(b.y < CY ? 1 : -1, dA * 0.4);
    else if (rs.type === 'corner') a = Math.atan2(CY - b.y, gxA - dA * 60 - b.x);
    else if (rs.type === 'penalty') a = dA > 0 ? 0 : Math.PI;
    else a = dA > 0 ? 0 : Math.PI;
    rs.a = a;
    tk.rx = b.x - Math.cos(a) * (PR + BR + 2); tk.ry = b.y - Math.sin(a) * (PR + BR + 2);
    if (rs.type === 'kickoff') {
      const mate = others(att).sort((p, q) => q.su - p.su)[0];
      if (mate) { mate.rx = CX - dA * 6; mate.ry = CY + 34; }
    }
  }

  function restartStep(s, inputs, dt) {
    const rs = s.rs, b = s.ball;
    rs.t += dt;
    b.x = rs.x; b.y = rs.y; b.z = 0; b.vx = b.vy = b.vz = 0;
    if (!rs.ready) {
      const done = rs.t >= rs.setup;
      for (const p of s.act) {
        const dx = p.rx - p.x, dy = p.ry - p.y, d = hyp(dx, dy);
        const stepLen = 250 * dt;
        if (done || d <= stepLen) { p.x = p.rx; p.y = p.ry; p.vx = p.vy = 0; } else {
          p.vx = dx / d * 250; p.vy = dy / d * 250;
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.a = Math.atan2(dy, dx);
        }
        p.mx = p.my = 0; p.sprint = false;
        if (p.kickT > 0) p.kickT -= dt;
      }
      if (done) {
        const tk = s.players[rs.taker];
        for (const p of s.act) if (p !== tk) p.a = Math.atan2(b.y - p.y, b.x - p.x);
        tk.a = rs.a;
        b.owner = tk.idx; b.lastTeam = tk.team; b.lastTouch = tk.idx;
        tk.holdT = 0;
        rs.ready = true; rs.t = 0;
        s.poss = rs.team;
        if (s.teams[rs.team].human) s.ctrl[rs.team] = tk.idx;
        ev(s, 'whistle', { kind: rs.type });
      }
      return;
    }
    const tk = s.players[rs.taker], T = s.teams[rs.team];
    for (const p of s.act) { p.mx = p.my = 0; p.vx = p.vy = 0; p.sprint = false; }
    for (let t = 0; t < 2; t++) {
      if (!s.teams[t].human) continue;
      if (t === rs.team && rs.t < 9) humanControl(s, t, inputs && inputs[t], dt);
      else remember(s.teams[t], inputs && inputs[t]);
    }
    if (s.phase !== 'restart') return; // taken
    if ((!T.human && rs.t >= rs.wait) || rs.t >= 9) restartAI(s, tk);
  }

  function restartAI(s, p) {
    const rs = s.rs, t = p.team, d = s.dirs[t], gx = oppGX(s, t);
    const mates = s.tp[t].filter((m) => m !== p);
    if (rs.type === 'penalty') {
      const side = rnd(s) < 0.5 ? -1 : 1;
      shoot(s, p, gx, CY + side * (GH - 8 - rnd(s) * 9), 0.5 + rnd(s) * 0.3, 0.55 * s.teams[t].L.err);
      return;
    }
    if (rs.type === 'corner') {
      const box = mates.filter((m) => !m.gk && inBox(s, 1 - t, m.x, m.y));
      if (box.length && rnd(s) < 0.85) {
        const m = box[Math.floor(rnd(s) * box.length)];
        doLob(s, p, m.x - d * 4, m.y, 'cross', m.idx);
        return;
      }
    }
    if (rs.type === 'freekick') {
      const dg = hyp(gx - p.x, CY - p.y);
      if (dg < 290 && Math.abs(p.y - CY) < 190 && rnd(s) < 0.7) {
        const gk = s.tp[1 - t].find((m) => m.gk);
        const side = gk && gk.y > CY ? -1 : 1;
        shoot(s, p, gx, CY + side * (GH - 8), clamp(0.5 + dg / 500, 0.5, 0.92), s.teams[t].L.err * 0.9);
        return;
      }
      if (toU(s, t, p.x) > 0.6) {
        const box = mates.filter((m) => !m.gk && inBox(s, 1 - t, m.x, m.y));
        if (box.length) { const m = box[Math.floor(rnd(s) * box.length)]; doLob(s, p, m.x, m.y, 'cross', m.idx); return; }
      }
    }
    if (rs.type === 'goalkick' && rnd(s) < 0.5) {
      const fw = mates.filter((m) => !m.gk).sort((a, b) => toU(s, t, b.x) - toU(s, t, a.x))[Math.floor(rnd(s) * 3)];
      if (fw) { doLob(s, p, fw.x - d * 30, fw.y, 'lob', fw.idx); return; }
    }
    // Otherwise the most open team-mate at a sensible distance.
    let best = null, bs = -1e9;
    for (const m of mates) {
      if (m.gk) continue;
      const dd = hyp(m.x - p.x, m.y - p.y);
      if (dd < 30 || dd > (rs.type === 'throwin' ? 190 : 330)) continue;
      const open = Math.min(nearestOpp(s, t, m.x, m.y).d, 90);
      const lane = laneMin(s, t, p.x, p.y, m.x, m.y, false);
      const sc = open + Math.min(lane, 40) + (toU(s, t, m.x) - toU(s, t, p.x)) * (rs.type === 'kickoff' ? -40 : 60) - dd * 0.08 + rnd(s) * 15;
      if (sc > bs) { bs = sc; best = m; }
    }
    if (best) { doPass(s, p, best, 0.6); return; }
    const m = mates.filter((q) => !q.gk).sort((a, b) => hyp(a.x - p.x, a.y - p.y) - hyp(b.x - p.x, b.y - p.y))[0];
    if (m) doLob(s, p, m.x, m.y, 'lob', m.idx); else kick(s, p, d, 0, 250, 60, 'pass');
  }

  // ---------- fouls, cards, offside ----------
  function sendOff(s, p) {
    p.off = true; p.x = -300; p.y = -300; p.vx = p.vy = 0;
    s.stats[p.team].reds += 1;
    rebuild(s);
    ev(s, 'red', { team: p.team, name: p.name });
  }

  function foul(s, q, o, kind, behind) {
    const t = q.team, b = s.ball;
    s.stats[t].fouls += 1;
    const pY = kind === 'slide' ? (behind ? 0.6 : 0.28) : kind === 'lunge' ? (behind ? 0.25 : 0.09) : 0.04;
    const pR = kind === 'slide' && behind ? 0.07 : 0.004;
    const r = rnd(s);
    const x = clamp(b.x, 8, PL - 8), y = clamp(b.y, 8, PW - 8);
    const pen = inBox(s, t, x, y);
    ev(s, 'foul', { team: t, name: q.name, on: o.name, pen });
    let red = r < pR;
    if (!red && r < pR + pY) {
      q.yellow += 1; s.stats[t].yellows += 1;
      ev(s, 'yellow', { team: t, name: q.name, second: q.yellow >= 2 });
      if (q.yellow >= 2) red = true;
    }
    if (red && !q.gk) sendOff(s, q);
    s.wasted += 1;
    if (pen) setRestart(s, 'penalty', 1 - t, fromU(s, t, SPOT / PL), CY);
    else setRestart(s, 'freekick', 1 - t, x, y);
  }

  function offside(s, q, at) {
    s.stats[q.team].offsides += 1;
    ev(s, 'offside', { team: q.team, name: q.name });
    setRestart(s, 'freekick', 1 - q.team, clamp(at.x, 8, PL - 8), clamp(at.y, 8, PW - 8));
  }

  // ---------- tackling ----------
  function startLunge(s, p, dx, dy) {
    if (p.tackleCd > 0 || p.state !== 'ok' || p.stun > 0) return;
    const b = s.ball, bx = b.x - p.x, by = b.y - p.y, bd = hyp(bx, by);
    if (bd < 45 && bd > 0.1) { dx = bx / bd; dy = by / bd; }
    const d = hyp(dx, dy);
    if (d < 0.1) { dx = Math.cos(p.a); dy = Math.sin(p.a); } else { dx /= d; dy /= d; }
    p.state = 'lunge'; p.stateT = 0.22; p.sx = dx; p.sy = dy; p.hit = false; p.tackleCd = 0.75;
    p.a = Math.atan2(dy, dx);
  }

  function startSlide(s, p, dx, dy) {
    if (p.tackleCd > 0 || p.state !== 'ok' || p.stun > 0) return;
    const d = hyp(dx, dy);
    if (d < 0.1) {
      const b = s.ball, bx = b.x + b.vx * 0.2 - p.x, by = b.y + b.vy * 0.2 - p.y, bd = hyp(bx, by);
      if (bd < 70 && bd > 0.1) { dx = bx / bd; dy = by / bd; } else { dx = Math.cos(p.a); dy = Math.sin(p.a); }
    } else { dx /= d; dy /= d; }
    const sp = topSpeed(p) * 1.45;
    p.state = 'slide'; p.stateT = 0.55; p.sx = dx * sp; p.sy = dy * sp; p.hit = false; p.tackleCd = 1.7;
    p.a = Math.atan2(dy, dx);
    p.energy = Math.max(0, p.energy - 0.015);
  }

  function tryTackle(s, q, o, kind) {
    const b = s.ball, L = s.teams[q.team].L;
    const fx = Math.cos(o.a), fy = Math.sin(o.a);
    const rx = q.x - o.x, ry = q.y - o.y, rd = hyp(rx, ry) || 1;
    const front = (rx * fx + ry * fy) / rd; // 1 = square in front of the carrier, -1 = right behind
    const behind = front < -0.35;
    const skill = (q.e.def - (o.e.pas + o.e.pac) / 2) * 0.006;
    let pWin = (kind === 'slide' ? 0.62 : kind === 'lunge' ? 0.5 : 0.3) + skill + (behind ? -0.2 : front > 0.3 ? 0.1 : 0);
    pWin = clamp(pWin * (0.6 + 0.4 * L.tackle), 0.06, 0.92);
    let pFoul = kind === 'slide' ? (behind ? 0.6 : 0.24) : kind === 'lunge' ? (behind ? 0.4 : 0.15) : (behind ? 0.16 : 0.05);
    pFoul *= 1.5 - q.e.def / 100;
    q.tackleCd = Math.max(q.tackleCd, 0.8);
    if (rnd(s) < pFoul) { foul(s, q, o, kind, behind); return; }
    if (rnd(s) < pWin) {
      s.stats[q.team].tackles += 1;
      o.stun = 0.5;
      b.offs = null; b.shot = null;
      if (kind === 'slide') {
        const sp = hyp(q.sx, q.sy) || 1;
        b.owner = -1; b.held = false;
        b.vx = q.sx / sp * 190; b.vy = q.sy / sp * 190; b.vz = 0; b.z = 0;
        b.lastTeam = q.team; b.lastTouch = q.idx; b.noPick = o.idx; b.noPickT = 0.5; b.passTo = -1; b.kind = null; b.age = 0;
      } else if (rnd(s) < 0.35) {
        // Won, but not cleanly: the ball squirts away.
        const a = Math.atan2(o.y - q.y, o.x - q.x) + (rnd(s) - 0.5) * 2.4;
        b.owner = -1; b.held = false;
        b.vx = Math.cos(a) * (120 + rnd(s) * 110); b.vy = Math.sin(a) * (120 + rnd(s) * 110); b.vz = 0; b.z = 0;
        b.lastTeam = q.team; b.lastTouch = q.idx; b.noPick = o.idx; b.noPickT = 0.5; b.passTo = -1; b.kind = null; b.age = 0;
      } else {
        gain(s, q);
        b.protect = 0.55;
      }
      s.events.push({ type: 'tackle', team: q.team });
    } else {
      if (kind !== 'slide') q.stun = 0.5;
      b.protect = 0.4;
    }
  }

  function resolveTackles(s) {
    const b = s.ball;
    const owner = b.owner >= 0 ? s.players[b.owner] : null;
    for (const p of s.act) {
      if ((p.state !== 'lunge' && p.state !== 'slide') || p.hit) continue;
      const slide = p.state === 'slide';
      const d = hyp(b.x - p.x, b.y - p.y);
      if (owner && owner.team !== p.team) {
        if (d < PR + BR + (slide ? 9 : 7) && b.protect <= 0 && !(owner.gk && b.held)) {
          p.hit = true;
          tryTackle(s, p, owner, slide ? 'slide' : 'lunge');
          if (s.phase !== 'play') return;
          continue;
        }
      } else if (!owner && slide && d < PR + BR + 5 && b.z < 10 && !(b.noPick === p.idx && b.noPickT > 0)) {
        // A slide that reaches a loose ball knocks it on.
        const sp = hyp(p.sx, p.sy) || 1;
        p.hit = true;
        if (b.offs && b.offs.some((o) => o.idx === p.idx)) { offside(s, p, b.offs.find((o) => o.idx === p.idx)); return; }
        b.vx = p.sx / sp * 210; b.vy = p.sy / sp * 210; b.lastTeam = p.team; b.lastTouch = p.idx; b.passTo = -1; b.offs = null; b.age = 0;
        continue;
      }
      if (slide) {
        // Sliding into a player who doesn't have the ball is a foul more often than not.
        for (const o of s.tp[1 - p.team]) {
          if (o.gk || hyp(o.x - p.x, o.y - p.y) > PR * 2 - 1) continue;
          p.hit = true;
          if (rnd(s) < 0.6) { foul(s, p, o, 'slide', false); return; }
          break;
        }
      }
    }
  }

  // ---------- gaining the ball ----------
  function gain(s, q) {
    const b = s.ball, t = q.team;
    if (b.lastTeam === t && b.lastTouch !== q.idx && PASSY[b.kind]) s.stats[t].passesOk += 1;
    b.owner = q.idx; b.lastTeam = t; b.lastTouch = q.idx; b.passTo = -1; b.kind = null; b.shot = null; b.offs = null;
    b.held = false; b.z = 0; b.vz = 0; b.pen = 0;
    b.protect = Math.max(b.protect, 0.25);
    q.holdT = 0;
    q.think = s.teams[t].L.react * rnd(s);
    q.ax = q.mx; q.ay = q.my; q.asp = false;
    s.poss = t;
  }

  function keeperTouch(s, q) {
    const b = s.ball, speed = hyp(b.vx, b.vy, b.vz);
    if (b.lastTeam === q.team && b.kind !== null && !b.shot) { gain(s, q); return; } // a back-pass: feet only
    const pm = b.pen ? 0.42 : clamp((speed - 220) / 420, 0, 1) * clamp(1.3 - q.e.gk / 100, 0.15, 0.8) * (q.diving ? 1 : 0.75) * s.pace;
    if (rnd(s) < pm) { b.noPick = q.idx; b.noPickT = 0.4; b.pen = 0; return; } // beaten
    const shot = b.shot;
    if (shot && shot.on && !shot.saved) { shot.saved = true; s.stats[q.team].saves += 1; }
    const pc = clamp(1.12 - speed / 480 + (q.e.gk - 70) / 120, 0.05, 0.97);
    if (rnd(s) < pc) {
      gain(s, q);
      b.held = true; b.protect = 1;
      q.gkWait = 0.9 + rnd(s) * 1.1;
      if (shot) ev(s, 'save', { team: q.team, name: q.name, held: true });
      return;
    }
    // Parried: away from the middle of the goal, sometimes behind for a corner.
    const d = s.dirs[q.team], side = Math.abs(b.y - CY) < 3 ? (rnd(s) < 0.5 ? -1 : 1) : b.y > CY ? 1 : -1;
    if (Math.abs(b.y - CY) > 12 && rnd(s) < 0.5) { b.vx = -d * 45; b.vy = side * (270 + rnd(s) * 80); }
    else { b.vx = d * (30 + rnd(s) * 150); b.vy = side * (130 + rnd(s) * 130); }
    b.vz = 40 + rnd(s) * 60; b.z = Math.max(b.z, 1); b.pen = 0;
    b.lastTeam = q.team; b.lastTouch = q.idx; b.noPick = q.idx; b.noPickT = 0.5; b.passTo = -1; b.offs = null; b.age = 0;
    q.stun = 0.35;
    if (shot) ev(s, 'save', { team: q.team, name: q.name, held: false });
  }

  function freeBall(s, dt, live, keeperOnly) {
    const b = s.ball;
    ballStep(b, dt);
    // Goal posts.
    if (b.z < BAR) {
      for (let side = 0; side < 2; side++) {
        for (let e = -1; e <= 1; e += 2) {
          const dx = b.x - (side ? PL : 0), dy = b.y - (CY + e * GH), d = hyp(dx, dy);
          if (d >= BR + POST || d < 0.001) continue;
          const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
          b.x += nx * (BR + POST - d); b.y += ny * (BR + POST - d);
          if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; s.events.push({ type: 'post' }); }
        }
      }
    }
    if (!live || b.lock > 0) return;
    let q = null, qd = 1e9, hands = false;
    for (const p of s.act) {
      if (p.idx === b.noPick && b.noPickT > 0) continue;
      if (p.state === 'down' || p.state === 'slide') continue;
      const own = p.gk && inBox(s, p.team, p.x, p.y);
      if (keeperOnly && !own) continue;
      if (b.z > (own ? 28 : HEAD_Z)) continue;
      const d = hyp(b.x - p.x, b.y - p.y);
      if (d < PR + BR + (own ? (p.diving ? 10 : 5) : 2) && d < qd) { qd = d; q = p; hands = own; }
    }
    if (!q) return;
    if (b.offs) {
      const o = b.offs.find((f) => f.idx === q.idx);
      if (o) { offside(s, q, o); return; }
    }
    if (hands && !(q.stun > 0)) { keeperTouch(s, q); return; }
    const speed = hyp(b.vx, b.vy);
    const sameSide = q.team === b.lastTeam;
    if (b.z >= REACH_Z) {
      // Head height.
      const t = q.team, d = s.dirs[t], gx = oppGX(s, t);
      b.offs = null;
      if (sameSide && hyp(gx - q.x, CY - q.y) < 150) {
        const ty = CY + (rnd(s) - 0.5) * 2 * (GH + 12);
        const a = Math.atan2(ty - q.y, gx - q.x) + gauss(s) * 0.12;
        const from = b.z;
        kick(s, q, Math.cos(a), Math.sin(a), 230 + rnd(s) * 90 + q.e.sho * 0.6, 0, 'shot');
        b.z = from; b.vz = -20 + rnd(s) * 60; // a header keeps the height it was met at
        ev(s, 'header', { team: t, name: q.name });
      } else if (!sameSide) {
        let a = Math.atan2((rnd(s) - 0.5) * 1.6, d);
        if (toU(s, t, q.x) < 0.1 && rnd(s) < 0.4) a = Math.atan2(q.y > CY ? 1 : -1, -d * 0.7); // behind for a corner
        if (PASSY[b.kind]) b.kind = null;
        b.vx = Math.cos(a) * 190; b.vy = Math.sin(a) * 190; b.vz = 110;
        b.lastTeam = t; b.lastTouch = q.idx; b.noPick = q.idx; b.noPickT = 0.4; b.passTo = -1; b.shot = null; b.age = 0;
      } else gain(s, q);
      return;
    }
    const limit = (sameSide ? 330 : 240) + q.e.pas * 1.2;
    if (speed < limit && q.stun <= 0) { gain(s, q); return; }
    // Too hot to handle: it comes off the body.
    let nx = b.x - q.x, ny = b.y - q.y;
    const d = hyp(nx, ny) || 1;
    nx /= d; ny /= d;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= 1.35 * vn * nx; b.vy -= 1.35 * vn * ny;
      b.vx *= 0.6; b.vy *= 0.6;
      b.passTo = -1; b.offs = null;
      b.lastTeam = q.team; b.lastTouch = q.idx; b.age = 0;
      if (PASSY[b.kind]) b.kind = null;
      b.noPick = q.idx; b.noPickT = 0.25;
      s.events.push({ type: 'block' });
    }
    b.x = q.x + nx * (PR + BR + 2.5); b.y = q.y + ny * (PR + BR + 2.5);
  }

  function ownedBall(s, dt) {
    const b = s.ball, o = s.players[b.owner];
    const tx = o.x + Math.cos(o.a) * (PR + BR + 1.5), ty = o.y + Math.sin(o.a) * (PR + BR + 1.5);
    const k = Math.min(1, 22 * dt);
    b.x += (tx - b.x) * k; b.y += (ty - b.y) * k;
    b.vx = o.vx; b.vy = o.vy; b.z = 0; b.vz = 0;
    if (b.protect > 0) return;
    for (const q of s.tp[1 - o.team]) {
      if (q.stun > 0 || q.state !== 'ok') continue;
      const d = hyp(q.x - b.x, q.y - b.y);
      if (q.gk) {
        // A keeper who gets down at a forward's feet inside the area usually comes up with the ball.
        if (d < PR + BR + 6 && inBox(s, q.team, q.x, q.y) && !o.gk) {
          if (rnd(s) < 0.7) { gain(s, q); b.held = true; b.protect = 1; q.gkWait = 0.9 + rnd(s); o.stun = 0.4; ev(s, 'save', { team: q.team, name: q.name, held: true, feet: true }); }
          else b.protect = 0.3;
          return;
        }
        continue;
      }
      if (o.gk && b.held) continue;
      if (d > PR + BR + 3 || q.tackleCd > 0) continue;
      tryTackle(s, q, o, 'touch');
      return;
    }
  }

  // ---------- out of play and goals ----------
  function defendingAt(s, end) { return (s.dirs[0] > 0) === (end === 0) ? 0 : 1; } // whose goal is at x = 0 (end 0) or x = PL (end 1)

  function checkOut(s) {
    const b = s.ball;
    if (b.x < -BR || b.x > PL + BR) {
      const end = b.x < 0 ? 0 : 1, def = defendingAt(s, end), att = 1 - def;
      if (b.owner >= 0) { const o = s.players[b.owner]; b.vx = o.vx; b.vy = o.vy; b.owner = -1; }
      if (Math.abs(b.y - CY) < GH && b.z < BAR) { goal(s, att); return true; }
      if (b.shot && b.shot.team === att && !b.shot.saved) ev(s, 'miss', { team: att, name: s.players[b.shot.by].name });
      s.wasted += 0.4;
      if (b.lastTeam === def) {
        s.stats[att].corners += 1;
        setRestart(s, 'corner', att, end ? PL - 4 : 4, b.y > CY ? PW - 4 : 4);
      } else {
        setRestart(s, 'goalkick', def, end ? PL - SIX_D : SIX_D, CY + (b.y > CY ? 55 : -55));
      }
      return true;
    }
    if (b.y < -BR || b.y > PW + BR) {
      const to = b.lastTeam === 0 ? 1 : 0;
      b.owner = -1;
      s.wasted += 0.3;
      setRestart(s, 'throwin', to, clamp(b.x, 8, PL - 8), b.y < 0 ? 0 : PW);
      return true;
    }
    return false;
  }

  function goal(s, team) {
    const b = s.ball;
    let who = b.lastTouch >= 0 ? s.players[b.lastTouch] : null, og = false;
    if (who && who.team !== team) {
      if (b.shot && b.shot.team === team) who = s.players[b.shot.by]; else og = true;
    }
    if (b.shot && b.shot.team === team && !b.shot.on && !b.shot.saved) s.stats[team].onTarget += 1; // a deflected one
    s.score[team] += 1;
    const g = { team, name: who ? who.name : '', og, min: minuteOf(s), period: s.period };
    s.goals.push(g);
    s.scorer = team;
    s.phase = 'goal'; s.timer = 3.4;
    s.wasted += 1.5;
    s.teams.forEach((T) => { T.charge = null; T.buf = null; });
    b.shot = null; b.offs = null; b.passTo = -1;
    s.events.push(Object.assign({ type: 'goal' }, g));
  }

  // ---------- computer players ----------
  function bestPass(s, p, allowBack) {
    const t = p.team, L = s.teams[t].L, pu = toU(s, t, p.x);
    const line = offsideLine(s, t) + 0.006;
    let best = null, bs = -1e9;
    for (const m of s.tp[t]) {
      if (m === p) continue;
      if (m.gk && !(allowBack && pu < 0.3)) continue;
      const d = hyp(m.x - p.x, m.y - p.y);
      if (d < 40 || d > 340) continue;
      const mu = toU(s, t, m.x);
      if (mu > line && rnd(s) < L.vision) continue; // would be flagged
      if (laneMin(s, t, p.x, p.y, m.x, m.y, false) < 11 + d * 0.03) continue;
      const open = nearestOpp(s, t, m.x, m.y).d;
      if (open < 20) continue;
      const prog = mu - pu;
      if (prog < (allowBack ? -0.4 : -0.14)) continue;
      const sc = prog * 260 + Math.min(open, 90) * 0.6 - d * 0.05 + (m.role === 'FW' ? 8 : 0) - (m.gk ? 40 : 0);
      if (sc > bs) { bs = sc; best = { m, prog }; }
    }
    return best;
  }

  function bestThrough(s, p) {
    const t = p.team, d = s.dirs[t], pu = toU(s, t, p.x);
    const line = offsideLine(s, t) + 0.006;
    const gk = s.tp[1 - t].find((o) => o.gk);
    let best = null, bs = -1e9;
    for (const m of s.tp[t]) {
      if (m === p || m.gk || m.role === 'DF') continue;
      const mu = toU(s, t, m.x);
      if (mu < pu + 0.03 || mu > line) continue;
      const lead = 70 + rnd(s) * 60;
      const x = m.x + d * lead, y = m.y + (CY - m.y) * 0.15;
      if (toU(s, t, x) > 0.95) continue;
      const dd = hyp(x - p.x, y - p.y);
      if (dd < 70 || dd > 340) continue;
      if (laneMin(s, t, p.x, p.y, x, y, true) < 12) continue;
      const md = hyp(m.x - x, m.y - y);
      let beaten = false;
      for (const o of s.tp[1 - t]) {
        const od = hyp(o.x - x, o.y - y);
        if (od < md + (o.gk ? 15 : 8)) { beaten = true; break; }
      }
      if (beaten) continue;
      const sc = toU(s, t, x) * 100 - Math.abs(y - CY) * 0.08 + (gk ? Math.min(hyp(gk.x - x, gk.y - y), 150) * 0.1 : 0);
      if (sc > bs) { bs = sc; best = { m, x, y }; }
    }
    return best;
  }

  function boxTarget(s, p) {
    const t = p.team;
    let best = null, bs = -1e9;
    const sx = fromU(s, t, 1 - 85 / PL);
    for (const m of s.tp[t]) {
      if (m === p || m.gk || !inBox(s, 1 - t, m.x, m.y) || Math.abs(m.y - CY) > 150) continue;
      const sc = Math.min(nearestOpp(s, t, m.x, m.y).d, 40) - hyp(m.x - sx, m.y - CY) * 0.2 + rnd(s) * 12;
      if (sc > bs) { bs = sc; best = m; }
    }
    return best;
  }

  function carrierAI(s, p, dt) {
    const t = p.team, T = s.teams[t], L = T.L, d = s.dirs[t];
    p.think -= dt;
    if (p.think > 0) { p.mx = p.ax; p.my = p.ay; p.sprint = p.asp; return; }
    p.think = L.react * (0.7 + 0.6 * rnd(s));
    const gx = oppGX(s, t), u = toU(s, t, p.x);
    const dg = hyp(gx - p.x, CY - p.y);
    const near = nearestOpp(s, t, p.x, p.y);
    const pressed = near.d < 30;
    const ment = T.mentality;
    if (p.holdT > 0.12) {
      // Shoot when the goal is in range and wide enough from here.
      const range = 150 + p.e.sho * 1.4 + ment * 15;
      const adx = Math.abs(gx - p.x);
      const vis = Math.abs(Math.atan2(CY + GH - p.y, adx) - Math.atan2(CY - GH - p.y, adx));
      if (dg < range && vis > 0.17) {
        const want = dg < 125 ? 1 : (0.2 + 0.5 * (1 - dg / range)) * s.pace;
        if (rnd(s) < want) {
          const gk = s.tp[1 - t].find((o) => o.gk);
          const far = !gk || Math.abs(gk.y - CY) < 5 ? (rnd(s) < 0.5 ? -1 : 1) : gk.y > CY ? -1 : 1;
          const ty = CY + far * (GH - 9);
          if (dg < 90 || laneMin(s, t, p.x, p.y, gx, ty, true) > 6) {
            shoot(s, p, gx, ty, clamp(0.45 + dg / 480 + rnd(s) * 0.2, 0.4, 0.92), L.err);
            return;
          }
        }
      }
      // Out wide and high up the pitch: put it in the mixer.
      if (u > 0.74 && Math.abs(p.y - CY) > 150 && rnd(s) < 0.45) {
        const m = boxTarget(s, p);
        if (m) { doLob(s, p, m.x + m.vx * 0.5, m.y + m.vy * 0.5, 'cross', m.idx); return; }
      }
      if (rnd(s) < L.vision * (0.3 + ment * 0.12) * s.pace) {
        const th = bestThrough(s, p);
        if (th) { doThrough(s, p, th.m, th.x, th.y); return; }
      }
      const best = bestPass(s, p, pressed);
      if (best) {
        if ((pressed && best.prog > -0.3) || (best.prog > 0.05 && rnd(s) < 0.28 + L.vision * 0.25) || p.holdT > 2.6 + rnd(s) * 1.6) {
          doPass(s, p, best.m);
          return;
        }
      }
      if (near.d < 40 && u < 0.3 && rnd(s) < 0.3 - ment * 0.08) {
        const wing = p.y > CY ? 1 : -1;
        doLob(s, p, fromU(s, t, u + 0.4), CY + wing * (220 + rnd(s) * 140), 'clear', -1);
        return;
      }
      if (pressed && u < 0.36 - ment * 0.04) {
        // Hemmed in near our own goal with nobody free: get rid of it up the nearer wing.
        const wing = p.y > CY ? 1 : -1;
        doLob(s, p, fromU(s, t, Math.min(0.9, u + 0.42)), CY + wing * (150 + rnd(s) * 120), 'clear', -1);
        return;
      }
      if (p.holdT > 6 && near.d < 60) { const any = bestPass(s, p, true); if (any) { doPass(s, p, any.m); return; } }
    }
    // Dribble: goalwards, staying wide until the last quarter, sliding round anyone in the way.
    let tx, ty;
    if (u > 0.9) { tx = gx - d * 70; ty = CY; } else if (u > 0.72) { tx = gx - d * 30; ty = CY + (p.y - CY) * 0.2; } else { tx = p.x + d * 140; ty = p.y + (CY - p.y) * 0.12; }
    let vx = tx - p.x, vy = ty - p.y;
    const vl = hyp(vx, vy) || 1;
    vx /= vl; vy /= vl;
    let sx = vx, sy = vy;
    for (const o of s.tp[1 - t]) {
      const ox = o.x - p.x, oy = o.y - p.y, od = hyp(ox, oy);
      if (od > 62 || od < 0.01) continue;
      if ((ox * vx + oy * vy) / od < -0.2) continue; // already behind us
      const w = 1 - od / 62;
      let sign = Math.sign(-vy * -ox + vx * -oy);
      if (!sign) sign = p.y > CY ? -1 : 1;
      sx += -vy * sign * w * 1.3 - (ox / od) * w * 0.3;
      sy += vx * sign * w * 1.3 - (oy / od) * w * 0.3;
    }
    if (p.y < 26) sy += 0.8;
    if (p.y > PW - 26) sy -= 0.8;
    if (p.x < 20) sx += 0.8;
    if (p.x > PL - 20) sx -= 0.8;
    const sl = hyp(sx, sy) || 1;
    p.ax = p.mx = sx / sl; p.ay = p.my = sy / sl;
    p.asp = p.sprint = near.d > 45 && p.energy > 0.2;
  }

  function distribute(s, p) {
    const t = p.team, d = s.dirs[t];
    let best = null, bs = -1e9;
    for (const m of s.tp[t]) {
      if (m.gk) continue;
      const dd = hyp(m.x - p.x, m.y - p.y);
      if (dd < 50 || dd > 330) continue;
      if (laneMin(s, t, p.x, p.y, m.x, m.y, false) < 16) continue;
      const open = nearestOpp(s, t, m.x, m.y).d;
      if (open < 55) continue;
      const sc = Math.min(open, 120) * 0.6 + toU(s, t, m.x) * 80 - dd * 0.05;
      if (sc > bs) { bs = sc; best = m; }
    }
    if (best && rnd(s) < 0.72) { doPass(s, p, best, 0.6); return; }
    const fw = s.tp[t].filter((m) => !m.gk).sort((a, b) => toU(s, t, b.x) - toU(s, t, a.x))[Math.floor(rnd(s) * 3)];
    if (fw) doLob(s, p, fw.x - d * 20, fw.y, 'lob', fw.idx); else kick(s, p, d, 0, 300, 150, 'clear');
  }

  function keeperAI(s, p, dt) {
    const b = s.ball, t = p.team, d = s.dirs[t], gx = ownGX(s, t);
    p.boost = 1; p.diving = false; p.sprint = false;
    if (b.owner === p.idx) {
      p.mx = p.my = 0;
      if (b.held) p.a = d > 0 ? 0 : Math.PI;
      if (s.phase === 'play' && p.holdT > (b.held ? p.gkWait : 0.3)) distribute(s, p);
      return;
    }
    const owner = b.owner >= 0 ? s.players[b.owner] : null;
    const bd = hyp(b.x - p.x, b.y - p.y);
    const ballIn = inBox(s, t, b.x, b.y);
    if (!owner) {
      if (b.pen && b.age < 0.6) {
        // A penalty: no time to react, so pick a side and go.
        p.boost = 1.5; p.diving = true; p.sprint = true;
        moveTo(p, p.x, CY + b.pen * 24, 3);
        return;
      }
      if (b.vx * -d > 80 && b.age > p.gkReact) {
        const tx = (p.x - b.x) / b.vx;
        if (tx > 0 && tx < 1.5) {
          const yc = b.y + b.vy * tx, zc = b.z + b.vz * tx - 0.5 * G * tx * tx;
          if (Math.abs(yc - CY) < GH + 25 && zc < 32) {
            p.boost = 1.5; p.diving = Math.abs(yc - p.y) > 12; p.sprint = true;
            moveTo(p, p.x, clamp(yc, CY - GH - 8, CY + GH + 8), 3);
            return;
          }
        }
      }
      if (ballIn && bd < 120 && b.lastTeam !== t || (ballIn && bd < 60)) {
        const it = intercept(s, p);
        if (it.t < 2 && nearestOpp(s, t, it.x, it.y).d > hyp(it.x - p.x, it.y - p.y) * 0.8 - 8 && inBox(s, t, it.x, it.y)) {
          p.sprint = true;
          moveTo(p, it.x, it.y, 3);
          return;
        }
      }
    } else if (owner.team !== t && ballIn && bd < 90) {
      let cover = false;
      for (const m of s.tp[t]) if (!m.gk && hyp(m.x - b.x, m.y - b.y) < bd * 0.6) { cover = true; break; }
      if (!cover || bd < 34) { p.sprint = true; moveTo(p, b.x + owner.vx * 0.15, b.y + owner.vy * 0.15, 3); return; }
    }
    // Otherwise stand on the line between the ball and the middle of the goal, further out as it nears.
    const dx = b.x - gx, dy = b.y - CY, dist = hyp(dx, dy) || 1;
    const R = 14 + 40 * clamp(1 - dist / 420, 0, 1);
    moveTo(p, gx + d * Math.max(8, Math.abs(dx / dist) * R), clamp(CY + (dy / dist) * R, CY - GH + 2, CY + GH - 2), 10);
  }

  // Works out what every outfield player of a side should be doing; refreshed a few times a second.
  function assignJobs(s, t) {
    const b = s.ball, T = s.teams[t], d = s.dirs[t];
    const owner = b.owner >= 0 ? s.players[b.owner] : null;
    const has = owner ? owner.team === t : s.poss === t;
    const ctrl = T.human ? s.ctrl[t] : -1;
    const ref = owner ? owner : traj(s)[7];
    const list = s.tp[t];
    const line = offsideLine(s, t);
    const cu = toU(s, t, ref.x);
    for (const p of list) {
      if (p.gk) continue;
      const a = anchor(s, p, has, ref.x, ref.y);
      let u = toU(s, t, a.x), y = a.y;
      if (has) {
        if ((p.role === 'FW' || (p.role === 'MF' && p.su > 0.52)) && cu > 0.3) {
          u = Math.max(u, Math.min(line - 0.012, cu + 0.32));
          if (u > 0.82) y = CY + (y - CY) * 0.62;
        }
        if (line > cu && u > line - 0.008 && !p.sloppy) u = line - 0.008;
        u = clamp(u, 0.05, 0.95);
      }
      p.tx = clamp(fromU(s, t, u), 10, PL - 10); p.ty = clamp(y, 10, PW - 10);
      p.job = 'shape';
      if (rnd(s) < 0.03) p.sloppy = rnd(s) < 0.3 * (1.15 - T.L.vision);
    }
    if (!owner) {
      // Loose ball: the player who can get there first goes, and so does whoever it was meant for.
      let best = null, bt = 1e9;
      for (const p of list) {
        if (p.gk || p.stun > 0.2 || p.state !== 'ok') continue;
        const it = intercept(s, p);
        if (it.t < bt) { bt = it.t; best = p; }
      }
      if (best) best.job = 'chase';
      if (b.passTo >= 0) { const m = s.players[b.passTo]; if (m.team === t && !m.gk && !m.off) m.job = 'chase'; }
      return;
    }
    if (has) {
      if (owner.gk) {
        // Give the keeper somebody to throw it to.
        for (const p of list) if (p.role === 'DF') { p.tx = fromU(s, t, 0.2 + p.su * 0.3); p.ty = p.sv < 0.5 ? p.sv * PW * 0.7 : PW - (1 - p.sv) * PW * 0.7; }
        return;
      }
      // Two team-mates offer themselves near the carrier, in whichever pockets are emptiest.
      const near = list.filter((p) => !p.gk && p !== owner && p.idx !== ctrl && !(p.role === 'FW' && toU(s, t, p.x) > cu + 0.08))
        .sort((p, q) => hyp(p.x - owner.x, p.y - owner.y) - hyp(q.x - owner.x, q.y - owner.y)).slice(0, 2);
      let taken = null;
      for (const p of near) {
        let bs = -1e9, bx = p.tx, by = p.ty;
        for (const ang of [0.6, -0.6, 1.4, -1.4, 2.3, -2.3]) {
          const fa = Math.atan2(0, d) + ang;
          const x = owner.x + Math.cos(fa) * 100, y = owner.y + Math.sin(fa) * 100;
          if (x < 15 || x > PL - 15 || y < 15 || y > PW - 15) continue;
          if (taken && hyp(taken.x - x, taken.y - y) < 70) continue;
          if (toU(s, t, x) > line - 0.008 && line > cu) continue;
          let sc = Math.min(nearestOpp(s, t, x, y).d, 70) + Math.cos(ang) * 22 - hyp(p.x - x, p.y - y) * 0.2 - hyp(p.tx - x, p.ty - y) * 0.1;
          if (laneMin(s, t, owner.x, owner.y, x, y, false) < 14) sc -= 40;
          if (sc > bs) { bs = sc; bx = x; by = y; }
        }
        p.tx = bx; p.ty = by; p.job = 'support';
        taken = { x: bx, y: by };
      }
      return;
    }
    // Defending.
    const bu = toU(s, t, b.x);
    const engage = [0.5, 0.68, 1.1][T.press];
    const cands = list.filter((p) => !p.gk && p.idx !== ctrl && p.state === 'ok' && p.stun <= 0.2)
      .sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y));
    const keeperHas = owner.gk && b.held;
    let first = 'press';
    if (keeperHas) first = 'contain';
    else if (T.human) first = T.callPress || ctrl < 0 || hyp(s.players[ctrl].x - b.x, s.players[ctrl].y - b.y) > 130 ? 'press' : 'contain';
    else if (bu > engage && cands[0] && hyp(cands[0].x - b.x, cands[0].y - b.y) > 70) first = 'contain';
    if (cands[0]) cands[0].job = first;
    if (cands[1] && !keeperHas && !T.human) {
      if ((T.press === 2 && bu < 0.62) || (T.press === 1 && bu < 0.36) || bu < 0.24) cands[1].job = 'press';
      else cands[1].job = 'contain';
    }
    // Markers: each defender picks up the most dangerous unmarked attacker near their patch.
    const marked = new Set();
    for (const p of list) {
      if (p.gk || p.job !== 'shape' || p.idx === ctrl || !(p.role === 'DF' || (p.role === 'MF' && p.su < 0.42))) continue;
      let pick = null, bs = 1e9;
      for (const o of s.tp[1 - t]) {
        if (o.gk || o === owner || marked.has(o.idx)) continue;
        const ou = toU(s, t, o.x);
        if (hyp(o.x - p.tx, o.y - p.ty) > 105 || ou > toU(s, t, p.tx) + 0.13) continue;
        if (ou < bs) { bs = ou; pick = o; }
      }
      if (!pick) continue;
      marked.add(pick.idx);
      const gx = ownGX(s, t), gd = hyp(gx - pick.x, CY - pick.y) || 1;
      const mx = pick.x + (gx - pick.x) / gd * 15, my = pick.y + (CY - pick.y) / gd * 15;
      p.tx = p.tx * 0.35 + mx * 0.65; p.ty = p.ty * 0.35 + my * 0.65;
      p.job = 'mark';
    }
  }

  function teamAI(s, t, dt) {
    const b = s.ball, T = s.teams[t], L = T.L;
    const owner = b.owner >= 0 ? s.players[b.owner] : null;
    T.aiT -= dt;
    if (T.aiT <= 0) { T.aiT = 0.16; assignJobs(s, t); }
    const ctrl = T.human ? s.ctrl[t] : -1;
    const gx = ownGX(s, t);
    for (const p of s.tp[t]) {
      if (p.state !== 'ok') continue;
      if (p.gk) { if (p.idx !== ctrl || b.owner !== p.idx) keeperAI(s, p, dt); continue; }
      if (p.idx === ctrl) continue; // steered by a person
      if (b.owner === p.idx) { carrierAI(s, p, dt); continue; }
      p.boost = 1;
      if (p.job === 'chase' && !owner) {
        const it = intercept(s, p);
        moveTo(p, it.x, it.y, 3);
        p.sprint = true;
        continue;
      }
      if ((p.job === 'press' || p.job === 'contain') && owner && owner.team !== t) {
        const gd = hyp(gx - b.x, CY - b.y) || 1;
        const ux = (gx - b.x) / gd, uy = (CY - b.y) / gd;
        if (p.job === 'contain') {
          const R = owner.gk ? 90 : 58;
          const dd = moveTo(p, b.x + ux * R, b.y + uy * R, 14);
          p.sprint = dd > 60;
          continue;
        }
        const dd = moveTo(p, b.x + owner.vx * 0.22 + ux * 7, b.y + owner.vy * 0.22 + uy * 7, 3);
        p.sprint = dd > 22 && p.energy > 0.12;
        const bd = hyp(b.x - p.x, b.y - p.y);
        if (p.tackleCd <= 0 && b.protect <= 0 && !(owner.gk && b.held)) {
          if (bd < 17) { if (rnd(s) < L.tackle * dt * 7) startLunge(s, p, b.x - p.x, b.y - p.y); }
          else if (bd < 38 && bd > 19 && toU(s, t, b.x) < 0.45 && rnd(s) < dt * 0.6 * (1.3 - L.tackle * 0.5)) {
            // Last-ditch: a slide from wherever we are.
            startSlide(s, p, b.x + owner.vx * 0.2 - p.x, b.y + owner.vy * 0.2 - p.y);
          }
        }
        continue;
      }
      const dd = moveTo(p, p.tx, p.ty, 16);
      p.sprint = dd > 75 && p.energy > 0.3;
    }
  }

  // Which outfield player a person is "on": the carrier, the receiver of a pass, else the nearest
  // to the ball, with some stickiness so it doesn't flicker between two equally close players.
  function updateControl(s, t, dt) {
    const T = s.teams[t], b = s.ball;
    T.switchCd -= dt; T.lockT -= dt;
    const owner = b.owner >= 0 ? s.players[b.owner] : null;
    let cur = s.ctrl[t] >= 0 ? s.players[s.ctrl[t]] : null;
    const valid = cur && !cur.off && !cur.gk && cur.team === t;
    if (owner && owner.team === t && !owner.gk) { s.ctrl[t] = owner.idx; return; }
    if (!owner && b.passTo >= 0) { const m = s.players[b.passTo]; if (m.team === t && !m.gk && !m.off) { s.ctrl[t] = m.idx; return; } }
    if (valid && T.lockT > 0) return;
    const pt = owner ? b : traj(s)[6];
    let best = null, bd = 1e9;
    for (const p of s.tp[t]) {
      if (p.gk) continue;
      const d = hyp(p.x - pt.x, p.y - pt.y) + (p.stun > 0 || p.state !== 'ok' ? 40 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    if (!valid) { s.ctrl[t] = best.idx; return; }
    const cd = hyp(cur.x - pt.x, cur.y - pt.y) + (cur.stun > 0 || cur.state !== 'ok' ? 40 : 0);
    if (best !== cur && bd + 45 < cd && T.switchCd <= 0) { s.ctrl[t] = best.idx; T.switchCd = 0.5; }
  }

  function manualSwitch(s, t) {
    const T = s.teams[t], b = s.ball, cur = s.ctrl[t], gx = ownGX(s, t);
    let best = null, bs = 1e9;
    for (const p of s.tp[t]) {
      if (p.gk || p.idx === cur) continue;
      let sc = hyp(p.x - b.x, p.y - b.y);
      if (Math.abs(p.x - gx) < Math.abs(b.x - gx)) sc -= 30; // goal side of the ball is more useful
      if (p.state !== 'ok') sc += 60;
      if (sc < bs) { bs = sc; best = p; }
    }
    if (best) { s.ctrl[t] = best.idx; T.lockT = 1.6; T.switchCd = 0.5; }
  }

  // ---------- a person's controlled player ----------
  const NONE = {};
  function remember(T, inp) {
    inp = inp || NONE;
    const pv = T.prev;
    pv.pass = !!inp.pass; pv.through = !!inp.through; pv.lob = !!inp.lob; pv.shoot = !!inp.shoot;
  }

  function coneMate(s, p, fx, fy, maxAng, minD, maxD, score) {
    let best = null, bs = 1e9;
    for (const m of s.tp[p.team]) {
      if (m === p) continue;
      const dx = m.x - p.x, dy = m.y - p.y, d = hyp(dx, dy);
      if (d < minD || d > maxD) continue;
      const ang = Math.acos(clamp((dx * fx + dy * fy) / d, -1, 1));
      if (ang > maxAng) continue;
      const sc = score(m, ang, d);
      if (sc < bs) { bs = sc; best = m; }
    }
    return best;
  }

  function humanKick(s, p, kind, fx, fy, f) {
    const t = p.team, d = s.dirs[t], gx = oppGX(s, t);
    const rs = s.phase === 'restart' ? s.rs : null;
    if (rs && rs.type === 'penalty') {
      // Any button takes it: the stick picks the side, the hold picks the power.
      const side = Math.abs(fy) > 0.25 ? Math.sign(fy) * Math.min(1, Math.abs(fy) * 1.3) : 0;
      shoot(s, p, gx, CY + side * (GH - 7), clamp(f == null ? 0.5 : 0.35 + f * 0.65, 0.3, 1), 0.7);
      return;
    }
    if (kind === 'pass') {
      const pick = (q, ang, dd) => ang + dd / 700 + (q.gk ? 0.5 : 0);
      // At a set piece there is always somebody to give it to, even straight behind.
      const m = coneMate(s, p, fx, fy, 0.95, 28, 420, pick) || (rs ? coneMate(s, p, fx, fy, 3.2, 20, 300, pick) : null);
      if (m) doPass(s, p, m, 0.6); else kick(s, p, fx, fy, 270, 0, 'pass');
      return;
    }
    if (kind === 'through') {
      const m = coneMate(s, p, fx, fy, 0.85, 40, 400, (q, ang, dd) => ang + dd / 900 - (toU(s, t, q.x) - toU(s, t, p.x)) * 0.8 + (q.gk ? 2 : 0));
      if (m) {
        const lead = 55 + Math.min(60, hyp(m.vx, m.vy) * 0.7);
        const x = clamp(m.x + m.vx * 0.5 + d * lead * 0.7 + fx * lead * 0.5, 12, PL - 12), y = clamp(m.y + m.vy * 0.5 + fy * lead * 0.5, 12, PW - 12);
        doThrough(s, p, m, x, y);
      } else kick(s, p, fx, fy, 320, 0, 'through');
      return;
    }
    if (kind === 'lob') {
      const u = toU(s, t, p.x);
      if (u > 0.68 && Math.abs(p.y - CY) > 120 && !rs || (rs && rs.type === 'corner')) {
        const m = boxTarget(s, p);
        if (m) { doLob(s, p, m.x + m.vx * 0.5, m.y + m.vy * 0.5, 'cross', m.idx); return; }
      }
      const D = 140 + f * 340;
      const m = coneMate(s, p, fx, fy, 0.6, 90, 520, (q, ang, dd) => ang * 300 + Math.abs(dd - D) + (q.gk ? 300 : 0));
      if (m && Math.abs(hyp(m.x - p.x, m.y - p.y) - D) < 150) doLob(s, p, m.x + m.vx * 0.6, m.y + m.vy * 0.6, 'lob', m.idx);
      else doLob(s, p, p.x + fx * D, p.y + fy * D, 'lob', -1);
      return;
    }
    // A shot. If it is roughly goalwards, tidy the aim into the goal mouth.
    if (fx * d > 0.2 && Math.abs(gx - p.x) < 460) {
      const yi = p.y + (fy / fx) * (gx - p.x);
      if (Math.abs(yi - CY) < GH + 90) {
        shoot(s, p, gx, clamp(yi, CY - GH + 7, CY + GH - 7), f, 1);
        return;
      }
    }
    shoot(s, p, p.x + fx * 300, p.y + fy * 300, f, 1);
  }

  function humanControl(s, t, inp, dt) {
    inp = inp || NONE;
    const T = s.teams[t], b = s.ball, pv = T.prev;
    const p = s.players[s.ctrl[t]];
    const restart = s.phase === 'restart';
    const press = (k) => !!inp[k] && !pv[k];
    if (!p || p.off) { remember(T, inp); return; }
    let ix = inp.x || 0, iy = inp.y || 0;
    const im = hyp(ix, iy);
    if (im > 1) { ix /= im; iy /= im; }
    if (T.buf && (T.buf.t -= dt) <= 0) T.buf = null;
    if (p.state !== 'ok') { remember(T, inp); T.charge = null; return; }
    if (restart) {
      p.mx = p.my = 0;
      if (im > 0.3 && s.rs.type !== 'penalty') p.a = Math.atan2(iy, ix);
    } else {
      p.sprint = !!inp.sprint;
      p.boost = 1;
      if (im > 0.18) { p.mx = ix; p.my = iy; } else {
        p.mx = p.my = 0;
        // Hands off the stick while a pass comes your way: step onto it automatically.
        if (b.owner < 0 && b.passTo === p.idx) { const it = intercept(s, p); moveTo(p, it.x, it.y, 3); }
      }
    }
    const own = b.owner === p.idx;
    let fx = Math.cos(p.a), fy = Math.sin(p.a);
    if (im > 0.3) { fx = ix / im; fy = iy / im; }
    if (!own) {
      T.charge = null;
      const coming = b.owner < 0 && (b.passTo === p.idx || hyp(b.x - p.x, b.y - p.y) < 42);
      if (press('pass')) { if (coming) T.buf = { k: 'pass', t: 0.4 }; else manualSwitch(s, t); }
      if (press('through') && coming) T.buf = { k: 'through', t: 0.4 };
      if (press('shoot')) { if (b.owner < 0 && hyp(b.x - p.x, b.y - p.y) < 30) T.buf = { k: 'shoot', t: 0.35 }; else startLunge(s, p, ix, iy); }
      if (press('lob')) startSlide(s, p, im > 0.3 ? ix : 0, im > 0.3 ? iy : 0);
      T.callPress = !!inp.through;
    } else if (!(p.gk && b.held && !restart)) {
      T.callPress = false;
      if (T.buf) {
        const k = T.buf.k;
        T.buf = null;
        humanKick(s, p, k, fx, fy, 0.6);
      } else if (press('pass')) humanKick(s, p, 'pass', fx, fy, 0);
      else if (press('through')) humanKick(s, p, 'through', fx, fy, 0);
      else if (!T.charge) {
        if (press('shoot')) T.charge = { k: 'shoot', t: 0 };
        else if (press('lob')) T.charge = { k: 'lob', t: 0 };
      } else {
        T.charge.t += dt;
        if (!inp[T.charge.k] || T.charge.t >= 1) {
          const c = T.charge;
          T.charge = null;
          humanKick(s, p, c.k, fx, fy, clamp((c.t - 0.08) / 0.8, 0, 1));
        }
      }
    }
    remember(T, inp);
  }

  // ---------- physics ----------
  function movePlayers(s, dt, frozen) {
    const b = s.ball;
    const tire = 180 / s.halfLen; // shorter matches tire players just as much per "minute"
    for (const p of s.act) {
      if (p.stun > 0) p.stun -= dt;
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.kickT > 0) p.kickT -= dt;
      if (frozen) { p.mx = p.my = 0; p.sprint = false; }
      let top = topSpeed(p);
      if (p.state === 'slide') {
        const k = 1 - 1.7 * dt;
        p.sx *= k; p.sy *= k;
        p.vx = p.sx; p.vy = p.sy;
        if ((p.stateT -= dt) <= 0) { p.state = 'down'; p.stateT = 0.6; }
      } else if (p.state === 'down') {
        p.vx *= 1 - 8 * dt; p.vy *= 1 - 8 * dt;
        if ((p.stateT -= dt) <= 0) p.state = 'ok';
      } else if (p.state === 'lunge') {
        p.vx = p.sx * top * 1.5; p.vy = p.sy * top * 1.5;
        if ((p.stateT -= dt) <= 0) p.state = 'ok';
      } else {
        const sprinting = p.sprint && p.energy > 0.03;
        let sp = top * (sprinting ? 1 : 0.72) * p.boost;
        if (b.owner === p.idx) sp *= 0.93;
        if (p.stun > 0) sp *= 0.3;
        const k = Math.min(1, 9 * dt);
        p.vx += (p.mx * sp - p.vx) * k;
        p.vy += (p.my * sp - p.vy) * k;
        const v = hyp(p.vx, p.vy);
        if (sprinting && v > 30) p.energy = Math.max(0, p.energy - (0.0105 - 0.00006 * p.e.sta) * tire * dt);
        else p.energy = Math.min(1, p.energy + (v < 25 ? 0.0028 : 0.0007) * tire * dt);
        if (hyp(p.mx, p.my) > 0.15 && !(p.gk && b.owner === p.idx && b.held)) {
          // Turning takes a moment, longer with the ball at your feet.
          let da = Math.atan2(p.my, p.mx) - p.a;
          while (da > Math.PI) da -= 2 * Math.PI;
          while (da < -Math.PI) da += 2 * Math.PI;
          const lim = (b.owner === p.idx ? 8 : 13) * dt;
          p.a += clamp(da, -lim, lim);
        }
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (b.owner === p.idx) p.holdT += dt;
    }
    // Bodies can't overlap.
    const ps = s.act;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], c = ps[j];
        let dx = c.x - a.x, dy = c.y - a.y;
        if (dx > 14 || dx < -14 || dy > 14 || dy < -14) continue;
        let d = hyp(dx, dy);
        const min = 2 * PR - 2;
        if (d >= min) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const push = (min - d) / 2;
        dx /= d; dy /= d;
        a.x -= dx * push; a.y -= dy * push;
        c.x += dx * push; c.y += dy * push;
      }
    }
    for (const p of ps) {
      if (p.gk && b.owner !== p.idx && !(s.so && p.team === s.so.turn)) {
        // Keepers stay around their own goal.
        const gx = ownGX(s, p.team), d = s.dirs[p.team];
        p.x = gx + d * clamp((p.x - gx) * d, 2, BOX_D - 8);
        p.y = clamp(p.y, CY - BOX_H + 8, CY + BOX_H - 8);
      } else {
        p.x = clamp(p.x, -14, PL + 14);
        p.y = clamp(p.y, -14, PW + 14);
      }
    }
  }

  // If the ball has hardly moved for a long while, get it moving again.
  function antiStall(s, dt) {
    const b = s.ball, st = s.stall;
    if (hyp(b.x - st.x, b.y - st.y) > 30) { st.x = b.x; st.y = b.y; st.t = 0; return; }
    st.t += dt;
    if (st.t < 8) return;
    st.t = 0;
    if (b.owner >= 0) {
      const o = s.players[b.owner];
      if (s.teams[o.team].human && o.idx === s.ctrl[o.team]) return; // a person may take their time
      const d = s.dirs[o.team];
      doLob(s, o, clamp(o.x + d * 260, 40, PL - 40), CY + (rnd(s) - 0.5) * 300, 'clear', -1);
    } else {
      const a = Math.atan2(CY - b.y, CX - b.x) + (rnd(s) - 0.5) * 1.2;
      b.vx = Math.cos(a) * 240; b.vy = Math.sin(a) * 240; b.lock = 0.3; b.passTo = -1; b.offs = null;
    }
    s.nudges += 1;
  }

  // ---------- substitutions, formations, tactics ----------
  function substitute(s, t, idx, benchPos) {
    const T = s.teams[t], p = s.players[idx];
    if (!p || p.team !== t || p.off || T.subsLeft <= 0 || benchPos < 0 || benchPos >= T.bench.length) return false;
    const inSq = T.bench[benchPos], outSq = T.squad.indexOf(p.sq);
    T.bench.splice(benchPos, 1);
    T.used.push(outSq);
    T.subsLeft -= 1;
    const out = p.name;
    fit(s, p, T.squad[inSq]);
    p.energy = 1; p.yellow = 0; p.stun = 0; p.state = 'ok';
    ev(s, 'sub', { team: t, name: p.name, out });
    s.wasted += 0.5;
    return true;
  }

  function autoSubs(s) {
    if (s.period < 2 || (s.period === 2 && s.t < s.halfLen * 0.3)) return;
    for (let t = 0; t < 2; t++) {
      const T = s.teams[t];
      if (T.human || T.subsLeft <= 2 || !T.bench.length) continue;
      let tired = null;
      for (const p of s.tp[t]) if (!p.gk && p.energy < 0.42 && (!tired || p.energy < tired.energy)) tired = p;
      if (!tired) continue;
      let best = -1, bs = -1e9;
      T.bench.forEach((sq, i) => {
        const c = T.squad[sq];
        if (c.pos === 'GK') return;
        const sc = roleRating(c, tired.role) - (c.pos === tired.role ? 0 : 9);
        if (sc > bs) { bs = sc; best = i; }
      });
      if (best >= 0) substitute(s, t, tired.idx, best);
    }
  }

  function setFormation(s, t, name) {
    const slots = FORMATIONS[name];
    if (!slots) return false;
    const T = s.teams[t];
    T.formation = name;
    // Outfield players keep their order (defenders first), and take the new slots in that order.
    const out = s.tp[t].filter((p) => !p.gk).sort((a, b) => ROLE_RANK[a.role] - ROLE_RANK[b.role] || a.sv - b.sv);
    const use = slots.slice(1).map((sl, i) => ({ sl, i }));
    // A side down to ten or fewer gives up forwards first, then midfielders.
    while (use.length > out.length) {
      const fw = use.filter((x) => x.sl[0] === 'FW'), mf = use.filter((x) => x.sl[0] === 'MF');
      const drop = fw.length > 1 ? fw[fw.length - 1] : mf.length > 2 ? mf[Math.floor(mf.length / 2)] : use[use.length - 1];
      use.splice(use.indexOf(drop), 1);
    }
    // Within a line, keep players on the side of the pitch they were on.
    const lines = { DF: [], MF: [], FW: [] };
    use.forEach((x) => lines[x.sl[0]].push(x.sl));
    let k = 0;
    for (const role of ['DF', 'MF', 'FW']) {
      const group = out.slice(k, k + lines[role].length).sort((a, b) => a.sv - b.sv);
      const sl = lines[role].slice().sort((a, b) => a[2] - b[2]);
      group.forEach((p, i) => { p.role = role; p.su = sl[i][1]; p.sv = sl[i][2]; });
      k += lines[role].length;
    }
    T.aiT = 0;
    return true;
  }

  function swapSlots(s, a, b) {
    const p = s.players[a], q = s.players[b];
    if (!p || !q || p.team !== q.team || p.gk || q.gk || p.off || q.off) return false;
    [p.role, q.role] = [q.role, p.role]; [p.su, q.su] = [q.su, p.su]; [p.sv, q.sv] = [q.sv, p.sv];
    return true;
  }

  function setTactics(s, t, mentality, press) {
    const T = s.teams[t];
    if (mentality != null) T.mentality = clamp(mentality | 0, 0, 2);
    if (press != null) T.press = clamp(press | 0, 0, 2);
  }

  // ---------- periods, shootout ----------
  function endPeriod(s) {
    const level = s.score[0] === s.score[1];
    ev(s, 'whistle', { kind: 'period' });
    if (s.period === 1 || s.period === 3) { s.phase = 'break'; s.timer = s.period === 1 ? 4 : 2.5; ev(s, s.period === 1 ? 'half' : 'ethalf'); return; }
    if (s.period === 2 && level && s.needWinner === 'et') { s.phase = 'break'; s.timer = 4; ev(s, 'extratime'); return; }
    if (level && s.needWinner) { s.phase = 'break'; s.timer = 4; s.toPens = true; ev(s, 'penalties'); return; }
    finish(s);
  }

  function finish(s) {
    s.phase = 'full'; s.over = true;
    s.winner = s.score[0] > s.score[1] ? 0 : s.score[1] > s.score[0] ? 1 : s.so ? s.so.winner : null;
    if (s.so) s.penScore = s.so.score.slice();
    ev(s, 'full', { score: s.score.slice(), pens: s.penScore });
  }

  function nextPeriod(s) {
    if (s.toPens) { s.toPens = false; startShootout(s); return; }
    s.period += 1; s.t = 0; s.limit = 0; s.addMin = 0; s.wasted = 0;
    s.dirs[0] = -s.dirs[0]; s.dirs[1] = -s.dirs[1];
    for (const p of s.act) p.energy = Math.min(1, p.energy + (s.period === 2 ? 0.22 : 0.1));
    ev(s, 'period', { period: s.period });
    setRestart(s, 'kickoff', s.period % 2 === 0 ? 1 - s.kick0 : s.kick0, CX, CY);
  }

  function startShootout(s) {
    s.so = { score: [0, 0], taken: [0, 0], log: [[], []], turn: rnd(s) < 0.5 ? 0 : 1, winner: null,
      order: [0, 1].map((t) => s.tp[t].slice().sort((a, b) => (a.gk ? 1 : 0) - (b.gk ? 1 : 0) || b.e.sho - a.e.sho).map((p) => p.idx)) };
    s.period = 5;
    nextPenalty(s);
  }

  function nextPenalty(s) {
    const so = s.so, t = so.turn;
    // Every kick is taken at the right-hand goal.
    s.dirs[t] = 1; s.dirs[1 - t] = -1;
    const order = so.order[t];
    setRestart(s, 'penalty', t, PL - SPOT, CY, { shootout: true, taker: order[so.taken[t] % order.length] });
  }

  function penaltyResult(s, scored) {
    const so = s.so, t = so.turn, b = s.ball;
    so.log[t].push(scored ? 1 : 0);
    so.taken[t] += 1;
    if (scored) so.score[t] += 1;
    ev(s, 'pen', { team: t, scored, name: b.lastTouch >= 0 && s.players[b.lastTouch].team === t ? s.players[b.lastTouch].name : '' });
    b.shot = null;
    const a = so.score, k = so.taken;
    let w = null;
    if (k[0] <= 5 && k[1] <= 5) {
      if (a[0] > a[1] + (5 - k[1])) w = 0; else if (a[1] > a[0] + (5 - k[0])) w = 1;
    }
    if (w == null && k[0] === k[1] && k[0] >= 5 && a[0] !== a[1]) w = a[0] > a[1] ? 0 : 1;
    so.winner = w;
    so.turn = 1 - t;
    s.phase = 'sowait'; s.timer = 1.5;
  }

  // ---------- one tick ----------
  function clockTick(s, dt) {
    s.t += dt;
    const len = perLen(s);
    if (!s.limit && s.t >= len) {
      const mins = s.period === 1 ? clamp(Math.round(s.wasted * 0.35), 1, 4) : s.period === 2 ? clamp(Math.round(1 + s.wasted * 0.4), 2, 7) : 1;
      s.addMin = mins;
      s.limit = len * (1 + mins / (s.period <= 2 ? 45 : 15));
      ev(s, 'added', { mins });
    }
    if (s.limit && s.t >= s.limit) {
      // Let a promising attack finish (within reason).
      const b = s.ball, u = toU(s, s.poss, b.x);
      if (s.t < s.limit + 6 && u > 0.7) return;
      endPeriod(s);
    }
  }

  function step(s, inputs, dt) {
    dt = dt || STEP;
    s.frame += 1;
    const b = s.ball;
    if (s.phase === 'full') return;
    if (s.phase === 'goal' || s.phase === 'break' || s.phase === 'sowait') {
      s.timer -= dt;
      if (s.phase === 'goal') {
        movePlayers(s, dt, true);
        ballStep(b, dt);
        // The net holds it.
        const end = b.x > CX ? PL : 0;
        b.x = end ? Math.min(b.x, PL + GD - BR) : Math.max(b.x, -GD + BR);
        if (b.x < 0 || b.x > PL) { b.y = clamp(b.y, CY - GH + BR, CY + GH - BR); b.vx *= 0.9; b.vy *= 0.9; }
      }
      for (let t = 0; t < 2; t++) remember(s.teams[t], inputs && inputs[t]);
      if (s.timer > 0) return;
      if (s.phase === 'goal') setRestart(s, 'kickoff', 1 - s.scorer, CX, CY);
      else if (s.phase === 'break') nextPeriod(s);
      else if (s.so.winner != null) finish(s);
      else nextPenalty(s);
      return;
    }
    if (s.phase === 'restart') { restartStep(s, inputs, dt); return; }
    b.noPickT -= dt; b.protect -= dt; b.lock -= dt; b.age += dt;
    if (s.phase === 'sokick') {
      // A shootout kick in flight: only the keeper may touch it.
      s.timer -= dt;
      const gk = s.tp[1 - s.so.turn].find((p) => p.gk);
      for (const p of s.act) { p.mx = p.my = 0; p.sprint = false; }
      if (gk) keeperAI(s, gk, dt);
      movePlayers(s, dt, false);
      if (b.owner >= 0) { penaltyResult(s, false); return; }
      freeBall(s, dt, true, true);
      if (b.x > PL + BR) { penaltyResult(s, Math.abs(b.y - CY) < GH && b.z < BAR); return; }
      if (b.owner >= 0 || s.timer <= 0 || b.y < 0 || b.y > PW || b.x < CX) penaltyResult(s, false);
      return;
    }
    if (b.passTo >= 0 && (b.passT -= dt) <= 0) b.passTo = -1;
    for (let t = 0; t < 2; t++) if (s.teams[t].human) updateControl(s, t, dt);
    for (let t = 0; t < 2; t++) {
      teamAI(s, t, dt);
      if (s.phase !== 'play') return;
      if (s.teams[t].human) humanControl(s, t, inputs && inputs[t], dt);
      if (s.phase !== 'play') return;
    }
    movePlayers(s, dt, false);
    resolveTackles(s);
    if (s.phase !== 'play') return;
    if (b.owner >= 0) ownedBall(s, dt); else freeBall(s, dt, true, false);
    if (s.phase !== 'play') return;
    if (!(b.x === b.x && b.y === b.y && b.z === b.z && b.vx === b.vx && b.vy === b.vy)) {
      // Should never happen; if it does, drop the ball in the middle rather than lose the match.
      s.fixes += 1;
      setRestart(s, 'freekick', s.poss, CX, CY);
      return;
    }
    if (checkOut(s)) return;
    antiStall(s, dt);
    s.stats[s.poss].poss += dt;
    clockTick(s, dt);
  }

  const api = {
    createState, step, STEP, pickLineup, substitute, setFormation, swapSlots, setTactics, clockOf, minuteOf, roleRating, inBox, toU, topSpeed,
    FORMATIONS, LEVELS, PL, PW, CX, CY, GH, GD, BAR, BOX_D, BOX_H, SIX_D, SIX_H, SPOT, CIRCLE, PR, BR, POST,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.MatchdaySim = api;
})();
