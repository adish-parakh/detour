// Football: a real-time top-down arcade match, five a side (four outfield players and a keeper).
// The simulation (createState / step) is plain data and maths with no DOM access, so whole
// matches can be played computer-vs-computer in node; the bottom half draws it and reads input.
(() => {
  'use strict';

  // ---------- pitch geometry (logical canvas units) ----------
  const W = 800, H = 500;
  const X0 = 40, X1 = 760, Y0 = 30, Y1 = 470;
  const CX = (X0 + X1) / 2, CY = (Y0 + Y1) / 2;
  const GH = 55;        // half the goal mouth
  const GD = 24;        // goal depth behind the line
  const PR = 11, BR = 5, POST = 3;
  const DRAG = 0.9, ROLL = 28, BOUNCE = 0.62;
  const RUN = 150;      // outfield top speed, px/s
  const STEP = 1 / 120; // fixed simulation step

  const DIR = [1, -1];  // team 0 attacks right, team 1 attacks left
  // Formation slots as [depth 0..1 from own goal line, width 0..1]: back, two midfielders, forward.
  const SLOTS = [null, [0.2, 0.5], [0.42, 0.24], [0.42, 0.76], [0.66, 0.5]];

  const LEVELS = {
    easy: { speed: 0.87, react: 0.42, aim: 34, range: 175, tackle: 0.5, gk: 0.8 },
    normal: { speed: 0.94, react: 0.26, aim: 20, range: 215, tackle: 0.68, gk: 0.94 },
    hard: { speed: 0.99, react: 0.16, aim: 12, range: 235, tackle: 0.8, gk: 1.04 },
  };
  // The computer-run team-mates and keeper of a human side.
  const MATE = { speed: 1, react: 0.2, aim: 16, range: 215, tackle: 0.8, gk: 1 };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ownGoalX = (t) => (t === 0 ? X0 : X1);
  const oppGoalX = (t) => (t === 0 ? X1 : X0);
  const toU = (t, x) => (t === 0 ? (x - X0) / (X1 - X0) : (X1 - x) / (X1 - X0));
  const fromU = (t, u) => (t === 0 ? X0 + u * (X1 - X0) : X1 - u * (X1 - X0));

  function rnd(s) { // mulberry32, kept in the state so a match can be replayed from its seed
    s.seed = (s.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function createState(cfg) {
    const s = {
      seed: (cfg.seed | 0) || 1,
      halfLen: (cfg.length || 3) * 30,
      clock: 0, half: 1, score: [0, 0],
      phase: 'kickoff', timer: 0, scorer: -1,
      teams: [0, 1].map((t) => {
        const c = (cfg.teams && cfg.teams[t]) || {};
        return { human: !!c.human, L: c.human ? MATE : LEVELS[c.level] || LEVELS.normal, hold: 0, was: false, block: false };
      }),
      players: [],
      ball: { x: CX, y: CY, vx: 0, vy: 0, owner: -1, lastTeam: -1, noPick: -1, noPickT: 0, protect: 0, lock: 0, passTo: -1, passT: 0, age: 9 },
      ctrl: [4, 9], switchCd: [0, 0],
      stall: { x: CX, y: CY, t: 0 }, nudges: 0,
      events: [],
    };
    for (let i = 0; i < 10; i++) {
      s.players.push({ idx: i, team: i < 5 ? 0 : 1, k: i % 5, gk: i % 5 === 0, x: 0, y: 0, vx: 0, vy: 0, a: 0, mx: 0, my: 0, boost: 1, stun: 0, holdT: 0, think: 0, ax: 0, ay: 0, kickT: 0 });
    }
    s.clock = s.halfLen;
    setupKickoff(s, 0);
    return s;
  }

  function setupKickoff(s, team) {
    for (const p of s.players) {
      const d = DIR[p.team];
      if (p.gk) { p.x = ownGoalX(p.team) + d * 16; p.y = CY; } else {
        const sl = SLOTS[p.k];
        // Everyone starts in their own half; the side not kicking off stays out of the centre circle.
        let u = sl[0] * 0.6 + 0.04;
        if (p.k === 4 && p.team !== team) u = 0.38;
        p.x = fromU(p.team, u);
        p.y = Y0 + sl[1] * (Y1 - Y0);
      }
      p.vx = p.vy = p.mx = p.my = 0;
      p.a = d > 0 ? 0 : Math.PI;
      p.stun = 0; p.holdT = 0; p.think = 0.3; p.boost = 1; p.kickT = 0;
    }
    const k = s.players[team * 5 + 4];
    k.x = CX - DIR[team] * (PR + BR + 2); k.y = CY;
    const b = s.ball;
    b.x = CX; b.y = CY; b.vx = b.vy = 0;
    b.owner = k.idx; b.lastTeam = team; b.noPick = -1; b.noPickT = 0; b.protect = 0.6; b.lock = 0; b.passTo = -1; b.age = 9;
    s.ctrl[0] = 4; s.ctrl[1] = 9; s.switchCd[0] = s.switchCd[1] = 0;
    s.teams.forEach((T) => { T.hold = 0; T.was = false; T.block = true; });
    s.stall.x = CX; s.stall.y = CY; s.stall.t = 0;
    s.phase = 'kickoff'; s.timer = 1.1;
    s.events.push({ type: 'kickoff', team });
  }

  // ---------- small geometry helpers ----------
  function moveTo(p, tx, ty, slow) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 1.5) { p.mx = p.my = 0; return; }
    const f = Math.min(1, d / (slow || 14));
    p.mx = (dx / d) * f; p.my = (dy / d) * f;
  }

  function nearestOpp(s, team, x, y) {
    let best = null, bd = 1e9;
    for (const o of s.players) {
      if (o.team === team) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < bd) { bd = d; best = o; }
    }
    return { o: best, d: bd };
  }

  // Smallest sideways distance from any opponent to the segment a→b (only those alongside it).
  function laneMin(s, team, ax, ay, bx, by, outfieldOnly) {
    const lx = bx - ax, ly = by - ay, len = Math.hypot(lx, ly) || 1;
    const ux = lx / len, uy = ly / len;
    let min = 1e9;
    for (const o of s.players) {
      if (o.team === team || (outfieldOnly && o.gk)) continue;
      const along = (o.x - ax) * ux + (o.y - ay) * uy;
      if (along < 8 || along > len + 6) continue;
      const side = Math.abs((o.x - ax) * uy - (o.y - ay) * ux);
      if (side < min) min = side;
    }
    return min;
  }

  // Where a rolling ball will be after t seconds (drag only; close enough for running onto it).
  function ballAt(b, t) {
    const f = (1 - Math.exp(-DRAG * t)) / DRAG;
    return { x: clamp(b.x + b.vx * f, X0 + BR, X1 - BR), y: clamp(b.y + b.vy * f, Y0 + BR, Y1 - BR) };
  }

  function intercept(s, p, speed) {
    const b = s.ball;
    let pt = b;
    for (let t = 0; t <= 1.5; t += 0.1) {
      pt = ballAt(b, t);
      if (Math.hypot(pt.x - p.x, pt.y - p.y) <= speed * t + PR) break;
    }
    return pt;
  }

  // ---------- kicking ----------
  function kick(s, p, dx, dy, speed, passTo) {
    const b = s.ball, d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    b.owner = -1;
    b.x = clamp(p.x + dx * (PR + BR + 1), X0 + BR, X1 - BR);
    b.y = clamp(p.y + dy * (PR + BR + 1), Y0 + BR, Y1 - BR);
    b.vx = dx * speed; b.vy = dy * speed;
    b.noPick = p.idx; b.noPickT = 0.3;
    b.lastTeam = p.team;
    b.passTo = passTo == null ? -1 : passTo; b.passT = 1.6;
    b.age = 0;
    p.a = Math.atan2(dy, dx);
    p.kickT = 0.18;
    s.events.push({ type: 'kick', speed });
  }

  function passTo(s, p, m, wobble) {
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    const speed = clamp(d * 0.9 + 200, 260, 540);
    const lead = (d / speed) * 0.85; // aim where the receiver is heading
    let dx = m.x + m.vx * lead - p.x, dy = m.y + m.vy * lead - p.y;
    if (wobble) {
      const a = Math.atan2(dy, dx) + (rnd(s) - 0.5) * wobble;
      dx = Math.cos(a); dy = Math.sin(a);
    }
    kick(s, p, dx, dy, speed, m.idx);
  }

  function bestPass(s, p, allowBack) {
    let best = null, bs = -1e9;
    const pu = toU(p.team, p.x);
    for (const m of s.players) {
      if (m.team !== p.team || m === p || m.gk) continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d < 50 || d > 400) continue;
      if (laneMin(s, p.team, p.x, p.y, m.x, m.y, false) < 20) continue;
      const open = nearestOpp(s, p.team, m.x, m.y).d;
      if (open < 34) continue;
      const prog = toU(p.team, m.x) - pu;
      if (!allowBack && prog < -0.3) continue;
      const sc = prog * 220 + Math.min(open, 120) * 0.5 - d * 0.05;
      if (sc > bs) { bs = sc; best = { m, prog }; }
    }
    return best;
  }

  // ---------- computer players ----------
  function carrierAI(s, p, L, dt) {
    p.think -= dt;
    if (p.think > 0) { p.mx = p.ax; p.my = p.ay; return; }
    p.think = L.react * (0.7 + 0.6 * rnd(s));
    const t = p.team, d = DIR[t], gx = oppGoalX(t);
    const dxg = gx - p.x, dg = Math.hypot(dxg, CY - p.y);
    const near = nearestOpp(s, t, p.x, p.y);

    if (p.holdT > 0.12) {
      // Shoot when the goal is in range, wide enough from here, and the line is clear-ish.
      const adx = Math.abs(dxg);
      const vis = Math.abs(Math.atan2(CY + GH - p.y, adx) - Math.atan2(CY - GH - p.y, adx));
      if (dg < L.range && vis > 0.3) {
        const gk = s.players[(1 - t) * 5];
        const far = Math.abs(gk.y - CY) < 4 ? (rnd(s) < 0.5 ? -1 : 1) : gk.y > CY ? -1 : 1;
        const ty = CY + far * (GH - 13) + (rnd(s) - 0.5) * 2 * L.aim * (0.5 + dg / 250);
        if (dg < 105 || laneMin(s, t, p.x, p.y, gx, ty, true) > 15) {
          kick(s, p, gx - p.x, ty - p.y, 640 + rnd(s) * 110);
          return;
        }
      }
      const pressed = near.d < 44;
      const best = bestPass(s, p, pressed);
      if (best && ((pressed && best.prog > -0.3) || (best.prog > 0.12 && rnd(s) < L.react * 0.9))) {
        passTo(s, p, best.m, L.aim * 0.006);
        return;
      }
      // Cornered deep in our own half with nobody free: hoof it up the emptier wing.
      if (near.d < 30 && toU(t, p.x) < 0.3) {
        const wing = near.o.y > p.y ? -1 : 1;
        kick(s, p, d, wing * 0.55, 520);
        return;
      }
    }

    // Dribble at goal, sliding sideways around anyone in the way and off the touchlines.
    let vx = gx - d * 30 - p.x, vy = CY - p.y;
    const vl = Math.hypot(vx, vy) || 1;
    vx /= vl; vy /= vl;
    let sx = vx, sy = vy;
    for (const o of s.players) {
      if (o.team === t) continue;
      const ox = o.x - p.x, oy = o.y - p.y, od = Math.hypot(ox, oy);
      if (od > 85 || od < 0.01) continue;
      if ((ox * vx + oy * vy) / od < -0.2) continue; // already behind us
      const w = 1 - od / 85;
      let sign = Math.sign(-vy * -ox + vx * -oy);
      if (!sign) sign = p.y > CY ? -1 : 1;
      sx += -vy * sign * w * 1.3 - (ox / od) * w * 0.3;
      sy += vx * sign * w * 1.3 - (oy / od) * w * 0.3;
    }
    if (p.y < Y0 + 34) sy += 0.6;
    if (p.y > Y1 - 34) sy -= 0.6;
    const sl = Math.hypot(sx, sy) || 1;
    p.ax = p.mx = sx / sl; p.ay = p.my = sy / sl;
  }

  function keeperAI(s, p, L, dt) {
    const b = s.ball, t = p.team, d = DIR[t], gx = ownGoalX(t);
    p.boost = 1;
    if (b.owner === p.idx) {
      // Hold it for a moment, then find a free team-mate or boot it clear.
      p.mx = p.my = 0;
      p.a = d > 0 ? 0 : Math.PI;
      if (p.holdT > 0.7) {
        let best = null, bs = -1e9;
        for (const m of s.players) {
          if (m.team !== t || m.gk) continue;
          if (laneMin(s, t, p.x, p.y, m.x, m.y, false) < 22) continue;
          const sc = Math.min(nearestOpp(s, t, m.x, m.y).d, 140) + toU(t, m.x) * 60;
          if (sc > bs) { bs = sc; best = m; }
        }
        if (best && bs > 70) passTo(s, p, best, 0.03);
        else kick(s, p, d, (rnd(s) < 0.5 ? -1 : 1) * (0.35 + rnd(s) * 0.3), 600);
      }
      return;
    }
    const bd = Math.hypot(b.x - p.x, b.y - p.y);
    const inBox = toU(t, b.x) < 0.17 && Math.abs(b.y - CY) < 140;
    const owner = b.owner >= 0 ? s.players[b.owner] : null;
    if (inBox && bd < 85 && ((!owner && nearestOpp(s, t, b.x, b.y).d > bd - 12) || (owner && owner.team !== t && bd < 70))) {
      // Come out and claim a loose ball, or smother a forward who has run too close.
      const pt = owner ? b : intercept(s, p, RUN * L.gk);
      moveTo(p, pt.x, pt.y, 4);
      return;
    }
    if (!owner && b.vx * -d > 120 && b.age > L.react * 0.8) {
      // A shot is on its way: get across to where it will cross our line.
      const tx = (p.x - b.x) / b.vx;
      if (tx > 0 && tx < 1.5) {
        const yc = clamp(b.y + b.vy * tx, CY - GH - 6, CY + GH + 6);
        p.boost = 1.3;
        moveTo(p, p.x, yc, 5);
        return;
      }
    }
    // Otherwise stand on the line between the ball and the middle of the goal, further out as it nears.
    const dx = b.x - gx, dy = b.y - CY, dist = Math.hypot(dx, dy) || 1;
    const R = 22 + 34 * clamp(1 - dist / 320, 0, 1);
    const tx = gx + d * Math.max(10, Math.abs(dx / dist) * R);
    const ty = clamp(CY + (dy / dist) * R, CY - GH - 4, CY + GH + 4);
    moveTo(p, tx, ty, 10);
  }

  function formationSpot(s, p, has, opp) {
    const b = s.ball, t = p.team, sl = SLOTS[p.k];
    const bu = toU(t, b.x), bv = (b.y - Y0) / (Y1 - Y0);
    let u = sl[0] + (bu - 0.5) * 0.6 + (has ? 0.08 : opp ? (s.teams[t].human ? -0.1 : -0.05) : 0);
    const v = clamp(sl[1] + (bv - 0.5) * 0.3, 0.08, 0.92);
    u = clamp(u, 0.1, 0.9);
    if (p.k === 1) u = Math.min(u, 0.6); // the back never strays far upfield
    if (p.k === 4) u = Math.max(u, 0.3);
    return { x: fromU(t, u), y: Y0 + v * (Y1 - Y0) };
  }

  function teamAI(s, t, dt) {
    const b = s.ball, T = s.teams[t], L = T.L;
    const owner = b.owner >= 0 ? s.players[b.owner] : null;
    const has = !!owner && owner.team === t, opp = !!owner && owner.team !== t;
    const ctrl = s.ctrl[t];
    const spots = {};
    let special = -1, sx = 0, sy = 0;
    if (has && !owner.gk) {
      // One supporting run: ahead of the carrier, on the other side of him from the touchline.
      const cu = toU(t, owner.x), cv = (owner.y - Y0) / (Y1 - Y0);
      sx = fromU(t, Math.min(0.88, cu + 0.2));
      sy = Y0 + clamp(cv + (cv < 0.5 ? 0.26 : -0.26), 0.1, 0.9) * (Y1 - Y0);
    } else if (opp) {
      // One covering defender: goal side of the ball.
      sx = b.x + (ownGoalX(t) - b.x) * 0.5;
      sy = b.y + (CY - b.y) * 0.5;
    }
    if ((has && !owner.gk) || opp) {
      let bd = 1e9;
      for (let k = 1; k <= 4; k++) {
        const p = s.players[t * 5 + k];
        if (p.idx === ctrl || p.idx === b.owner) continue;
        const d = Math.hypot(p.x - sx, p.y - sy) + (has && k === 1 ? 120 : 0);
        if (d < bd) { bd = d; special = p.idx; }
      }
    }
    for (let k = 0; k <= 4; k++) {
      const p = s.players[t * 5 + k];
      if (p.gk) { keeperAI(s, p, L, dt); continue; }
      if (T.human && p.idx === ctrl) continue; // steered by a person
      if (b.owner === p.idx) { carrierAI(s, p, L, dt); continue; }
      if (p.idx === ctrl && !has) {
        if (!owner) { const pt = intercept(s, p, RUN * L.speed); moveTo(p, pt.x, pt.y, 4); continue; }
        if (!owner.gk) { moveTo(p, b.x + owner.vx * 0.2, b.y + owner.vy * 0.2, 4); continue; }
      }
      if (p.idx === special) {
        // If the person's own player is nowhere near, the covering defender steps up and presses.
        if (T.human && opp && !owner.gk && Math.hypot(s.players[ctrl].x - b.x, s.players[ctrl].y - b.y) > 80) moveTo(p, b.x + owner.vx * 0.2, b.y + owner.vy * 0.2, 4);
        else moveTo(p, sx, sy, 18);
        continue;
      }
      const sp = spots[k] || formationSpot(s, p, has, opp);
      if (has && p.k === 4 && !owner.gk) {
        const ahead = fromU(t, Math.min(0.9, toU(t, owner.x) + 0.12));
        if ((ahead - sp.x) * DIR[t] > 0) sp.x = ahead;
      }
      moveTo(p, sp.x, sp.y, 18);
    }
  }

  // Which outfield player a side is "on": the carrier, the receiver of a pass, else the nearest
  // to the ball, with some stickiness so it doesn't flicker between two equally close players.
  function updateControl(s, t, dt) {
    const b = s.ball;
    s.switchCd[t] -= dt;
    const owner = b.owner >= 0 ? s.players[b.owner] : null;
    if (owner && owner.team === t) { if (!owner.gk) s.ctrl[t] = owner.idx; return; }
    if (!owner && b.passTo >= 0 && s.players[b.passTo].team === t) { s.ctrl[t] = b.passTo; return; }
    const pt = owner ? b : ballAt(b, 0.3);
    let best = -1, bd = 1e9;
    for (let k = 1; k <= 4; k++) {
      const p = s.players[t * 5 + k];
      const d = Math.hypot(p.x - pt.x, p.y - pt.y) + (p.stun > 0 ? 40 : 0);
      if (d < bd) { bd = d; best = p.idx; }
    }
    const cur = s.players[s.ctrl[t]];
    const cd = Math.hypot(cur.x - pt.x, cur.y - pt.y) + (cur.stun > 0 ? 40 : 0);
    if (best !== cur.idx && bd + 28 < cd && s.switchCd[t] <= 0) { s.ctrl[t] = best; s.switchCd[t] = 0.35; }
  }

  // ---------- a person's controlled player ----------
  function humanControl(s, t, inp, dt) {
    const T = s.teams[t], b = s.ball, p = s.players[s.ctrl[t]];
    let ix = inp ? inp.x || 0 : 0, iy = inp ? inp.y || 0 : 0;
    const im = Math.hypot(ix, iy);
    if (im > 1) { ix /= im; iy /= im; }
    const held = !!(inp && inp.kick);
    if (im > 0.18) { p.mx = ix; p.my = iy; } else {
      p.mx = p.my = 0;
      // Hands off the stick while a pass rolls towards you: step onto it automatically.
      if (b.owner < 0 && b.passTo === p.idx) { const pt = intercept(s, p, RUN); moveTo(p, pt.x, pt.y, 4); }
    }
    if (!held) T.block = false;
    if (b.owner !== p.idx) { T.hold = 0; T.was = held && !T.block; return; }
    if (held && !T.block) {
      T.hold += dt; T.was = true;
      if (T.hold < 1.25) return;
      T.block = true; // held to the limit: let fly, and ignore the button until it is released
    } else if (!T.was) return;
    const hold = T.hold;
    T.hold = 0; T.was = false;
    let fx = Math.cos(p.a), fy = Math.sin(p.a);
    if (im > 0.3) { fx = ix / Math.min(im, 1); fy = iy / Math.min(im, 1); const l = Math.hypot(fx, fy); fx /= l; fy /= l; }
    if (hold < 0.2) {
      // Tap: pass to the team-mate best lined up with where we are facing.
      let best = null, bs = 1e9;
      for (const m of s.players) {
        if (m.team !== t || m === p || m.gk) continue;
        const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
        if (d < 36) continue;
        const ang = Math.acos(clamp((dx * fx + dy * fy) / d, -1, 1));
        if (ang > 0.96) continue;
        const sc = ang + d / 600;
        if (sc < bs) { bs = sc; best = m; }
      }
      if (best) passTo(s, p, best, 0);
      else kick(s, p, fx, fy, 340);
      return;
    }
    // Hold and release: a shot. If it is roughly goalwards, tidy the aim into the goal mouth.
    const power = 430 + 370 * clamp((hold - 0.2) / 0.7, 0, 1);
    const gx = oppGoalX(t);
    if (fx * DIR[t] > 0.25 && Math.abs(gx - p.x) < 430) {
      const yi = p.y + (fy / fx) * (gx - p.x);
      if (Math.abs(yi - CY) < GH + 75) {
        kick(s, p, gx - p.x, clamp(yi, CY - GH + 12, CY + GH - 12) - p.y, power);
        return;
      }
    }
    kick(s, p, fx, fy, power);
  }

  // ---------- physics ----------
  function movePlayers(s, dt, frozen) {
    const b = s.ball;
    for (const p of s.players) {
      const L = s.teams[p.team].L;
      const human = s.teams[p.team].human && p.idx === s.ctrl[p.team] && !p.gk;
      let sp = p.gk ? RUN * L.gk * p.boost : RUN * (human ? 1 : L.speed);
      if (b.owner === p.idx) sp *= 0.9;
      if (p.stun > 0) { sp *= 0.35; p.stun -= dt; }
      if (p.kickT > 0) p.kickT -= dt;
      if (frozen) p.mx = p.my = 0;
      const k = Math.min(1, 12 * dt);
      p.vx += (p.mx * sp - p.vx) * k;
      p.vy += (p.my * sp - p.vy) * k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (Math.hypot(p.mx, p.my) > 0.15 && !(p.gk && b.owner === p.idx)) {
        // Turning takes a moment, longer with the ball at your feet.
        let da = Math.atan2(p.my, p.mx) - p.a;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        const lim = (b.owner === p.idx ? 9 : 14) * dt;
        p.a += clamp(da, -lim, lim);
      }
      if (b.owner === p.idx) p.holdT += dt;
    }
    // Bodies can't overlap.
    const ps = s.players;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], c = ps[j];
        let dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
        const min = 2 * PR - 1;
        if (d >= min) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const push = (min - d) / 2;
        dx /= d; dy /= d;
        a.x -= dx * push; a.y -= dy * push;
        c.x += dx * push; c.y += dy * push;
      }
    }
    for (const p of ps) {
      if (p.gk) {
        // Keepers stay around their own goal.
        const gx = ownGoalX(p.team), d = DIR[p.team];
        p.x = gx + d * clamp((p.x - gx) * d, PR - 2, 100);
        p.y = clamp(p.y, CY - 135, CY + 135);
      } else {
        p.x = clamp(p.x, X0 + PR, X1 - PR);
        p.y = clamp(p.y, Y0 + PR, Y1 - PR);
      }
    }
  }

  function gain(s, q) {
    const b = s.ball;
    b.owner = q.idx; b.lastTeam = q.team; b.passTo = -1;
    b.protect = Math.max(b.protect, 0.25);
    q.holdT = 0;
    q.think = s.teams[q.team].L.react * rnd(s);
    q.ax = q.mx; q.ay = q.my;
  }

  function freeBall(s, dt, live) {
    const b = s.ball;
    b.x += b.vx * dt; b.y += b.vy * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) {
      const ns = Math.max(0, sp - (sp * DRAG + ROLL) * dt);
      b.vx *= ns / sp; b.vy *= ns / sp;
    }
    // Goal posts.
    for (let side = 0; side < 2; side++) {
      for (let e = -1; e <= 1; e += 2) {
        const dx = b.x - (side ? X1 : X0), dy = b.y - (CY + e * GH), d = Math.hypot(dx, dy);
        if (d >= BR + POST || d < 0.001) continue;
        const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
        b.x += nx * (BR + POST - d); b.y += ny * (BR + POST - d);
        if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; }
      }
    }
    // Walls all the way round, except the goal mouths, which have a net behind them.
    for (let side = 0; side < 2; side++) {
      const gx = side ? X1 : X0, sg = side ? -1 : 1;
      const rel = (b.x - gx) * sg;
      if (rel >= BR) continue;
      if (Math.abs(b.y - CY) < GH - 1) {
        if (rel < 0) {
          const lim = GH - BR;
          if (b.y < CY - lim) { b.y = CY - lim; b.vy = Math.abs(b.vy) * 0.3; }
          if (b.y > CY + lim) { b.y = CY + lim; b.vy = -Math.abs(b.vy) * 0.3; }
          if (rel < -(GD - BR)) { b.x = gx - sg * (GD - BR); b.vx *= -0.2; b.vy *= 0.5; }
        }
      } else {
        b.x = gx + sg * BR;
        if (b.vx * sg < 0) b.vx = -b.vx * BOUNCE;
      }
    }
    if (b.y < Y0 + BR) { b.y = Y0 + BR; b.vy = Math.abs(b.vy) * BOUNCE; }
    if (b.y > Y1 - BR) { b.y = Y1 - BR; b.vy = -Math.abs(b.vy) * BOUNCE; }
    if (!live || b.lock > 0) return;

    // First player to touch it either brings it under control or, if it is flying, just blocks it.
    let q = null, qd = 1e9;
    for (const p of s.players) {
      if (p.idx === b.noPick && b.noPickT > 0) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < PR + BR + (p.gk ? 4 : 2) && d < qd) { qd = d; q = p; }
    }
    if (!q) return;
    const speed = Math.hypot(b.vx, b.vy);
    const limit = q.gk ? 540 : q.team === b.lastTeam ? 460 : 360;
    if (speed < limit && q.stun <= 0) { gain(s, q); return; }
    const reach = PR + BR + (q.gk ? 4 : 2);
    let nx = b.x - q.x, ny = b.y - q.y;
    const d = Math.hypot(nx, ny) || 1;
    nx /= d; ny /= d;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= 1.32 * vn * nx; b.vy -= 1.32 * vn * ny;
      b.vx *= 0.7; b.vy *= 0.7;
      b.passTo = -1;
      s.events.push({ type: q.gk ? 'save' : 'block' });
    }
    // Pushed clear of the body, but never through a wall.
    b.y = clamp(q.y + ny * reach, Y0 + BR, Y1 - BR);
    const bx = q.x + nx * reach;
    b.x = Math.abs(b.y - CY) < GH - BR ? clamp(bx, X0 - GD + BR, X1 + GD - BR) : clamp(bx, X0 + BR, X1 - BR);
  }

  function ownedBall(s, dt) {
    const b = s.ball, o = s.players[b.owner];
    const tx = o.x + Math.cos(o.a) * (PR + BR + 2), ty = o.y + Math.sin(o.a) * (PR + BR + 2);
    const k = Math.min(1, 24 * dt);
    b.x += (tx - b.x) * k; b.y += (ty - b.y) * k;
    b.vx = o.vx; b.vy = o.vy;
    // Keep it on the pitch; it may only cross a line by being walked into the other side's goal.
    b.y = clamp(b.y, Y0 + BR, Y1 - BR);
    const mouth = Math.abs(b.y - CY) < GH - BR;
    const lo = mouth && o.team === 1 ? X0 - GD + BR : X0 + BR;
    const hi = mouth && o.team === 0 ? X1 + GD - BR : X1 - BR;
    b.x = clamp(b.x, lo, hi);
    if (o.gk || b.protect > 0) return;
    // Tackles: an opponent who gets a foot to the ball (so from the front or side) may win it.
    for (const q of s.players) {
      if (q.team === o.team || q.stun > 0) continue;
      if (Math.hypot(q.x - b.x, q.y - b.y) > PR + BR + (q.gk ? 8 : 6)) continue;
      if (q.gk || rnd(s) < s.teams[q.team].L.tackle) {
        gain(s, q);
        b.protect = 0.55;
        o.stun = 0.4;
        s.events.push({ type: 'tackle' });
      } else {
        q.stun = 0.55; // lunged and missed
        b.protect = 0.45;
      }
      return;
    }
  }

  function checkGoal(s) {
    const b = s.ball;
    const team = b.x > X1 + BR ? 0 : b.x < X0 - BR ? 1 : -1;
    if (team < 0) return false;
    if (b.owner >= 0) { const o = s.players[b.owner]; b.vx = o.vx * 1.5; b.vy = o.vy; b.owner = -1; }
    s.score[team] += 1;
    s.scorer = team;
    s.phase = 'goal'; s.timer = 2.4;
    s.teams.forEach((T) => { T.hold = 0; T.was = false; });
    s.events.push({ type: 'goal', team });
    return true;
  }

  // If the ball has hardly moved for a while (a scrum in a corner, say), knock it loose.
  function antiStall(s, dt) {
    const b = s.ball, st = s.stall;
    if (Math.hypot(b.x - st.x, b.y - st.y) > 36) { st.x = b.x; st.y = b.y; st.t = 0; return; }
    st.t += dt;
    if (st.t < 4.5) return;
    st.t = 0;
    if (b.owner >= 0) {
      const o = s.players[b.owner];
      // A person standing unchallenged on the ball is allowed to take their time.
      if (s.teams[o.team].human && o.idx === s.ctrl[o.team] && nearestOpp(s, o.team, o.x, o.y).d > 45) return;
    }
    const a = Math.atan2(CY - b.y, CX - b.x) + (rnd(s) - 0.5) * 1.6;
    b.owner = -1; b.passTo = -1; b.noPick = -1;
    b.vx = Math.cos(a) * 330; b.vy = Math.sin(a) * 330;
    b.lock = 0.3;
    s.nudges += 1;
  }

  function step(s, inputs, dt) {
    const b = s.ball;
    if (s.phase === 'full') return;
    if (s.phase !== 'play') {
      s.timer -= dt;
      if (s.phase === 'goal') { movePlayers(s, dt, true); freeBall(s, dt, false); }
      if (s.timer > 0) return;
      if (s.phase === 'kickoff') s.phase = 'play';
      else if (s.phase === 'goal') setupKickoff(s, 1 - s.scorer);
      else if (s.phase === 'half') { s.half = 2; s.clock = s.halfLen; setupKickoff(s, 1); }
      return;
    }
    b.noPickT -= dt; b.protect -= dt; b.lock -= dt; b.age += dt;
    if (b.passTo >= 0 && (b.passT -= dt) <= 0) b.passTo = -1;
    for (let t = 0; t < 2; t++) updateControl(s, t, dt);
    for (let t = 0; t < 2; t++) {
      teamAI(s, t, dt);
      if (s.teams[t].human) humanControl(s, t, inputs && inputs[t], dt);
    }
    movePlayers(s, dt, false);
    if (b.owner >= 0) ownedBall(s, dt); else freeBall(s, dt, true);
    if (checkGoal(s)) return;
    antiStall(s, dt);
    s.clock -= dt;
    if (s.clock <= 0) {
      s.clock = 0;
      if (s.half === 1) { s.phase = 'half'; s.timer = 2.6; s.events.push({ type: 'half' }); } else { s.phase = 'full'; s.events.push({ type: 'full' }); }
    }
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { createState, step, STEP, W, H, X0, X1, Y0, Y1, CY, GH, GD, PR, BR };
  }
  if (typeof Duo === 'undefined') return;

  // =====================================================================================
  // Page side: drawing and input.
  // =====================================================================================

  function paintPitch(g) {
    g.fillStyle = '#1d6b3a';
    g.fillRect(0, 0, W, H);
    const stripes = 12, sw = (X1 - X0) / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 ? '#2f9450' : '#2a8848';
      g.fillRect(X0 + i * sw, Y0, sw + 0.5, Y1 - Y0);
    }
    g.strokeStyle = 'rgba(255,255,255,.88)';
    g.fillStyle = 'rgba(255,255,255,.88)';
    g.lineWidth = 2.5;
    g.strokeRect(X0, Y0, X1 - X0, Y1 - Y0);
    g.beginPath(); g.moveTo(CX, Y0); g.lineTo(CX, Y1); g.stroke();
    g.beginPath(); g.arc(CX, CY, 58, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(CX, CY, 4, 0, Math.PI * 2); g.fill();
    for (let side = 0; side < 2; side++) {
      const gx = side ? X1 : X0, sg = side ? -1 : 1;
      g.strokeRect(Math.min(gx, gx + sg * 112), CY - 132, 112, 264);  // penalty box
      g.strokeRect(Math.min(gx, gx + sg * 42), CY - 78, 42, 156);     // goal area
      g.beginPath(); g.arc(gx + sg * 80, CY, 3.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); // the "D"
      const a = Math.acos(32 / 58);
      if (side) g.arc(gx + sg * 80, CY, 58, Math.PI - a, Math.PI + a); else g.arc(gx + sg * 80, CY, 58, -a, a);
      g.stroke();
      // Goal: net hatching behind the line, then the frame.
      const bx = gx - sg * GD;
      g.save();
      g.beginPath(); g.rect(Math.min(gx, bx), CY - GH, GD, GH * 2); g.clip();
      g.fillStyle = 'rgba(8,30,16,.45)';
      g.fillRect(Math.min(gx, bx), CY - GH, GD, GH * 2);
      g.strokeStyle = 'rgba(255,255,255,.38)';
      g.lineWidth = 1;
      g.beginPath();
      for (let k = -GD; k < GH * 2 + GD; k += 7) {
        g.moveTo(Math.min(gx, bx), CY - GH + k); g.lineTo(Math.min(gx, bx) + GD, CY - GH + k + GD);
        g.moveTo(Math.min(gx, bx) + GD, CY - GH + k); g.lineTo(Math.min(gx, bx), CY - GH + k + GD);
      }
      g.stroke();
      g.restore();
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(gx, CY - GH); g.lineTo(bx, CY - GH); g.lineTo(bx, CY + GH); g.lineTo(gx, CY + GH); g.stroke();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(gx, CY - GH, POST + 0.5, 0, Math.PI * 2); g.arc(gx, CY + GH, POST + 0.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.88)';
      g.fillStyle = 'rgba(255,255,255,.88)';
      g.lineWidth = 2.5;
    }
  }

  const pad2 = (n) => (n < 10 ? '0' : '') + n;

  Duo.init({
    id: 'football',
    title: 'Football',
    accent: '#23884a',
    accentDark: '#43c070',
    players: ['Reds', 'Blues'],
    keys: true,
    options: [
      { id: 'length', label: 'Match', value: '3', choices: [['2', '2 minutes'], ['3', '3 minutes'], ['5', '5 minutes']] },
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    help: '<p>Five a side, two halves, most goals wins. You steer whichever of your outfield players is nearest the ball (the one with the ring); your team-mates and keeper look after themselves.</p>'
      + '<ul><li><b>Reds</b> attack the right-hand goal: move with <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>, kick with <kbd>Space</kbd>.</li>'
      + '<li><b>Blues</b> attack the left-hand goal: move with the arrow keys, kick with <kbd>Enter</kbd>. Against the computer either set of keys works.</li>'
      + '<li><b>Tap</b> kick to pass to the team-mate you are facing. <b>Hold and release</b> to shoot: the longer you hold, the harder the shot.</li>'
      + '<li>Run into the ball from the front or side of an opponent to tackle. Shield it by turning away.</li>'
      + '<li>The pitch is walled, so the ball never goes out of play. On a touch screen use the stick and the Kick button.</li></ul>',
    start(ctx) {
      const css = getComputedStyle(document.documentElement);
      const col = [css.getPropertyValue('--p0').trim() || '#d1478b', css.getPropertyValue('--p1').trim() || '#3566e0'];
      const gkCol = ['#f4c531', '#57d6c4'];
      const { canvas, g } = ctx.canvas(W, H);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Football pitch');

      // The pitch never changes, so paint it once and blit it every frame.
      const pitch = document.createElement('canvas');
      pitch.width = canvas.width; pitch.height = canvas.height;
      const pg = pitch.getContext('2d');
      pg.scale(canvas.width / W, canvas.height / H);
      paintPitch(pg);

      const s = createState({
        length: Number(ctx.opt.length) || 3,
        seed: Math.floor(Math.random() * 0x7fffffff) + 1,
        teams: [{ human: true }, { human: !ctx.cpu, level: ctx.opt.level }],
      });

      const touch = [null, null];
      if (ctx.coarse) {
        const bar = ctx.el('div', 'touchbar football-bar');
        const left = ctx.el('div', 'side'), right = ctx.el('div', 'side');
        bar.append(left, right);
        ctx.stage.append(bar);
        touch[0] = { stick: ctx.stick(left, 'Move ' + ctx.names[0]), pad: ctx.pad(left, 'Kick') };
        if (!ctx.cpu) {
          const pad = ctx.pad(right, 'Kick'); // mirrored: stick on the outside edge
          touch[1] = { stick: ctx.stick(right, 'Move ' + ctx.names[1]), pad };
        }
      }

      // Enter is player 2's kick: don't let it also press whichever button happens to have focus.
      ctx.on(window, 'keydown', (e) => {
        if (e.code !== 'Enter' && e.code !== 'Slash') return;
        if (ctx.over || document.querySelector('dialog[open]')) return;
        if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
        e.preventDefault();
      });

      const K = ctx.keys;
      const wasd = () => ({ x: (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0), y: (K.has('KeyS') ? 1 : 0) - (K.has('KeyW') ? 1 : 0), kick: K.has('Space') || K.has('KeyF') });
      const arrows = () => ({ x: (K.has('ArrowRight') ? 1 : 0) - (K.has('ArrowLeft') ? 1 : 0), y: (K.has('ArrowDown') ? 1 : 0) - (K.has('ArrowUp') ? 1 : 0), kick: K.has('Enter') || K.has('Slash') });
      const merge = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, kick: a.kick || b.kick });
      const withTouch = (inp, t) => (t ? { x: inp.x + t.stick.x, y: inp.y + t.stick.y, kick: inp.kick || t.pad.down } : inp);
      const inputs = [null, null];

      ctx.setTurn(null);
      ctx.setScore(0, 0);
      ctx.setScore(1, 0);

      let acc = 0, flash = 0, roll = 0, lastBx = s.ball.x, lastBy = s.ball.y, time = 0;
      const halfName = () => (s.half === 1 ? 'First half' : 'Second half');

      function handleEvents() {
        for (const e of s.events) {
          if (e.type === 'goal') {
            ctx.setScore(e.team, s.score[e.team]);
            ctx.setStatus(ctx.names[e.team] === 'You' ? 'Goal! You score.' : 'Goal for ' + (ctx.cpu ? 'the computer' : ctx.names[e.team]) + '.');
            flash = 1;
          } else if (e.type === 'kickoff') {
            ctx.setStatus(halfName() + ' · ' + (ctx.names[e.team] === 'You' ? 'you kick off' : ctx.names[e.team] + (ctx.cpu ? ' kicks off' : ' kick off')));
          } else if (e.type === 'half') {
            ctx.setStatus('Half-time');
          } else if (e.type === 'full') {
            const [a, b] = s.score;
            const w = a === b ? null : a > b ? 0 : 1;
            const sc = Math.max(a, b) + '–' + Math.min(a, b);
            ctx.setStatus('Full time');
            ctx.end({
              winner: w,
              text: w == null ? 'Full time: a ' + sc + ' draw.' : ctx.names[w] + (ctx.names[w] === 'Computer' ? ' wins ' : ' win ') + sc + '.',
            });
          }
        }
        s.events.length = 0;
      }

      function drawPlayer(p) {
        const T = s.teams[p.team];
        const isCtrl = T.human && !p.gk && s.ctrl[p.team] === p.idx;
        g.fillStyle = 'rgba(0,0,0,.26)';
        g.beginPath(); g.ellipse(p.x + 2, p.y + 5, PR, PR * 0.72, 0, 0, Math.PI * 2); g.fill();
        if (isCtrl) {
          // Ring under the player being steered, pulsing gently so the switch is easy to spot.
          g.strokeStyle = '#fff';
          g.lineWidth = 2.5;
          g.beginPath(); g.arc(p.x, p.y, PR + 5 + Math.sin(time * 6) * 0.8, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = col[p.team];
          g.lineWidth = 1.2;
          g.beginPath(); g.arc(p.x, p.y, PR + 7.5 + Math.sin(time * 6) * 0.8, 0, Math.PI * 2); g.stroke();
        }
        g.globalAlpha = p.stun > 0 ? 0.6 : 1;
        g.fillStyle = p.gk ? gkCol[p.team] : col[p.team];
        g.beginPath(); g.arc(p.x, p.y, PR, 0, Math.PI * 2); g.fill();
        g.lineWidth = p.gk ? 3 : 1.8;
        g.strokeStyle = p.gk ? col[p.team] : 'rgba(255,255,255,.92)';
        g.beginPath(); g.arc(p.x, p.y, PR - (p.gk ? 1.5 : 0.9), 0, Math.PI * 2); g.stroke();
        // Facing notch.
        const c = Math.cos(p.a), n = Math.sin(p.a);
        g.fillStyle = p.gk ? '#1b2430' : '#fff';
        g.beginPath();
        g.moveTo(p.x + c * (PR - 1), p.y + n * (PR - 1));
        g.lineTo(p.x + c * 3 - n * 4.5, p.y + n * 3 + c * 4.5);
        g.lineTo(p.x + c * 3 + n * 4.5, p.y + n * 3 - c * 4.5);
        g.closePath(); g.fill();
        g.globalAlpha = 1;
        if (isCtrl && T.hold > 0.2) {
          // Shot power bar.
          const f = clamp((T.hold - 0.2) / 0.7, 0, 1);
          g.fillStyle = 'rgba(0,0,0,.55)';
          g.fillRect(p.x - 15, p.y - PR - 13, 30, 5);
          g.fillStyle = f > 0.85 ? '#ff7a45' : '#ffe14d';
          g.fillRect(p.x - 14, p.y - PR - 12, 28 * f, 3);
        }
      }

      function drawBall() {
        const b = s.ball;
        roll += Math.hypot(b.x - lastBx, b.y - lastBy) / BR;
        lastBx = b.x; lastBy = b.y;
        g.fillStyle = 'rgba(0,0,0,.3)';
        g.beginPath(); g.ellipse(b.x + 1.5, b.y + 3, BR, BR * 0.7, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff';
        g.beginPath(); g.arc(b.x, b.y, BR, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#1b2430';
        g.lineWidth = 1;
        g.stroke();
        g.fillStyle = '#1b2430'; // a single patch that goes round as the ball rolls
        g.beginPath(); g.arc(b.x + Math.cos(roll) * 2.2, b.y + Math.sin(roll) * 2.2, 1.6, 0, Math.PI * 2); g.fill();
      }

      function drawBoard() {
        const label = [ctx.names[0].toUpperCase(), ctx.names[1].toUpperCase()];
        g.font = '800 13px system-ui, -apple-system, "Segoe UI", sans-serif';
        g.textBaseline = 'middle';
        const secs = Math.ceil(s.clock - 1e-6);
        const clock = Math.floor(secs / 60) + ':' + pad2(secs % 60);
        const score = s.score[0] + ' – ' + s.score[1];
        const wl = g.measureText(label[0]).width, wr = g.measureText(label[1]).width, ws = g.measureText(score).width;
        const half = Math.max(wl, wr) + 16 + ws / 2 + 12;
        g.fillStyle = 'rgba(10,22,14,.72)';
        g.beginPath(); g.roundRect(CX - half - 10, 4, half * 2 + 20, 22, 11); g.fill();
        g.fillStyle = '#fff';
        g.textAlign = 'center';
        g.fillText(score, CX, 15.5);
        g.textAlign = 'right';
        g.fillText(label[0], CX - ws / 2 - 12, 15.5);
        g.textAlign = 'left';
        g.fillText(label[1], CX + ws / 2 + 12, 15.5);
        g.fillStyle = col[0];
        g.beginPath(); g.arc(CX - ws / 2 - 20 - wl, 15, 4, 0, Math.PI * 2); g.fill();
        g.fillStyle = col[1];
        g.beginPath(); g.arc(CX + ws / 2 + 20 + wr, 15, 4, 0, Math.PI * 2); g.fill();
        // Clock, bottom centre, clear of the scoreboard.
        const txt = (s.half === 1 ? '1st  ' : '2nd  ') + clock;
        const wt = g.measureText(txt).width;
        g.fillStyle = 'rgba(10,22,14,.72)';
        g.beginPath(); g.roundRect(CX - wt / 2 - 12, H - 26, wt + 24, 22, 11); g.fill();
        g.fillStyle = s.half === 2 && secs <= 10 && s.phase === 'play' ? '#ffd24d' : '#fff';
        g.textAlign = 'center';
        g.fillText(txt, CX, H - 14.5);
      }

      function bigText(text, sub, colour, scale) {
        g.save();
        g.translate(CX, CY);
        g.scale(scale, scale);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '900 78px system-ui, -apple-system, "Segoe UI", sans-serif';
        g.lineWidth = 10;
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(10,22,14,.8)';
        g.strokeText(text, 0, 0);
        g.fillStyle = colour;
        g.fillText(text, 0, 0);
        if (sub) {
          g.font = '800 22px system-ui, -apple-system, "Segoe UI", sans-serif';
          g.lineWidth = 6;
          g.strokeText(sub, 0, 58);
          g.fillStyle = '#fff';
          g.fillText(sub, 0, 58);
        }
        g.restore();
      }

      function draw() {
        g.drawImage(pitch, 0, 0, W, H);
        // Keepers and players further up the screen first, so shadows overlap sensibly.
        const order = s.players.slice().sort((a, b) => a.y - b.y);
        const b = s.ball;
        const inNet = b.x < X0 || b.x > X1;
        if (inNet) drawBall();
        for (const p of order) drawPlayer(p);
        if (!inNet) drawBall();
        if (flash > 0) {
          g.fillStyle = 'rgba(255,255,255,' + (flash * 0.35).toFixed(3) + ')';
          g.fillRect(0, 0, W, H);
        }
        drawBoard();
        if (s.phase === 'goal') {
          const t = 2.4 - s.timer;
          const pop = t < 0.25 ? 0.6 + 1.8 * t : 1.05 + Math.sin(t * 9) * 0.03;
          bigText('GOAL!', ctx.names[s.scorer] === 'You' ? 'You score' : ctx.names[s.scorer], col[s.scorer], pop);
        } else if (s.phase === 'half') {
          bigText('HALF-TIME', s.score[0] + ' – ' + s.score[1], '#fff', 0.8);
        } else if (s.phase === 'full') {
          bigText('FULL TIME', s.score[0] + ' – ' + s.score[1], '#fff', 0.8);
        }
      }

      handleEvents();
      draw();
      ctx.onFrame((dt) => {
        time += dt;
        if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
        // Against the computer one person plays, so both sets of keys steer the Reds.
        inputs[0] = withTouch(ctx.cpu ? merge(wasd(), arrows()) : wasd(), touch[0]);
        inputs[1] = ctx.cpu ? null : withTouch(arrows(), touch[1]);
        acc += dt;
        while (acc >= STEP) { step(s, inputs, STEP); acc -= STEP; }
        handleEvents();
        draw();
      });
    },
  });
})();
