// Frontiers: a territory game for two. Place troops, attack neighbouring lands with dice,
// then make one move to shore up your border. Grey lands belong to nobody and only defend.
(() => {
  'use strict';

  // ---------- rules and the computer (no DOM, so node can play it) ----------
  const MAP = typeof window !== 'undefined' && window.FrontiersMap ? window.FrontiersMap : require('./frontiers-map.js');
  const LANDS = MAP.lands, REGIONS = MAP.regions, N = LANDS.length;
  const ADJ = LANDS.map((l) => l.adj);
  const IN_REGION = REGIONS.map((_, r) => LANDS.map((l, i) => (l.region === r ? i : -1)).filter((i) => i >= 0));
  const NEUTRAL = 2;              // owner number of the grey lands
  const START_LANDS = Math.floor(N * 0.3);
  const HOLD = Math.ceil(N * 0.6); // lands needed to win the short game
  const ROUNDS = 10;              // length of the round-limited game
  const LONGEST = 40;             // every game stops here, so two careful players cannot go on for ever
  const MAX_TOKENS = 5;
  const TRADE = { 3: 4, 4: 7, 5: 10 }; // supply tokens handed in -> extra troops
  const SECOND_EXTRA = 2;         // extra starting troops for whoever moves second

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function newGame(cfg, rng) {
    const first = cfg.first ? 1 : 0;
    const g = {
      goal: cfg.goal || 'hold', owner: new Array(N).fill(NEUTRAL), troops: new Array(N).fill(2),
      turn: first, first, turns: 0, phase: 'reinforce', pool: 0, tokens: [0, 0],
      conquered: false, moved: false, pending: null, over: false, winner: null,
    };
    g.limit = g.goal === 'rounds' ? ROUNDS : LONGEST;
    const order = shuffle(LANDS.map((_, i) => i), rng);
    [0, 1].forEach((p) => {
      const mine = order.slice(p * START_LANDS, (p + 1) * START_LANDS);
      mine.forEach((t) => { g.owner[t] = p; });
      // A few extra troops scattered about, so no two openings are alike.
      for (let k = 0; k < 5; k++) g.troops[mine[Math.floor(rng() * mine.length)]] += 1;
    });
    // Moving second is a handicap, so that player starts with a little more.
    const late = order.slice((1 - first) * START_LANDS, (2 - first) * START_LANDS);
    for (let k = 0; k < SECOND_EXTRA; k++) g.troops[late[Math.floor(rng() * late.length)]] += 1;
    startTurn(g);
    return g;
  }

  const count = (g, p) => { let n = 0; for (let i = 0; i < N; i++) if (g.owner[i] === p) n += 1; return n; };
  const army = (g, p) => { let n = 0; for (let i = 0; i < N; i++) if (g.owner[i] === p) n += g.troops[i]; return n; };
  const holds = (g, p, r) => IN_REGION[r].every((t) => g.owner[t] === p);
  const round = (g) => Math.floor(g.turns / 2) + 1;

  // Troops at the start of a turn: one for every three lands (at least three), plus whole regions.
  function reinforcements(g, p) {
    let n = Math.max(3, Math.floor(count(g, p) / 3));
    REGIONS.forEach((reg, r) => { if (holds(g, p, r)) n += reg.bonus; });
    return n;
  }
  function startTurn(g) {
    g.phase = 'reinforce';
    g.pool = reinforcements(g, g.turn);
    g.conquered = false;
    g.moved = false;
    g.pending = null;
  }
  const canTrade = (g) => g.phase === 'reinforce' && g.tokens[g.turn] >= 3;
  function trade(g) {
    if (!canTrade(g)) throw new Error('nothing to trade');
    const got = TRADE[g.tokens[g.turn]];
    g.pool += got;
    g.tokens[g.turn] = 0;
    return got;
  }
  function place(g, t, n) {
    if (g.phase !== 'reinforce' || g.owner[t] !== g.turn || n < 1 || n > g.pool) throw new Error('cannot place there');
    g.troops[t] += n;
    g.pool -= n;
  }
  function endReinforce(g) {
    if (g.phase !== 'reinforce' || g.pool) throw new Error('troops left to place');
    g.phase = 'attack';
  }

  const canAttack = (g, from, to) => g.phase === 'attack' && !g.over && g.owner[from] === g.turn && g.owner[to] !== g.turn
    && g.troops[from] >= 2 && ADJ[from].includes(to);
  const canAttackFrom = (g, from) => g.owner[from] === g.turn && g.troops[from] >= 2 && ADJ[from].some((t) => g.owner[t] !== g.turn);

  function rollDice(n, rng) {
    const d = [];
    for (let i = 0; i < n; i++) d.push(1 + Math.floor(rng() * 6));
    return d.sort((a, b) => b - a);
  }
  // Highest against highest, next against next. A tie goes to the defender.
  function compare(a, d) {
    let lossA = 0, lossD = 0;
    for (let i = 0; i < Math.min(a.length, d.length); i++) { if (a[i] > d[i]) lossD += 1; else lossA += 1; }
    return { lossA, lossD };
  }

  function finish(g, winner) {
    g.over = true;
    g.winner = winner;
    g.pending = null;
  }
  // One roll of the dice. The attacker rolls up to three (always leaving one troop at home), the defender up to two.
  function attack(g, from, to, rng) {
    if (!canAttack(g, from, to)) throw new Error('cannot attack that');
    g.pending = null;
    const p = g.turn, was = g.owner[to];
    const a = rollDice(Math.min(3, g.troops[from] - 1), rng);
    const d = rollDice(Math.min(2, g.troops[to]), rng);
    const { lossA, lossD } = compare(a, d);
    g.troops[from] -= lossA;
    g.troops[to] -= lossD;
    const won = g.troops[to] === 0;
    if (won) {
      // The troops that rolled march in; the player may then send more after them.
      g.owner[to] = p;
      g.troops[to] = a.length;
      g.troops[from] -= a.length;
      g.conquered = true;
      if (g.troops[from] > 1) g.pending = { from, to, max: g.troops[from] - 1 };
      if (count(g, 1 - p) === 0 || (g.goal === 'hold' && count(g, p) >= HOLD)) finish(g, p);
    }
    return { a, d, lossA, lossD, won, was };
  }
  function moveIn(g, extra) {
    const m = g.pending;
    if (!m || extra < 0 || extra > m.max) throw new Error('cannot move that many');
    g.troops[m.from] -= extra;
    g.troops[m.to] += extra;
    g.pending = null;
  }
  // Taking at least one land in a turn earns a supply token.
  function endAttack(g) {
    if (g.phase !== 'attack') throw new Error('not attacking');
    g.pending = null;
    let token = false;
    if (g.conquered && g.tokens[g.turn] < MAX_TOKENS) { g.tokens[g.turn] += 1; token = true; }
    g.phase = 'fortify';
    return token;
  }

  // Own lands that can be reached from this one without leaving home ground.
  function reachable(g, from) {
    const p = g.owner[from], seen = new Set([from]), todo = [from];
    while (todo.length) {
      for (const n of ADJ[todo.pop()]) if (g.owner[n] === p && !seen.has(n)) { seen.add(n); todo.push(n); }
    }
    seen.delete(from);
    return [...seen];
  }
  const canFortifyFrom = (g, from) => g.owner[from] === g.turn && g.troops[from] >= 2 && ADJ[from].some((t) => g.owner[t] === g.turn);
  function fortify(g, from, to, n) {
    if (g.phase !== 'fortify' || g.moved || g.owner[from] !== g.turn || n < 1 || n > g.troops[from] - 1 || !reachable(g, from).includes(to)) {
      throw new Error('cannot move those troops');
    }
    g.troops[from] -= n;
    g.troops[to] += n;
    g.moved = true;
  }
  function endTurn(g) {
    if (g.over) return;
    if (g.phase === 'attack') endAttack(g);
    g.turns += 1;
    g.turn = 1 - g.turn;
    if (g.turns >= 2 * g.limit) {
      // Out of rounds: most lands wins, then most troops.
      const lands = count(g, 0) - count(g, 1), men = army(g, 0) - army(g, 1);
      finish(g, lands ? (lands > 0 ? 0 : 1) : men ? (men > 0 ? 0 : 1) : null);
      return;
    }
    startTurn(g);
  }

  // ----- odds -----
  // For each pairing of dice counts, the chance of each split of losses.
  const SPLITS = {};
  function splits(na, nd) {
    const key = na * 3 + nd;
    if (SPLITS[key]) return SPLITS[key];
    const tally = {}, total = 6 ** (na + nd);
    for (let k = 0; k < total; k++) {
      let x = k;
      const all = [];
      for (let i = 0; i < na + nd; i++) { all.push(1 + (x % 6)); x = Math.floor(x / 6); }
      const r = compare(all.slice(0, na).sort((a, b) => b - a), all.slice(na).sort((a, b) => b - a));
      tally[r.lossA] = (tally[r.lossA] || 0) + 1;
    }
    const pairs = Math.min(na, nd);
    return (SPLITS[key] = Object.keys(tally).map((la) => [Number(la), pairs - Number(la), tally[la] / total]));
  }
  // The chance that a land with `a` troops takes one defended by `d`, attacking until one side gives out.
  const memo = new Map();
  function winProb(a, d) {
    if (d <= 0) return 1;
    if (a <= 1) return 0;
    if (a > 60 || d > 60) { const f = 60 / Math.max(a, d); a = Math.max(2, Math.round(a * f)); d = Math.max(1, Math.round(d * f)); }
    const key = a * 100 + d;
    if (memo.has(key)) return memo.get(key);
    let p = 0;
    for (const [la, ld, w] of splits(Math.min(3, a - 1), Math.min(2, d))) p += w * winProb(a - la, d - ld);
    memo.set(key, p);
    return p;
  }

  // ----- the computer -----
  const frontier = (g, t, p) => ADJ[t].some((n) => g.owner[n] !== p);
  // Rival troops next door. Grey lands never attack, so they are no threat.
  const threat = (g, t, p) => ADJ[t].reduce((s, n) => s + (g.owner[n] === 1 - p ? g.troops[n] : 0), 0);
  const pickBest = (list, score) => {
    let best = null, top = -Infinity;
    for (const x of list) { const s = score(x); if (s > top) { top = s; best = x; } }
    return best;
  };
  const any = (list, rng) => list[Math.floor(rng() * list.length)];
  const lastTurn = (g) => g.turns >= 2 * g.limit - 2;

  // How much the hard computer wants a land it does not own.
  function worth(g, p, t) {
    const o = g.owner[t], r = LANDS[t].region, size = IN_REGION[r].length, bonus = REGIONS[r].bonus;
    if (lastTurn(g)) return o === 1 - p ? 2 : 1; // only the land count matters now
    let v = 1;
    if (o === 1 - p) v += 1.2;
    const mine = IN_REGION[r].filter((x) => g.owner[x] === p).length;
    v += mine === size - 1 ? bonus * 1.6 : (mine / size) * bonus * 0.5;
    if (o === 1 - p) {
      const theirs = IN_REGION[r].filter((x) => g.owner[x] === 1 - p).length;
      if (theirs === size) v += bonus * 1.6;       // break their region
      const left = count(g, 1 - p);
      if (left <= 3) v += 6 / left;                // finish them off
    }
    if (g.goal === 'hold' && count(g, p) + 1 >= HOLD) v += 50;
    return v;
  }

  function cpuTrade(g, level) {
    const n = g.tokens[g.turn];
    if (n < 3) return false;
    if (level === 'easy') return n === MAX_TOKENS;
    if (level === 'normal') return true;
    return n >= 4 || lastTurn(g) || count(g, g.turn) < count(g, 1 - g.turn);
  }

  // Where this turn's troops go: a list of { t, n }.
  function cpuPlace(g, level, rng) {
    const p = g.turn;
    let pool = g.pool;
    const own = LANDS.map((_, i) => i).filter((i) => g.owner[i] === p);
    const edge = own.filter((t) => frontier(g, t, p));
    const spots = edge.length ? edge : own;
    const out = new Map();
    const put = (t, n) => { if (n > 0) { out.set(t, (out.get(t) || 0) + n); pool -= n; } };
    if (level === 'easy') {
      while (pool) put(any(spots, rng), 1);
    } else if (level === 'normal') {
      // Half to the border under most pressure, the rest to the best springboard.
      const weak = pickBest(spots, (t) => threat(g, t, p) - g.troops[t]);
      if (threat(g, weak, p) > 0) put(weak, Math.floor(pool / 2));
      const spring = pickBest(spots, (t) => Math.max(...ADJ[t].filter((n) => g.owner[n] !== p).map((n) => g.troops[t] - g.troops[n]), -99));
      put(spring, pool);
    } else {
      // Guard a region it holds if a rival stack is leaning on it, then mass everything for one push.
      const guard = pickBest(spots.filter((t) => holds(g, p, LANDS[t].region)), (t) => threat(g, t, p) - g.troops[t]);
      if (guard != null && !lastTurn(g)) {
        const need = Math.ceil(threat(g, guard, p) * 0.8) - g.troops[guard];
        put(guard, Math.max(0, Math.min(need, Math.floor(pool / 2))));
      }
      const push = pickBest(spots, (s) => {
        let best = 0;
        for (const t of ADJ[s]) {
          if (g.owner[t] === p) continue;
          best = Math.max(best, winProb(g.troops[s] + pool, g.troops[t]) * worth(g, p, t));
        }
        return best + 0.02 * g.troops[s] + 0.01 * threat(g, s, p);
      });
      put(push, pool);
    }
    return [...out].map(([t, n]) => ({ t, n }));
  }

  // The next attack to make, or null to stop.
  function cpuAttack(g, level, rng) {
    const p = g.turn, moves = [];
    for (let s = 0; s < N; s++) {
      if (g.owner[s] !== p || g.troops[s] < 2) continue;
      for (const t of ADJ[s]) if (g.owner[t] !== p) moves.push({ from: s, to: t });
    }
    if (level === 'easy') {
      const ok = moves.filter((m) => g.troops[m.from] >= 3 && g.troops[m.from] > g.troops[m.to]);
      if (!ok.length || (g.conquered && rng() < 0.3)) return null;
      return any(ok, rng);
    }
    if (level === 'normal') {
      const ok = moves.filter((m) => g.troops[m.from] >= 3 && g.troops[m.from] >= g.troops[m.to] + 2);
      return pickBest(ok, (m) => -g.troops[m.to] + (g.owner[m.to] === 1 - p ? 0.5 : 0) + 0.01 * g.troops[m.from]);
    }
    // Hard: weigh the chance of taking each land against what it is worth.
    const need = lastTurn(g) ? 0.35 : g.conquered ? 0.6 : 0.5;
    const ok = moves.filter((m) => winProb(g.troops[m.from], g.troops[m.to]) >= need);
    return pickBest(ok, (m) => winProb(g.troops[m.from], g.troops[m.to]) * worth(g, p, m.to) - 0.06 * g.troops[m.to]);
  }

  // After taking a land: how many more troops to send in behind the ones that rolled.
  function cpuMoveIn(g, level) {
    const m = g.pending, p = g.turn;
    if (!m || level === 'easy') return 0;
    if (level === 'normal') return m.max;
    const more = (t) => ADJ[t].some((n) => g.owner[n] !== p);
    if (!more(m.from)) return m.max;
    if (!more(m.to)) return 0;
    // Both still touch the border: keep the stack where the rival is.
    const here = threat(g, m.from, p), there = threat(g, m.to, p);
    if (here > there) return Math.max(0, Math.min(m.max, m.max - here));
    return m.max;
  }

  // The one move at the end of the turn: { from, to, n } or null.
  function cpuFortify(g, level, rng) {
    const p = g.turn;
    const own = LANDS.map((_, i) => i).filter((i) => g.owner[i] === p);
    if (level === 'easy') {
      const from = own.filter((t) => canFortifyFrom(g, t));
      if (!from.length || rng() < 0.5) return null;
      const f = any(from, rng);
      return { from: f, to: any(reachable(g, f), rng), n: 1 + Math.floor(rng() * (g.troops[f] - 1)) };
    }
    // Troops deep inside home ground do nothing there: send the biggest such stack to the border.
    const idle = own.filter((t) => g.troops[t] > 1 && !frontier(g, t, p));
    const from = pickBest(idle, (t) => g.troops[t]);
    if (from != null) {
      const edge = reachable(g, from).filter((t) => frontier(g, t, p));
      const to = pickBest(edge, (t) => (level === 'hard' ? threat(g, t, p) * 10 + g.troops[t] : g.troops[t]));
      if (to != null) return { from, to, n: g.troops[from] - 1 };
    }
    if (level !== 'hard') return null;
    // Otherwise pull a stack off a quiet border to the one a rival is leaning on.
    const quiet = pickBest(own.filter((t) => g.troops[t] > 2 && threat(g, t, p) === 0), (t) => g.troops[t]);
    if (quiet == null) return null;
    const hot = pickBest(reachable(g, quiet).filter((t) => threat(g, t, p) > g.troops[t]), (t) => threat(g, t, p) - g.troops[t]);
    return hot == null ? null : { from: quiet, to: hot, n: g.troops[quiet] - 2 };
  }

  // A whole computer turn at once, for simulations. The page plays the same choices with pauses.
  function cpuTurn(g, level, rng) {
    if (cpuTrade(g, level)) trade(g);
    cpuPlace(g, level, rng).forEach((m) => place(g, m.t, m.n));
    endReinforce(g);
    for (let k = 0; k < 2000 && !g.over; k++) {
      const m = cpuAttack(g, level, rng);
      if (!m) break;
      attack(g, m.from, m.to, rng);
      if (g.pending) moveIn(g, cpuMoveIn(g, level));
    }
    if (g.over) return;
    endAttack(g);
    const f = cpuFortify(g, level, rng);
    if (f) fortify(g, f.from, f.to, f.n);
    endTurn(g);
  }

  const Core = {
    MAP, NEUTRAL, HOLD, ROUNDS, LONGEST, TRADE, MAX_TOKENS, START_LANDS,
    newGame, count, army, holds, round, reinforcements, canTrade, trade, place, endReinforce,
    canAttack, canAttackFrom, rollDice, compare, attack, moveIn, endAttack, reachable, canFortifyFrom, fortify, endTurn,
    winProb, cpuTrade, cpuPlace, cpuAttack, cpuMoveIn, cpuFortify, cpuTurn,
  };
  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Core;
    return;
  }

  // ---------- page ----------
  const SVG = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs, cls) => {
    const n = document.createElementNS(SVG, tag);
    if (cls) n.setAttribute('class', cls);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  };
  const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  const PHASES = [['reinforce', 'Reinforce'], ['attack', 'Attack'], ['fortify', 'Fortify']];
  const troopWord = (n) => n + (n === 1 ? ' troop' : ' troops');

  Duo.init({
    id: 'frontiers',
    title: 'Frontiers',
    accent: '#3f7d5c',
    accentDark: '#6cc296',
    players: ['Rose', 'Blue'],
    firstMove: true,
    options: [
      { id: 'goal', label: 'Game', value: 'hold', choices: [
        ['hold', 'First to ' + HOLD + ' lands'], ['rounds', ROUNDS + ' rounds'], ['all', 'Total conquest']] },
      { id: 'level', label: 'Computer', value: 'normal', cpuOnly: true, choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    logic: Core,
    help:
      '<p>Take over the map one land at a time. Grey lands belong to nobody: they never attack, but they do defend.</p>'
      + '<p>Every turn has three steps:</p>'
      + '<ul>'
      + '<li><b>Reinforce.</b> You get one troop for every three lands you hold (at least three), plus a bonus for each whole region. Tap your lands to place them.</li>'
      + '<li><b>Attack</b>, as often as you like. Tap one of your lands with two or more troops, then a neighbour that is not yours. You roll up to three dice (one troop always stays home) and the defender rolls up to two. The highest dice are compared, then the next highest: the lower die loses a troop, and a tie goes to the defender. <b>Blitz</b> keeps rolling until the land falls or you cannot go on.</li>'
      + '<li><b>Fortify.</b> Make one move of troops between two of your lands that are joined by your own ground, or skip it.</li>'
      + '</ul>'
      + '<p>Dotted lines are sea routes: the lands at each end count as neighbours.</p>'
      + '<p><b>Supply tokens.</b> Take at least one land in a turn and you earn a token (you can hold five). While reinforcing, hand in all your tokens for extra troops: 3 for 4 troops, 4 for 7, or 5 for 10.</p>'
      + '<p><b>Winning.</b> Leave your rival with no lands and you win at once. In the short game the first to hold ' + HOLD + ' lands wins. In the ' + ROUNDS + '-round game, whoever holds more lands at the end wins (troops break a tie). Total conquest is settled the same way if it is still going after ' + LONGEST + ' rounds.</p>'
      + '<p>Keys: <kbd>Tab</kbd> moves between lands and <kbd>Enter</kbd> picks one.</p>',
    start(ctx) {
      const el = ctx.el;
      const level = ctx.opt.level;
      const g = newGame({ goal: ctx.opt.goal, first: ctx.first }, Math.random);
      const mine = (e, seat) => !ctx.online || (e.isTrusted === false ? 1 : 0) === seat;
      const name = (i) => ctx.names[i];
      const you = (i) => name(i) === 'You';
      const verb = (i, s, pl) => (you(i) ? 'You ' + (pl || s) : name(i) + ' ' + s + 's');
      const whose = (o) => (o === NEUTRAL ? 'nobody\'s' : you(o) ? 'yours' : name(o) + '\'s');
      const land = (t) => LANDS[t].name;

      // ----- build the table -----
      const info = el('div', 'fr-info');
      const phases = el('div', 'fr-phases');
      const phaseEl = PHASES.map(([, label]) => { const s = el('span', 'fr-ph', label); phases.append(s); return s; });
      const goalEl = el('span', 'fr-goal');
      info.append(phases, goalEl);

      const mapBox = el('div', 'fr-mapbox');
      const map = svg('svg', { viewBox: `0 0 ${MAP.w} ${MAP.h}`, role: 'group', 'aria-label': 'Map' }, 'fr-map');
      const routes = svg('g', {}, 'fr-routes');
      MAP.sea.forEach(([a, b]) => routes.append(svg('line', { x1: LANDS[a].x, y1: LANDS[a].y, x2: LANDS[b].x, y2: LANDS[b].y })));
      map.append(routes);
      const cells = LANDS.map((l, i) => {
        const cell = svg('g', { tabindex: '0', role: 'button', 'data-i': i }, 'fr-t');
        const rim = svg('polygon', { points: l.shape, fill: REGIONS[l.region].color }, 'fr-rim');
        const own = svg('polygon', { points: l.inner }, 'fr-own');
        const badge = svg('circle', { cx: l.x, cy: l.y, r: 19 }, 'fr-badge');
        const num = svg('text', { x: l.x, y: l.y + 8, 'text-anchor': 'middle' }, 'fr-n');
        cell.append(rim, own, badge, num);
        map.append(cell);
        return { cell, num };
      });
      // Outlines drawn over everything, so a picked land is not hidden by its neighbours.
      const ringFrom = svg('polygon', { points: '' }, 'fr-ring from');
      const ringTo = svg('polygon', { points: '' }, 'fr-ring to');
      const arrow = svg('line', {}, 'fr-arrow');
      map.append(ringFrom, ringTo, arrow);
      mapBox.append(map);

      const panel = el('div', 'fr-panel');
      // On a phone the shell's status line scrolls off above the map, so the same words sit under it too.
      const note = el('p', 'fr-note');
      note.setAttribute('aria-hidden', 'true');
      const say = (text) => { ctx.setStatus(text); note.textContent = text; };
      const diceRow = el('div', 'fr-dice');
      const step = el('div', 'fr-step');
      const btn = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
      const minus = btn('ghost', '−');
      minus.setAttribute('aria-label', 'Fewer');
      const plus = btn('ghost', '+');
      plus.setAttribute('aria-label', 'More');
      const stepNum = el('strong');
      const stepAll = btn('ghost', 'All');
      step.append(minus, stepNum, plus, stepAll);
      const actions = el('div', 'fr-actions');
      const mainBtn = btn('primary');
      const blitzBtn = btn('primary fr-blitz', 'Blitz');
      const tradeBtn = btn('ghost');
      const endBtn = btn('ghost');
      actions.append(mainBtn, blitzBtn, tradeBtn, endBtn);
      panel.append(note, diceRow, step, actions);

      const legend = el('div', 'fr-legend');
      const regionEl = REGIONS.map((r) => {
        const c = el('span', 'fr-reg');
        const sw = el('i');
        sw.style.background = r.color;
        c.append(sw, el('span', '', r.name), el('b', '', '+' + r.bonus));
        legend.append(c);
        return c;
      });
      const tokensEl = el('div', 'fr-tokens');
      ctx.stage.append(info, mapBox, panel, legend, tokensEl);

      // ----- what is picked on the map -----
      // from/to: the two lands in play. amount: the number on the stepper. busy: dice or the computer are moving.
      const ui = { from: null, to: null, amount: 0, busy: false, blitz: false, stop: false, last: null, flash: null };
      let dice = null; // the last roll, for the dice row

      const human = () => !g.over && !ctx.isCpu(g.turn) && !ui.busy;
      const targets = () => {
        if (!human() || ui.from == null || g.pending) return [];
        if (g.phase === 'attack') return ADJ[ui.from].filter((t) => g.owner[t] !== g.turn);
        if (g.phase === 'fortify') return reachable(g, ui.from);
        return [];
      };

      function die(v, cls) {
        const d = el('span', 'fr-die ' + cls);
        for (let i = 0; i < 9; i++) d.append(el('i', PIPS[v].includes(i) ? 'on' : ''));
        return d;
      }
      function paintDice() {
        diceRow.textContent = '';
        if (!dice) { diceRow.append(el('span', 'fr-hint', 'Dice show here when a land is attacked.')); return; }
        const side = (vals, owner, lost, label) => {
          const s = el('span', 'fr-side o' + owner);
          s.append(el('span', 'fr-who', label));
          vals.forEach((v, i) => s.append(die(v, dice.rolling ? '' : i < dice.pairs && lost(i) ? 'lost' : '')));
          return s;
        };
        diceRow.append(
          side(dice.a, dice.by, (i) => dice.a[i] <= dice.d[i], land(dice.from)),
          el('span', 'fr-vs', 'vs'),
          side(dice.d, dice.was, (i) => dice.a[i] > dice.d[i], land(dice.to)),
        );
      }

      function paint() {
        const p = g.turn, tg = targets();
        [0, 1].forEach((i) => ctx.setScore(i, count(g, i) + ' lands'));
        if (!g.over) ctx.setTurn(p);
        cells.forEach(({ cell, num }, t) => {
          const o = g.owner[t];
          let cls = 'fr-t o' + o;
          if (tg.includes(t)) cls += ' tgt';
          if (ui.flash === t) cls += ' flash';
          if (human() && ((g.phase === 'reinforce' && o === p) || (g.phase === 'attack' && canAttackFrom(g, t)) || (g.phase === 'fortify' && canFortifyFrom(g, t)) || tg.includes(t))) cls += ' can';
          cell.setAttribute('class', cls);
          num.textContent = g.troops[t];
          cell.setAttribute('aria-label', `${land(t)}, ${REGIONS[LANDS[t].region].name}, ${whose(o)}, ${troopWord(g.troops[t])}`
            + (tg.includes(t) ? (g.phase === 'attack' ? ', can be attacked' : ', can take troops') : ''));
        });
        const showFrom = ui.from != null, showTo = showFrom && ui.to != null;
        ringFrom.setAttribute('points', showFrom ? LANDS[ui.from].shape : '');
        ringTo.setAttribute('points', showTo ? LANDS[ui.to].shape : '');
        ringTo.setAttribute('class', 'fr-ring to' + (g.phase === 'attack' && !g.pending ? ' foe' : ''));
        if (showTo) {
          // Stop the arrow short of the troop counts at each end.
          const a = LANDS[ui.from], b = LANDS[ui.to], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = 24 / d;
          arrow.setAttribute('x1', a.x + (b.x - a.x) * k);
          arrow.setAttribute('y1', a.y + (b.y - a.y) * k);
          arrow.setAttribute('x2', b.x - (b.x - a.x) * k);
          arrow.setAttribute('y2', b.y - (b.y - a.y) * k);
        }
        arrow.setAttribute('class', 'fr-arrow p' + p + (showTo ? ' on' : ''));
        map.setAttribute('class', 'fr-map p' + p);

        PHASES.forEach(([id], i) => { phaseEl[i].className = 'fr-ph' + (!g.over && g.phase === id ? ' on p' + p : ''); });
        const r = Math.min(round(g), g.limit);
        goalEl.textContent = g.goal === 'hold' ? 'First to ' + HOLD + ' lands'
          : g.goal === 'rounds' ? `Round ${r} of ${ROUNDS}` : `Round ${r} · total conquest`;
        REGIONS.forEach((_, i) => {
          const h = holds(g, 0, i) ? 0 : holds(g, 1, i) ? 1 : null;
          regionEl[i].className = 'fr-reg' + (h == null ? '' : ' held p' + h);
          regionEl[i].title = h == null ? '' : 'Held by ' + name(h);
        });
        tokensEl.textContent = '';
        tokensEl.append(el('span', 'fr-lab', 'Supply tokens'));
        [0, 1].forEach((i) => {
          const s = el('span', 'fr-tok p' + i);
          s.append(el('span', '', name(i)));
          for (let k = 0; k < MAX_TOKENS; k++) s.append(el('i', k < g.tokens[i] ? 'on' : ''));
          s.setAttribute('aria-label', name(i) + ': ' + g.tokens[i] + ' of ' + MAX_TOKENS);
          tokensEl.append(s);
        });
        paintDice();
        paintActions();
      }

      // The buttons under the map change with the step of the turn.
      function paintActions() {
        const show = (b, text, on = true) => { b.hidden = text == null; if (text != null) b.textContent = text; b.disabled = !on; };
        [mainBtn, blitzBtn, tradeBtn, endBtn].forEach((b) => show(b, null));
        step.hidden = true;
        if (g.over) return;
        if (ui.blitz) { show(endBtn, 'Stop'); return; }
        if (!human()) return;
        if (g.phase === 'reinforce') {
          if (g.pool && ui.last != null) show(mainBtn, `Place all ${g.pool} on ${land(ui.last)}`);
          if (canTrade(g)) show(tradeBtn, `Hand in ${g.tokens[g.turn]} tokens for ${TRADE[g.tokens[g.turn]]} troops`);
          if (!g.pool) show(endBtn, 'Start attacking');
        } else if (g.phase === 'attack') {
          if (g.pending) {
            step.hidden = false;
            stepNum.textContent = String(ui.amount);
            minus.disabled = ui.amount <= 0;
            plus.disabled = ui.amount >= g.pending.max;
            stepAll.disabled = ui.amount >= g.pending.max;
            show(mainBtn, ui.amount ? `Send ${ui.amount} more` : 'Send no more');
          } else {
            if (ui.to != null) { show(mainBtn, 'Attack once'); show(blitzBtn, 'Blitz'); }
            show(endBtn, 'End attacks');
          }
        } else {
          if (ui.to != null) {
            const max = g.troops[ui.from] - 1;
            step.hidden = false;
            stepNum.textContent = String(ui.amount);
            minus.disabled = ui.amount <= 1;
            plus.disabled = ui.amount >= max;
            stepAll.disabled = ui.amount >= max;
            show(mainBtn, `Move ${ui.amount} and end turn`);
          }
          show(endBtn, ui.to != null ? 'End turn without moving' : 'End turn');
        }
      }

      function prompt() {
        if (g.over) return;
        const p = g.turn;
        if (ctx.isCpu(p)) return;
        if (g.phase === 'reinforce') {
          say(g.pool ? `${you(p) ? 'You have' : name(p) + ' has'} ${troopWord(g.pool)} to place. Tap your own lands.`
            : 'All placed. Start attacking when ready.');
        } else if (g.phase === 'attack') {
          if (g.pending) say(`${land(g.pending.to)} is taken! Send more troops in from ${land(g.pending.from)}?`);
          else if (ui.to != null) say(`${land(ui.from)} (${g.troops[ui.from]}) against ${land(ui.to)} (${g.troops[ui.to]}): about ${Math.round(winProb(g.troops[ui.from], g.troops[ui.to]) * 100)}% to take it.`);
          else if (ui.from != null) say(`${land(ui.from)} is ready. Tap a neighbour to attack.`);
          else say(`${verb(p, 'attack')}: tap a land with 2 or more troops, or end attacks.`);
        } else if (ui.to != null) say(`Move troops from ${land(ui.from)} to ${land(ui.to)}.`);
        else if (ui.from != null) say(`Tap the land to move troops to from ${land(ui.from)}.`);
        else say(`${verb(p, 'fortify', 'fortify')}: move troops between two joined lands, or end the turn.`);
      }
      const refresh = () => { paint(); prompt(); };
      const clearPick = () => { ui.from = ui.to = null; ui.amount = 0; };

      function gameOver() {
        clearPick();
        ui.busy = false;
        ui.blitz = false;
        paint();
        const w = g.winner, a = count(g, 0), b = count(g, 1);
        say('Game over.');
        let text;
        if (w == null) text = `A dead heat: ${a} lands each.`;
        else if (count(g, 1 - w) === 0) text = `${verb(w, 'win')}: ${you(1 - w) ? 'you have' : name(1 - w) + ' has'} no lands left.`;
        else if (g.goal === 'hold' && count(g, w) >= HOLD) text = `${verb(w, 'win')} by holding ${count(g, w)} lands.`;
        else text = `${verb(w, 'win')}, ${w === 0 ? a + ' lands to ' + b : b + ' lands to ' + a}.`;
        ctx.end({ winner: w, text });
      }

      // ----- one roll, shown on the table -----
      async function roll(from, to, quick) {
        const by = g.turn, was = g.owner[to];
        const na = Math.min(3, g.troops[from] - 1), nd = Math.min(2, g.troops[to]);
        const fake = (n) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
        if (!quick) {
          for (let k = 0; k < 3 && ctx.alive; k++) {
            dice = { a: fake(na), d: fake(nd), by, was, from, to, rolling: true, pairs: 0 };
            paintDice();
            await ctx.wait(70);
          }
        }
        if (!ctx.alive) return null;
        const r = attack(g, from, to, Math.random);
        dice = { a: r.a, d: r.d, by, was, from, to, rolling: false, pairs: Math.min(na, nd) };
        ui.flash = to;
        return r;
      }
      const lossText = (r, by) => {
        const bits = [];
        if (r.lossA) bits.push(`${verb(by, 'lose')} ${r.lossA}`);
        if (r.lossD) bits.push(`the defender loses ${r.lossD}`);
        return bits.join(', ') + '.';
      };

      // ----- a person's moves -----
      function afterReinforce() {
        if (!g.pool && !canTrade(g)) { endReinforce(g); clearPick(); ui.last = null; }
        refresh();
      }
      async function attackNow(blitz) {
        if (!human() || g.phase !== 'attack' || g.pending || ui.from == null || ui.to == null) return;
        const from = ui.from, to = ui.to, by = g.turn;
        ui.busy = true;
        ui.blitz = blitz;
        ui.stop = false;
        paint();
        let r = null;
        do {
          r = await roll(from, to, false);
          if (!r || !ctx.alive) return;
          paint();
          say(r.won ? `${land(to)} falls!` : lossText(r, by).replace(/^./, (c) => c.toUpperCase()));
          if (blitz && !r.won && canAttack(g, from, to)) await ctx.wait(420);
          if (!ctx.alive) return;
        } while (blitz && !ui.stop && !r.won && canAttack(g, from, to));
        ui.busy = false;
        ui.blitz = false;
        ui.flash = null;
        if (g.over) { gameOver(); return; }
        if (r.won) {
          if (g.pending) { ui.amount = g.pending.max; paint(); prompt(); return; }
          settle(to);
          return;
        }
        if (!canAttack(g, from, to)) clearPick();
        paint();
        if (ui.to == null) say(lossText(r, by).replace(/^./, (c) => c.toUpperCase()) + ` ${land(from)} cannot attack any more.`);
      }
      // After a land is taken, carry on from it if it can still attack.
      function settle(taken) {
        clearPick();
        if (canAttackFrom(g, taken)) ui.from = taken;
        refresh();
      }
      function finishTurn() {
        endTurn(g);
        clearPick();
        ui.last = null;
        if (g.over) { gameOver(); return; }
        next();
      }
      function toFortify() {
        const token = endAttack(g);
        clearPick();
        // Nothing to move anywhere: go straight on.
        if (!LANDS.some((_, t) => canFortifyFrom(g, t))) { finishTurn(); return; }
        refresh();
        if (token) say(`${verb(g.turn, 'earn')} a supply token. Now move troops between two joined lands, or end the turn.`);
      }

      function tap(t) {
        if (!human()) return;
        const p = g.turn, o = g.owner[t];
        if (g.phase === 'reinforce') {
          if (o !== p) { say(`${land(t)} is not ${you(p) ? 'yours' : name(p) + '\'s'}. Troops go on ${you(p) ? 'your' : 'their'} own lands.`); return; }
          if (!g.pool) { say('All placed. Start attacking when ready.'); return; }
          place(g, t, 1);
          ui.last = t;
          ui.from = t;
          afterReinforce();
          return;
        }
        if (g.phase === 'attack') {
          if (g.pending) return;
          if (o === p) {
            if (!canAttackFrom(g, t)) { say(g.troops[t] < 2 ? `${land(t)} has only 1 troop, which has to stay home.` : `${land(t)} has no neighbours to attack.`); return; }
            ui.from = ui.from === t && ui.to == null ? null : t;
            ui.to = null;
          } else if (ui.from != null && ADJ[ui.from].includes(t)) {
            if (ui.to === t) { attackNow(false); return; }
            ui.to = t;
          } else {
            say(ui.from == null ? 'Tap one of your own lands first.' : `${land(t)} does not border ${land(ui.from)}.`);
            return;
          }
          refresh();
          return;
        }
        if (ui.from != null && t !== ui.from && reachable(g, ui.from).includes(t)) {
          ui.to = t;
          ui.amount = g.troops[ui.from] - 1;
        } else if (o === p && canFortifyFrom(g, t)) {
          ui.from = ui.from === t ? null : t;
          ui.to = null;
        } else {
          say(o !== p ? 'Troops can only move between your own lands.' : g.troops[t] < 2 ? `${land(t)} has no troops to spare.` : `${land(t)} is cut off from your other lands.`);
          return;
        }
        refresh();
      }

      map.addEventListener('click', (e) => {
        const cell = e.target.closest && e.target.closest('.fr-t');
        if (cell && mine(e, g.turn)) tap(Number(cell.dataset.i));
      });
      map.addEventListener('keydown', (e) => {
        if (e.code !== 'Enter' && e.code !== 'Space' && e.code !== 'NumpadEnter') return;
        const cell = e.target.closest && e.target.closest('.fr-t');
        if (!cell) return;
        e.preventDefault();
        if (mine(e, g.turn)) tap(Number(cell.dataset.i));
      });
      mainBtn.addEventListener('click', (e) => {
        if (!human() || !mine(e, g.turn)) return;
        if (g.phase === 'reinforce') {
          if (g.pool && ui.last != null) { place(g, ui.last, g.pool); afterReinforce(); }
        } else if (g.phase === 'attack') {
          if (g.pending) { const to = g.pending.to; moveIn(g, ui.amount); settle(to); } else attackNow(false);
        } else if (ui.to != null) {
          fortify(g, ui.from, ui.to, ui.amount);
          finishTurn();
        }
      });
      blitzBtn.addEventListener('click', (e) => { if (mine(e, g.turn)) attackNow(true); });
      tradeBtn.addEventListener('click', (e) => {
        if (!human() || !mine(e, g.turn) || !canTrade(g)) return;
        const got = trade(g);
        refresh();
        say(`${got} extra troops from supply tokens. ${troopWord(g.pool)} to place.`);
      });
      endBtn.addEventListener('click', (e) => {
        if (g.over || !mine(e, g.turn)) return;
        if (ui.blitz) { ui.stop = true; return; }
        if (!human()) return;
        if (g.phase === 'reinforce') { if (!g.pool) { endReinforce(g); clearPick(); ui.last = null; refresh(); } }
        else if (g.phase === 'attack') { if (g.pending) moveIn(g, ui.amount); toFortify(); }
        else finishTurn();
      });
      const nudge = (d) => (e) => {
        if (!human() || !mine(e, g.turn)) return;
        const lo = g.pending ? 0 : 1, hi = g.pending ? g.pending.max : ui.from != null ? g.troops[ui.from] - 1 : 0;
        ui.amount = d === 0 ? hi : Math.max(lo, Math.min(hi, ui.amount + d));
        paint();
      };
      minus.addEventListener('click', nudge(-1));
      plus.addEventListener('click', nudge(1));
      stepAll.addEventListener('click', nudge(0));

      // ----- the computer's turn, slowed down enough to follow -----
      async function cpuPlay() {
        ui.busy = true;
        clearPick();
        paint();
        if (cpuTrade(g, level)) {
          const got = trade(g);
          paint();
          say(`The computer hands in its supply tokens for ${got} extra troops.`);
          await ctx.wait(1100);
        }
        say(`The computer places ${troopWord(g.pool)}.`);
        await ctx.wait(700);
        for (const m of cpuPlace(g, level, Math.random)) {
          if (!ctx.alive) return;
          place(g, m.t, m.n);
          ui.from = m.t;
          ui.flash = m.t;
          paint();
          say(`The computer puts ${m.n} on ${land(m.t)}.`);
          await ctx.wait(750);
        }
        if (!ctx.alive) return;
        ui.flash = null;
        endReinforce(g);
        clearPick();
        paint();
        let lastPair = '';
        for (let k = 0; k < 2000 && !g.over; k++) {
          const m = cpuAttack(g, level, Math.random);
          if (!m) break;
          const pair = m.from + '>' + m.to, fresh = pair !== lastPair;
          lastPair = pair;
          ui.from = m.from;
          ui.to = m.to;
          if (fresh) {
            ui.flash = null;
            paint();
            say(`The computer attacks ${land(m.to)} from ${land(m.from)}.`);
            await ctx.wait(850);
          }
          const r = await roll(m.from, m.to, !fresh);
          if (!r || !ctx.alive) return;
          if (g.pending) moveIn(g, cpuMoveIn(g, level));
          paint();
          if (r.won) { say(`The computer takes ${land(m.to)}.`); lastPair = ''; }
          await ctx.wait(r.won ? 900 : 600);
          if (!ctx.alive) return;
        }
        ui.flash = null;
        if (g.over) { gameOver(); return; }
        const token = endAttack(g);
        clearPick();
        paint();
        const f = cpuFortify(g, level, Math.random);
        if (f) {
          ui.from = f.from;
          ui.to = f.to;
          paint();
          say(`The computer moves ${troopWord(f.n)} from ${land(f.from)} to ${land(f.to)}.`);
          await ctx.wait(800);
          if (!ctx.alive) return;
          fortify(g, f.from, f.to, f.n);
          paint();
          await ctx.wait(600);
        } else {
          say(token ? 'The computer earns a supply token and ends its turn.' : 'The computer ends its turn.');
          await ctx.wait(700);
        }
        if (!ctx.alive) return;
        ui.busy = false;
        finishTurn();
      }

      function next() {
        ui.busy = false;
        if (ctx.isCpu(g.turn)) { cpuPlay(); return; }
        refresh();
      }

      next();
    },
  });
})();
