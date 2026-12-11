// Gatekeepers: the rules, with no DOM. A game is a plain state object advanced in fixed steps of
// 1/60 s, with a seeded random source, so the same seed and the same moves always give the same
// run. The page (gatekeepers.js) draws it; node loads the same file for the balance runs.
(() => {
  'use strict';

  const inNode = typeof module === 'object' && module.exports;
  const D = inNode ? require('./gatekeepers-data.js') : window.GatekeepersData;

  const DT = 1 / 60;
  const LANE = 15;       // half the lane's width
  const TOWER_R = 13;    // a tower's footprint
  const SELL = 0.7;      // share of the money spent that selling gives back
  const HP_RAMP = 0.05;   // each wave the bugs get tougher by this much of their wave 1 strength...
  const HP_CURVE = 0.0025; // ...plus this much times the wave number squared, so late waves bite
  const FREE_RAMP = 1.07; // and after the last wave, this much tougher again each wave

  // Small seeded generator (mulberry32).
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- the lane ----------
  const tracks = {};
  function track(mapId) {
    if (tracks[mapId]) return tracks[mapId];
    const pts = D.MAPS[mapId].path;
    const segs = [];
    let len = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const l = Math.hypot(x1 - x0, y1 - y0);
      segs.push({ x0, y0, x1, y1, ux: (x1 - x0) / l, uy: (y1 - y0) / l, len: l, at: len });
      len += l;
    }
    // Points along the lane every 6 units, for judging how much of it a spot can reach.
    const samples = [];
    for (let d = 0; d <= len; d += 6) samples.push(posAt({ segs, len }, d, 0, {}));
    return (tracks[mapId] = { segs, len, samples });
  }

  // Where a bug that has walked d units is; off shifts it sideways so a crowd does not stack up.
  function posAt(tr, d, off, out) {
    const segs = tr.segs;
    let i = 0;
    while (i < segs.length - 1 && d > segs[i].at + segs[i].len) i++;
    const s = segs[i];
    const k = Math.max(0, d - s.at);
    out.x = s.x0 + s.ux * k - s.uy * off;
    out.y = s.y0 + s.uy * k + s.ux * off;
    out.a = Math.atan2(s.uy, s.ux);
    return out;
  }

  function laneDist(tr, x, y) {
    let best = Infinity;
    for (const s of tr.segs) {
      const k = Math.max(0, Math.min(s.len, (x - s.x0) * s.ux + (y - s.y0) * s.uy));
      const d = Math.hypot(x - (s.x0 + s.ux * k), y - (s.y0 + s.uy * k));
      if (d < best) best = d;
    }
    return best;
  }

  // ---------- setting up ----------
  function create(opts) {
    const o = opts || {};
    const mapId = D.MAPS[o.map] ? o.map : 'meadow';
    const diffId = D.DIFFS[o.diff] ? o.diff : 'normal';
    const diff = D.DIFFS[diffId];
    const seed = (o.seed == null ? 1 : o.seed) >>> 0;
    return {
      mapId, diffId, seed, map: D.MAPS[mapId], diff, tr: track(mapId), rand: rng(seed),
      t: 0, money: Math.round(diff.money * (D.MAPS[mapId].rich || 1) / 5) * 5, lives: diff.lives, maxLives: diff.lives, // mending never takes you above what you started with
      wave: 0,       // waves sent so far
      cleared: 0,    // waves fully dealt with
      queue: [],     // bugs still to walk in: { at, type, mul }
      bugs: [], shots: [], towers: [],
      events: [], fx: !!o.fx, // the page asks for events (sparks, sounds); node does not
      over: false, won: false, lost: false,
      endAt: o.endAt || 0,   // stop the run once this many waves are cleared (0 = play on for ever)
      auto: !!o.auto, autoT: 0,
      nextId: 1, discount: 1, kills: 0, leaked: 0, leakBy: {},
    };
  }

  const ev = (s, e) => { if (s.fx) s.events.push(e); };

  // ---------- waves ----------
  const THREAT = { ant: 5, beetle: 9, roach: 16, moth: 30, stag: 54, pillbug: 66, oiler: 50, hornet: 130, snail: 180 };
  const FREE_POOL = ['stag', 'snail', 'hornet', 'pillbug', 'oiler', 'roach', 'ant', 'moth', 'beetle'];
  const BOSSES = ['goliath', 'brood', 'jugger', 'colossus'];

  // The groups in wave w: the written list up to wave 40, then made up from the seed.
  function waveGroups(s, w) {
    const out = [];
    if (w <= D.LAST_WAVE) {
      for (const g of D.WAVES[w - 1]) {
        const tag = g[4];
        if (tag && (tag[0] === '!' ? tag.slice(1) === s.diffId : tag !== s.diffId)) continue;
        const boss = D.BUGS[g[0]].boss;
        out.push([g[0], boss ? g[1] : Math.max(1, Math.round(g[1] * s.diff.count)), g[2], g[3]]);
      }
      return out;
    }
    const r = rng(s.seed * 7919 + w * 104729);
    const over = w - D.LAST_WAVE;
    let budget = 9000 * Math.pow(1.05, over) * s.diff.count;
    if (w % 10 === 0) {
      const n = 1 + Math.floor(over / 20);
      out.push([BOSSES[3], n, 9, 6]);
      out.push([BOSSES[2], n, 9, 14]);
    } else if (w % 5 === 0) {
      out.push([BOSSES[Math.floor(r() * 3)], 2, 7, 4]);
    }
    const groups = 3;
    for (let i = 0; i < groups; i++) {
      const type = FREE_POOL[Math.floor(r() * FREE_POOL.length)];
      const n = Math.max(4, Math.min(160, Math.round(budget / groups / THREAT[type])));
      const span = 14 + r() * 10; // seconds the group takes to walk in
      out.push([type, n, Math.max(0.07, span / n), i * 3]);
    }
    return out;
  }

  const hpMul = (s, w) => s.diff.hp * (1 + HP_RAMP * (w - 1) + HP_CURVE * (w - 1) * (w - 1)) * (w > D.LAST_WAVE ? Math.pow(FREE_RAMP, w - D.LAST_WAVE) : 1);
  const waveBonus = (w) => 60 + 6 * Math.min(w, 60);
  const earlyBonus = (w) => 20 + 3 * Math.min(w, 60);

  // The next wave may be sent once the last one has finished walking in.
  const canSend = (s) => !s.over && s.queue.length === 0;
  const isEarly = (s) => s.bugs.length > 0;

  function sendWave(s) {
    if (!canSend(s)) return false;
    const w = s.wave + 1;
    if (isEarly(s)) {
      s.money += earlyBonus(w);
      ev(s, { k: 'coin', n: earlyBonus(w) });
    }
    s.wave = w;
    s.autoT = 0;
    const mul = hpMul(s, w);
    for (const [type, n, gap, start] of waveGroups(s, w)) {
      for (let i = 0; i < n; i++) s.queue.push({ at: s.t + 0.6 + start + i * gap, type, mul });
    }
    s.queue.sort((a, b) => a.at - b.at);
    ev(s, { k: 'wave', w });
    return true;
  }

  function spawn(s, type, d, mul) {
    const def = D.BUGS[type];
    const hp = def.hp * mul;
    const b = {
      id: s.nextId++, type, def, d, off: (s.rand() * 2 - 1) * (def.boss ? 2 : 7), mul,
      hp, max: hp, x: 0, y: 0, a: 0,
      slowT: 0, slowF: 1, stunT: 0, guard: 0, burn: 0, burnT: 0, burnBy: null, corT: 0, brT: 0, brF: 1,
      healT: 1, spawnT: def.spawn ? def.spawn[2] : 0, dead: false, hitT: 0,
    };
    posAt(s.tr, Math.max(0, d), b.off, b);
    s.bugs.push(b);
    return b;
  }

  // ---------- damage ----------
  function damage(s, b, amount, type, st, tw) {
    if (b.dead || amount <= 0) return;
    let m = 1;
    const res = b.def.resist;
    if (res && res[type] != null && !(st && st.ap) && !(b.corT > 0)) m = res[type];
    if (b.brT > 0) m *= b.brF;
    if (st && st.bossMul && b.def.boss) m *= st.bossMul;
    b.hp -= amount * m;
    b.hitT = 0.12;
    if (tw) tw.done += amount * m;
    if (b.hp <= 0) kill(s, b, tw);
  }

  function kill(s, b, tw) {
    b.dead = true;
    s.dirty = true;
    s.kills++;
    if (tw) tw.kills++;
    s.money += Math.max(1, Math.round(b.def.coin * s.diff.bounty * (s.map.rich || 1)));
    ev(s, { k: 'die', x: b.x, y: b.y, type: b.type });
    if (b.def.split) {
      const [type, n] = b.def.split;
      for (let i = 0; i < n; i++) spawn(s, type, Math.max(0, b.d - i * 8), b.mul);
    }
  }

  function stun(b, dur) {
    if (b.def.boss || b.guard > 0 || b.stunT > 0) return;
    b.stunT = dur;
  }

  function chill(b, f, dur) {
    if (b.def.noSlow) return;
    if (b.def.boss) f = 1 - (1 - f) * 0.5;
    b.slowF = b.slowT > 0 ? Math.min(b.slowF, f) : f;
    b.slowT = Math.max(b.slowT, dur);
  }

  // Everything one hit does to one bug.
  function hit(s, b, st, tw, first) {
    if (b.dead) return;
    if (st.corrode) b.corT = Math.max(b.corT, st.corrode);
    if (st.dot) {
      b.burn = Math.max(b.burnT > 0 ? b.burn : 0, st.dot);
      b.burnT = Math.max(b.burnT, st.dotDur);
      b.burnBy = tw;
    }
    if (st.stun && first) stun(b, st.stun);
    damage(s, b, st.dmg, st.type, st, tw);
  }

  // ---------- towers ----------
  function statsOf(type, ups) {
    const def = D.TOWERS[type];
    const st = Object.assign({}, def.base);
    def.branches.forEach((br, i) => { for (let t = 0; t < ups[i]; t++) br.tiers[t].fn(st); });
    return st;
  }

  // Recompute every tower after a change: its own upgrades, then any lantern glow it stands in.
  function refresh(s) {
    s.discount = 1;
    for (const tw of s.towers) {
      tw.st = statsOf(tw.type, tw.up);
      tw.lit = false;
      if (tw.st.discount) s.discount = Math.min(s.discount, tw.st.discount);
    }
    for (const tw of s.towers) {
      if (tw.def.kind === 'support' || tw.def.kind === 'income') continue;
      let rate = 1, range = 1, dmg = 1, detect = false;
      for (const l of s.towers) {
        if (l.def.kind !== 'support' || Math.hypot(l.x - tw.x, l.y - tw.y) > l.st.range) continue;
        rate = Math.max(rate, l.st.buffRate || 1);
        range = Math.max(range, l.st.buffRange || 1);
        dmg = Math.max(dmg, l.st.buffDmg || 1);
        detect = detect || !!l.st.buffDetect;
        tw.lit = true;
      }
      tw.st.rate *= rate;
      tw.st.range *= range;
      if (tw.st.dmg) tw.st.dmg *= dmg;
      if (tw.st.dot) tw.st.dot *= dmg;
      if (detect) tw.st.detect = true;
    }
  }

  const price = (s, base) => Math.max(5, Math.round((base * s.diff.cost * s.discount) / 5) * 5);
  const towerCost = (s, type) => price(s, D.TOWERS[type].cost);

  function canPlace(s, x, y) {
    if (x < TOWER_R + 1 || y < TOWER_R + 1 || x > D.W - TOWER_R - 1 || y > D.H - TOWER_R - 1) return false;
    if (laneDist(s.tr, x, y) < LANE + TOWER_R - 3) return false;
    for (const b of s.map.blocked) if (Math.hypot(x - b.x, y - b.y) < b.r + TOWER_R - 4) return false;
    for (const t of s.towers) if (Math.hypot(x - t.x, y - t.y) < TOWER_R * 2) return false;
    return true;
  }

  function place(s, type, x, y) {
    const def = D.TOWERS[type];
    if (!def || s.over) return null;
    const c = towerCost(s, type);
    if (s.money < c || !canPlace(s, x, y)) return null;
    s.money -= c;
    const tw = { id: s.nextId++, type, def, x, y, up: [0, 0], st: null, cd: 0, mode: 'first', a: -Math.PI / 2, spent: c, kills: 0, done: 0, lit: false, flash: 0 };
    s.towers.push(tw);
    refresh(s);
    ev(s, { k: 'place', x, y });
    return tw;
  }

  // What the next tier of branch b is, and whether it can be bought.
  function upgradeInfo(s, tw, b) {
    const br = tw.def.branches[b];
    const tier = tw.up[b];
    if (tier >= br.tiers.length) return { branch: br.name, tier, max: true };
    const locked = tier >= 1 && tw.up[1 - b] >= 2; // the other branch was taken past tier 1
    const u = br.tiers[tier];
    const cost = price(s, u.cost);
    return { branch: br.name, tier, name: u.name, text: u.text, cost, locked, ok: !locked && s.money >= cost && !s.over };
  }

  function upgrade(s, tw, b) {
    const info = upgradeInfo(s, tw, b);
    if (!info.ok) return false;
    s.money -= info.cost;
    tw.spent += info.cost;
    tw.up[b]++;
    refresh(s);
    ev(s, { k: 'up', x: tw.x, y: tw.y });
    return true;
  }

  const sellValue = (tw) => Math.floor(tw.spent * SELL);
  function sell(s, tw) {
    const i = s.towers.indexOf(tw);
    if (i < 0 || s.over) return false;
    s.towers.splice(i, 1);
    s.money += sellValue(tw);
    refresh(s);
    ev(s, { k: 'sell', x: tw.x, y: tw.y });
    return true;
  }

  const MODES = ['first', 'last', 'strong', 'close'];

  function pick(s, tw, st) {
    const r2 = st.range * st.range;
    let best = null;
    let bv = -Infinity;
    for (const b of s.bugs) {
      if (b.dead || (b.def.hidden && !st.detect)) continue;
      const d2 = (b.x - tw.x) * (b.x - tw.x) + (b.y - tw.y) * (b.y - tw.y);
      if (d2 > r2) continue;
      const v = tw.mode === 'first' ? b.d : tw.mode === 'last' ? -b.d : tw.mode === 'strong' ? b.hp * 1e4 + b.d : -d2;
      if (v > bv) { bv = v; best = b; }
    }
    return best;
  }

  function pulse(s, tw, st) {
    const r2 = st.range * st.range;
    let any = false;
    for (const b of s.bugs) {
      if (b.dead || (b.x - tw.x) * (b.x - tw.x) + (b.y - tw.y) * (b.y - tw.y) > r2) continue;
      any = true;
      chill(b, st.slow, st.slowDur);
      if (st.brittle && !b.def.noSlow) { b.brF = Math.max(b.brT > 0 ? b.brF : 1, st.brittle); b.brT = st.slowDur; }
      if (st.stun) stun(b, st.stun);
      if (st.dmg) damage(s, b, st.dmg, st.type, st, tw);
    }
    return any;
  }

  function spark(s, tw, st, first) {
    const pts = [tw.x, tw.y];
    const seen = new Set();
    let cur = first;
    for (let n = 0; n < st.chain && cur; n++) {
      seen.add(cur);
      pts.push(cur.x, cur.y);
      const cx = cur.x;
      const cy = cur.y;
      hit(s, cur, st, tw, n === 0);
      let next = null;
      let bd = st.hop * st.hop;
      for (const b of s.bugs) {
        if (b.dead || seen.has(b) || (b.def.hidden && !st.detect)) continue;
        const d2 = (b.x - cx) * (b.x - cx) + (b.y - cy) * (b.y - cy);
        if (d2 < bd) { bd = d2; next = b; }
      }
      cur = next;
    }
    ev(s, { k: 'zap', pts });
  }

  function towerStep(s, tw) {
    const st = tw.st;
    const kind = tw.def.kind;
    if (tw.flash > 0) tw.flash -= DT;
    if (kind === 'income' || (kind === 'support' && !st.slow)) return;
    if (tw.cd > 0) tw.cd -= DT;
    if (tw.cd > 0) return;
    if (kind === 'aura' || kind === 'support') {
      if (pulse(s, tw, st)) {
        tw.cd += 1 / st.rate;
        tw.flash = 0.25;
        if (kind === 'aura') ev(s, { k: 'pulse', x: tw.x, y: tw.y, r: st.range });
      } else tw.cd = 0;
      return;
    }
    const b = pick(s, tw, st);
    if (!b) { tw.cd = 0; return; }
    tw.cd += 1 / st.rate;
    tw.a = Math.atan2(b.y - tw.y, b.x - tw.x);
    tw.flash = 0.1;
    if (kind === 'shot') {
      s.shots.push({ x: tw.x, y: tw.y, tx: b.x, ty: b.y, b, st, tw, look: tw.type });
      ev(s, { k: 'shot', type: tw.type });
    } else if (kind === 'beam') {
      ev(s, { k: 'beam', x0: tw.x, y0: tw.y, x1: b.x, y1: b.y });
      hit(s, b, st, tw, true);
    } else if (kind === 'chain') {
      spark(s, tw, st, b);
    }
  }

  function land(s, p) {
    const st = p.st;
    if (st.splash) {
      const r2 = st.splash * st.splash;
      for (const b of s.bugs) {
        if (!b.dead && (b.x - p.tx) * (b.x - p.tx) + (b.y - p.ty) * (b.y - p.ty) <= r2) hit(s, b, st, p.tw, true);
      }
      ev(s, { k: 'boom', x: p.tx, y: p.ty, r: st.splash, type: p.look });
      return;
    }
    if (p.b.dead) return; // the thorn lands in the grass
    hit(s, p.b, st, p.tw, true);
    ev(s, { k: 'hit', x: p.tx, y: p.ty });
    // Barbed thorns also stick the nearest few bugs beside the one they hit.
    for (let n = 0, used = [p.b]; n < (st.extra || 0); n++) {
      let next = null;
      let bd = 32 * 32;
      for (const b of s.bugs) {
        if (b.dead || used.includes(b) || (b.def.hidden && !st.detect)) continue;
        const d2 = (b.x - p.tx) * (b.x - p.tx) + (b.y - p.ty) * (b.y - p.ty);
        if (d2 < bd) { bd = d2; next = b; }
      }
      if (!next) break;
      used.push(next);
      hit(s, next, st, p.tw, false);
    }
  }

  // ---------- one step ----------
  function step(s) {
    if (s.over) return;
    s.t += DT;
    const speed = s.diff.speed;

    while (s.queue.length && s.queue[0].at <= s.t) {
      const q = s.queue.shift();
      spawn(s, q.type, 0, q.mul);
    }

    const end = s.tr.len;
    for (let i = 0; i < s.bugs.length; i++) {
      const b = s.bugs[i];
      if (b.dead) continue;
      if (b.hitT > 0) b.hitT -= DT;
      if (b.corT > 0) b.corT -= DT;
      if (b.brT > 0) b.brT -= DT;
      if (b.burnT > 0) {
        b.burnT -= DT;
        damage(s, b, b.burn * DT, 'burn', null, b.burnBy);
        b.hitT = 0;
        if (b.dead) continue;
      }
      let v = b.def.speed * speed;
      if (b.slowT > 0) { b.slowT -= DT; v *= b.slowF; }
      if (b.stunT > 0) {
        b.stunT -= DT;
        v = 0;
        if (b.stunT <= 0) b.guard = 3; // cannot be stunned again straight away
      } else if (b.guard > 0) b.guard -= DT;
      b.d += v * DT;
      if (b.d >= end) {
        b.dead = true;
        s.dirty = true;
        s.leaked++;
        s.leakBy[b.type] = (s.leakBy[b.type] || 0) + 1;
        s.lives -= b.def.leak;
        ev(s, { k: 'leak', n: b.def.leak });
        if (s.lives <= 0) { s.lives = 0; s.over = true; s.lost = true; ev(s, { k: 'lost' }); return; }
        continue;
      }
      posAt(s.tr, b.d, b.off, b);
      if (b.def.heal) {
        b.healT -= DT;
        if (b.healT <= 0) {
          b.healT = 1;
          let any = false;
          for (const o of s.bugs) {
            if (o === b || o.dead || o.hp >= o.max || o.burnT > 0 || Math.hypot(o.x - b.x, o.y - b.y) > 52) continue;
            o.hp = Math.min(o.max, o.hp + Math.min(4 + 0.06 * o.max, 26 * b.mul));
            any = true;
          }
          if (any) ev(s, { k: 'heal', x: b.x, y: b.y });
        }
      }
      if (b.def.spawn) {
        b.spawnT -= DT;
        if (b.spawnT <= 0) {
          b.spawnT = b.def.spawn[2];
          for (let n = 0; n < b.def.spawn[1]; n++) spawn(s, b.def.spawn[0], Math.max(0, b.d - 6 - n * 6), b.mul);
        }
      }
    }

    for (const tw of s.towers) towerStep(s, tw);

    for (let i = s.shots.length - 1; i >= 0; i--) {
      const p = s.shots[i];
      if (!p.b.dead) { p.tx = p.b.x; p.ty = p.b.y; }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const go = p.st.speed * DT;
      if (dist <= go) {
        land(s, p);
        s.shots.splice(i, 1);
      } else {
        p.x += (dx / dist) * go;
        p.y += (dy / dist) * go;
      }
    }

    if (s.dirty) {
      s.bugs = s.bugs.filter((b) => !b.dead);
      s.dirty = false;
    }

    // A wave is over when nothing is left to walk in and nothing is left on the lane.
    if (s.cleared < s.wave && s.queue.length === 0 && s.bugs.length === 0) {
      let pay = 0;
      let mend = 0;
      for (const tw of s.towers) { pay += tw.st.income || 0; mend += tw.st.mend || 0; }
      for (let w = s.cleared + 1; w <= s.wave; w++) {
        s.money += waveBonus(w) + pay;
        s.lives = Math.max(s.lives, Math.min(s.maxLives, s.lives + mend));
      }
      s.cleared = s.wave;
      ev(s, { k: 'clear', w: s.cleared, pay });
      if (s.cleared >= D.LAST_WAVE && !s.won) { s.won = true; ev(s, { k: 'won' }); }
      if (s.endAt && s.cleared >= s.endAt) { s.over = true; return; }
    }
    if (s.auto && s.cleared === s.wave && s.bugs.length === 0 && s.queue.length === 0) {
      s.autoT += DT;
      if (s.autoT >= 1.2) sendWave(s);
    }
  }

  // ---------- a simple scripted player, for balance runs ----------
  // How many lane samples a tower at (x, y) with this range could reach.
  function reach(s, x, y, range) {
    let n = 0;
    const r2 = range * range;
    for (const p of s.tr.samples) if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) <= r2) n++;
    return n;
  }

  function bestSpot(s, type) {
    const def = D.TOWERS[type];
    let best = null;
    let bv = -Infinity;
    for (let y = 16; y <= D.H - 16; y += 10) {
      for (let x = 16; x <= D.W - 16; x += 10) {
        if (!canPlace(s, x, y)) continue;
        let v;
        if (def.kind === 'income') v = -reach(s, x, y, 90);
        else if (def.kind === 'support') {
          v = reach(s, x, y, 60) * 0.01;
          for (const t of s.towers) {
            if (t.def.kind !== 'support' && t.def.kind !== 'income' && Math.hypot(t.x - x, t.y - y) <= def.base.range) v += 1;
          }
        } else {
          // Prefer spots that see a lot of lane, and lean towards towers already built so they work together.
          v = reach(s, x, y, def.base.range);
          for (const t of s.towers) if (t.def.kind !== 'income' && Math.hypot(t.x - x, t.y - y) <= 75) v += 3;
        }
        if (v > bv) { bv = v; best = { x, y }; }
      }
    }
    return best;
  }

  // plan: a list of steps done in order as soon as each can be paid for.
  // 'thorn' builds one; [n, b] upgrades the n-th tower built (from 0) along branch b.
  // repeat: a tower type to keep building once the list runs out.
  function runBot(o) {
    const s = create({ map: o.map, diff: o.diff, seed: o.seed });
    const plan = o.plan || [];
    const maxWave = o.maxWave || D.LAST_WAVE;
    const built = [];
    let at = 0;
    let think = 0;
    let guard = 0;
    const act = () => {
      for (;;) {
        const stepDef = at < plan.length ? plan[at] : o.repeat || null;
        if (!stepDef) return;
        if (typeof stepDef === 'string') {
          if (s.money < towerCost(s, stepDef)) return;
          const spot = bestSpot(s, stepDef);
          if (!spot) { if (at < plan.length) { at++; continue; } return; }
          const tw = place(s, stepDef, spot.x, spot.y);
          if (o.mode) tw.mode = o.mode[stepDef] || 'first';
          built.push(tw);
        } else {
          const tw = built[stepDef[0]];
          const info = tw && upgradeInfo(s, tw, stepDef[1]);
          if (!info || info.max || info.locked) { at++; continue; }
          if (!info.ok) return;
          upgrade(s, tw, stepDef[1]);
        }
        if (at < plan.length) at++;
      }
    };
    const livesAt = [];
    while (!s.over && guard++ < 60 * 60 * 240) {
      if (think <= 0) { act(); think = 0.25; }
      think -= DT;
      if (s.cleared === s.wave && s.bugs.length === 0 && s.queue.length === 0) {
        livesAt[s.cleared] = s.lives;
        if (s.cleared >= maxWave) break;
        act();
        sendWave(s);
      }
      step(s);
    }
    return { cleared: s.cleared, wave: s.wave, lives: s.lives, lost: s.lost, money: s.money, towers: s.towers.length, steps: at, time: s.t, livesAt, leakBy: s.leakBy };
  }

  const api = {
    DT, LANE, TOWER_R, MODES, data: D,
    rng, track, posAt, laneDist, create, step, waveGroups, hpMul, waveBonus, earlyBonus, canSend, isEarly, sendWave,
    statsOf, refresh, price, towerCost, canPlace, place, upgradeInfo, upgrade, sellValue, sell, reach, bestSpot, runBot,
  };
  if (inNode) module.exports = api;
  else window.GatekeepersSim = api;
})();
