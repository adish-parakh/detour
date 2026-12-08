// No-limit Texas hold'em for 2 to 8 players: turn order, blinds, side pots and a computer player.
// Nothing here touches the DOM, so it loads in node for testing. Cards and the hand evaluator
// come from poker.js.
(() => {
  'use strict';

  const base = typeof module !== 'undefined' && module.exports ? require('./poker.js') : window.PokerEngine;
  const { evaluate, describe, chartEquity } = base;

  const START_STACK = 1000;
  const HANDS_PER_LEVEL = 10;
  const BLINDS = [[10, 20], [15, 30], [25, 50], [40, 80], [60, 120], [100, 200], [150, 300], [200, 400], [300, 600], [500, 1000]];
  const blindsFor = (handNo) => BLINDS[Math.min(BLINDS.length - 1, Math.floor((handNo - 1) / HANDS_PER_LEVEL))];

  const sum = (a) => a.reduce((x, y) => x + y, 0);

  function newTable(n) {
    return { n, stacks: Array.from({ length: n }, () => START_STACK), button: -1, handNo: 0 };
  }

  // Next seat after i (going round the table) for which ok(seat) holds, or -1.
  function nextSeat(n, i, ok) {
    for (let k = 1; k <= n; k++) {
      const s = (((i + k) % n) + n) % n;
      if (ok(s)) return s;
    }
    return -1;
  }

  function commit(h, p, amount) {
    const a = Math.min(amount, h.stacks[p]);
    h.stacks[p] -= a;
    h.bet[p] += a;
    h.total[p] += a;
    return a;
  }

  const maxBet = (h) => Math.max.apply(null, h.bet);
  const inHand = (h, p) => h.dealt[p] && !h.folded[p];
  const liveCount = (h) => h.dealt.filter((d, p) => d && !h.folded[p]).length;
  const pot = (h) => sum(h.total);

  function startHand(t, rng = Math.random) {
    const n = t.n;
    const dealt = t.stacks.map((s) => s > 0);
    if (dealt.filter(Boolean).length < 2) throw new Error('Need two players with chips');
    t.handNo += 1;
    const [sb, bb] = blindsFor(t.handNo);
    const deck = [];
    for (let c = 0; c < 52; c++) deck.push(c);
    for (let i = 51; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const x = deck[i]; deck[i] = deck[j]; deck[j] = x;
    }
    const btn = nextSeat(n, t.button, (s) => dealt[s]);
    t.button = btn;
    const zeros = () => Array.from({ length: n }, () => 0);
    const h = {
      t, n, sb, bb, btn, dealt,
      stacks: t.stacks,
      hole: dealt.map((d) => (d ? [deck.pop(), deck.pop()] : null)),
      deck,
      board: [],
      street: 0,
      bet: zeros(),
      total: zeros(),
      acted: dealt.map(() => false),
      folded: dealt.map(() => false),
      lastRaise: bb,
      toAct: null,
      reveal: false,
      hist: [],
      last: null,
      done: false,
      result: null,
    };
    // Two players: the button posts the small blind. More: the two seats after the button post.
    const heads = dealt.filter(Boolean).length === 2;
    h.sbSeat = heads ? btn : nextSeat(n, btn, (s) => dealt[s]);
    h.bbSeat = nextSeat(n, h.sbSeat, (s) => dealt[s]);
    commit(h, h.sbSeat, sb);
    commit(h, h.bbSeat, bb);
    settle(h, nextSeat(n, h.bbSeat, (s) => dealt[s]));
    return h;
  }

  function needsAct(h, p) {
    if (!inHand(h, p) || h.stacks[p] === 0) return false;
    if (h.bet[p] < maxBet(h)) return true;
    if (h.acted[p]) return false;
    // Nothing to call: there is only a decision to make if someone else could still answer a bet.
    for (let o = 0; o < h.n; o++) if (o !== p && inHand(h, o) && h.stacks[o] > 0) return true;
    return false;
  }

  // Give back the part of the biggest bet that nobody else matched.
  function returnUncalled(h) {
    let top = -1;
    let second = 0;
    for (let p = 0; p < h.n; p++) {
      if (top < 0 || h.bet[p] > h.bet[top]) { if (top >= 0) second = Math.max(second, h.bet[top]); top = p; }
      else second = Math.max(second, h.bet[p]);
    }
    const d = h.bet[top] - second;
    if (d > 0) {
      h.stacks[top] += d;
      h.bet[top] -= d;
      h.total[top] -= d;
    }
  }

  // Find who must act next, looking from `first` round the table; if nobody, the round is closed.
  function settle(h, first) {
    h.toAct = null;
    if (liveCount(h) > 1) {
      for (let k = 0; k < h.n; k++) {
        const p = (first + k) % h.n;
        if (needsAct(h, p)) { h.toAct = p; return; }
      }
    }
    returnUncalled(h);
    // With at most one player still holding chips there is no more betting: hands go face up.
    if (liveCount(h) > 1 && h.street < 3) {
      let able = 0;
      for (let p = 0; p < h.n; p++) if (inHand(h, p) && h.stacks[p] > 0) able += 1;
      if (able <= 1) h.reveal = true;
    }
  }

  // What the player to act may do. minTo / maxTo are totals for this street ("raise to").
  function legal(h) {
    const p = h.toAct;
    const top = maxBet(h);
    const toCall = Math.max(0, Math.min(top - h.bet[p], h.stacks[p]));
    // More than the deepest opponent can match would only come back.
    let cover = 0;
    for (let o = 0; o < h.n; o++) if (o !== p && inHand(h, o)) cover = Math.max(cover, h.bet[o] + h.stacks[o]);
    const maxTo = Math.min(h.bet[p] + h.stacks[p], cover);
    // After an all-in for less than a full raise, those who already acted may only call or fold.
    const canRaise = maxTo > top && !h.acted[p];
    const minTo = Math.min(maxTo, top + h.lastRaise);
    return { p, toCall, canCheck: toCall === 0, canRaise, minTo, maxTo, pot: pot(h), top };
  }

  function act(h, a) {
    const p = h.toAct;
    if (p == null || h.done) throw new Error('No action expected');
    const L = legal(h);
    const rec = { street: h.street, p, type: a.type, to: h.bet[p], amount: 0, allIn: false, opened: false, frac: 0 };
    if (a.type === 'fold') {
      h.folded[p] = true;
    } else if (a.type === 'check') {
      if (L.toCall) throw new Error('Check facing a bet');
    } else if (a.type === 'call') {
      if (!L.toCall) throw new Error('Nothing to call');
      rec.amount = commit(h, p, L.toCall);
    } else if (a.type === 'raise') {
      if (!L.canRaise || !Number.isInteger(a.to) || a.to < L.minTo || a.to > L.maxTo) throw new Error('Bad raise to ' + a.to);
      const inc = a.to - L.top;
      rec.opened = L.top === 0;
      rec.frac = inc / (L.pot + L.toCall);
      rec.amount = commit(h, p, a.to - h.bet[p]);
      if (inc >= h.lastRaise) {
        // A full raise reopens the betting for everyone else.
        h.lastRaise = inc;
        for (let o = 0; o < h.n; o++) if (o !== p) h.acted[o] = false;
      }
    } else {
      throw new Error('Unknown action ' + a.type);
    }
    rec.to = h.bet[p];
    rec.allIn = rec.amount > 0 && h.stacks[p] === 0;
    h.acted[p] = true;
    h.hist.push(rec);
    h.last = rec;
    settle(h, (p + 1) % h.n);
  }

  // Split the pot into the main pot and side pots and pay each to the best hand allowed to win it.
  function showdown(h) {
    const scores = h.hole.map((c, p) => (inHand(h, p) ? evaluate(c.concat(h.board)) : -1));
    const levels = Array.from(new Set(h.total.filter((x, p) => inHand(h, p) && x > 0))).sort((a, b) => a - b);
    const paid = h.total.map(() => 0);
    const won = h.total.map(() => false);
    let prev = 0;
    let lastWinners = [];
    levels.forEach((level, li) => {
      let amount = 0;
      // The top pot also takes anything folded players put in above it (cannot normally happen).
      const cap = li === levels.length - 1 ? Infinity : level;
      for (let p = 0; p < h.n; p++) amount += Math.max(0, Math.min(h.total[p], cap) - prev);
      const eligible = [];
      for (let p = 0; p < h.n; p++) if (inHand(h, p) && h.total[p] >= level) eligible.push(p);
      const best = Math.max.apply(null, eligible.map((p) => scores[p]));
      let winners = eligible.filter((p) => scores[p] === best);
      if (!winners.length) winners = lastWinners;
      lastWinners = winners;
      const share = Math.floor(amount / winners.length);
      let odd = amount - share * winners.length;
      // Odd chips go to the first winners left of the button.
      const order = winners.slice().sort((a, b) => ((a - h.btn - 1 + h.n) % h.n) - ((b - h.btn - 1 + h.n) % h.n));
      order.forEach((p) => {
        const extra = odd > 0 ? 1 : 0;
        odd -= extra;
        paid[p] += share + extra;
        // Getting your own unmatched chips back is not a win.
        if (eligible.length > 1) won[p] = true;
      });
      prev = level;
    });
    if (!won.some(Boolean)) lastWinners.forEach((p) => { won[p] = true; });
    return { scores, paid, won };
  }

  // Advance one step once the betting round is closed: deal the next street or pay out.
  function step(h) {
    if (h.done || h.toAct != null) throw new Error('Betting is still open');
    const total = pot(h);
    if (liveCount(h) === 1) {
      const w = h.folded.findIndex((f, p) => inHand(h, p));
      h.stacks[w] += total;
      const paid = h.total.map(() => 0);
      paid[w] = total;
      h.result = { type: 'fold', pot: total, paid, won: paid.map((x) => x > 0), winners: [w] };
    } else if (h.street === 3) {
      const r = showdown(h);
      r.paid.forEach((x, p) => { h.stacks[p] += x; });
      h.reveal = true;
      const winners = [];
      r.won.forEach((w, p) => { if (w) winners.push(p); });
      h.result = {
        type: 'showdown', pot: total, paid: r.paid, won: r.won, winners, scores: r.scores,
        names: r.scores.map((s) => (s >= 0 ? describe(s) : '')),
      };
    } else {
      h.street += 1;
      const k = h.street === 1 ? 3 : 1;
      for (let i = 0; i < k; i++) h.board.push(h.deck.pop());
      h.bet = h.bet.map(() => 0);
      h.acted = h.acted.map(() => false);
      h.lastRaise = h.bb;
      h.last = null;
      settle(h, (h.btn + 1) % h.n);
      return;
    }
    h.contributed = h.total.slice();
    h.total = h.total.map(() => 0);
    h.bet = h.bet.map(() => 0);
    h.done = true;
  }

  // ---------- computer player ----------

  // Chance that `hole` ends up the best hand against k random hands (ties count for their share).
  function equity(hole, board, k, n, rng) {
    const used = new Uint8Array(52);
    hole.forEach((c) => { used[c] = 1; });
    board.forEach((c) => { used[c] = 1; });
    const rest = [];
    for (let c = 0; c < 52; c++) if (!used[c]) rest.push(c);
    const need = 5 - board.length;
    const draw = need + 2 * k;
    let score = 0;
    for (let i = 0; i < n; i++) {
      for (let d = 0; d < draw; d++) {
        const j = d + Math.floor(rng() * (rest.length - d));
        const x = rest[d]; rest[d] = rest[j]; rest[j] = x;
      }
      const full = board.concat(rest.slice(0, need));
      const mine = evaluate(hole.concat(full));
      let ties = 1;
      let lost = false;
      for (let o = 0; o < k && !lost; o++) {
        const theirs = evaluate([rest[need + 2 * o], rest[need + 2 * o + 1]].concat(full));
        if (theirs > mine) lost = true;
        else if (theirs === mine) ties += 1;
      }
      if (!lost) score += 1 / ties;
    }
    return score / n;
  }

  const AI = {
    easy: { n: 100, noise: 0.09, loose: 0.06, bluff: 0.05 },
    normal: { n: 220, noise: 0.04, loose: 0.02, bluff: 0.12 },
    hard: { n: 400, noise: 0.015, loose: 0, bluff: 0.17 },
  };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const gauss = (rng) => (rng() + rng() + rng() - 1.5) * 2;
  const FOLD = { type: 'fold' };
  const CHECK = { type: 'check' };
  const CALL = { type: 'call' };
  const raiseTo = (to) => ({ type: 'raise', to });

  function preflopMove(h, p, L, cfg, rng) {
    const bb = h.bb;
    const opp = liveCount(h) - 1;
    // Heads-up equity against a random hand; the more players, the better a hand has to be.
    const e = chartEquity(h.hole[p]) + gauss(rng) * cfg.noise * 0.6;
    const crowd = 0.012 * Math.max(0, opp - 1);
    const raises = h.hist.filter((a) => a.type === 'raise').length;
    const stack = h.stacks[p] + h.bet[p];
    const shortBB = stack / bb;

    if (raises === 0) {
      const limpers = h.hist.filter((a) => a.type === 'call').length;
      if (shortBB <= 8) {
        if (e >= 0.56 + crowd - cfg.loose) return raiseTo(L.maxTo);
        return L.toCall ? FOLD : CHECK;
      }
      if (e >= 0.58 + crowd - cfg.loose) return raiseTo(bb * (2.5 + limpers + rng() * 0.5));
      if (!L.toCall) return CHECK;
      const cheap = L.toCall <= bb / 2;
      if (e >= (cheap ? 0.42 : 0.5) + crowd - cfg.loose) return CALL;
      return FOLD;
    }

    const price = L.toCall / bb;
    const big = L.toCall >= 0.4 * h.stacks[p] || L.toCall >= h.stacks[p];
    if (big) {
      let need = shortBB <= 8 ? 0.55 : shortBB <= 15 ? 0.6 : 0.65;
      need += 0.02 * (raises - 1) + crowd - cfg.loose;
      if (e < need) return FOLD;
      return L.canRaise && e >= need + 0.06 ? raiseTo(L.maxTo) : CALL;
    }
    if (raises === 1) {
      if (e >= 0.66 + crowd - cfg.loose / 2) return raiseTo(L.top * 3);
      if (e >= 0.52 + 0.008 * price + crowd - cfg.loose) return CALL;
      return FOLD;
    }
    if (e >= 0.72) return raiseTo(L.top * 2.5);
    if (e >= 0.62 - cfg.loose) return CALL;
    return FOLD;
  }

  function postflopMove(h, p, L, cfg, rng) {
    const opp = liveCount(h) - 1;
    const fair = 1 / (opp + 1);
    let eq = equity(h.hole[p], h.board, opp, cfg.n, rng);
    // Bets and raises on this street mean the hands still in are better than random ones.
    let heat = 0;
    h.hist.forEach((a) => {
      if (a.p === p || a.type !== 'raise' || h.folded[a.p]) return;
      heat += a.street === h.street ? 0.07 + 0.05 * Math.min(1, a.frac) : 0.02;
    });
    eq = clamp(eq - Math.min(0.25, heat) * (cfg.loose ? 0.5 : 1) + gauss(rng) * cfg.noise, 0, 1);
    const strength = (eq - fair) / (1 - fair); // 0 = an average hand, 1 = certain to win
    const size = (frac) => raiseTo(L.top + frac * (L.pot + L.toCall));

    if (L.toCall === 0) {
      if (strength >= 0.4) {
        if (strength > 0.8 && h.street < 3 && rng() < 0.2) return CHECK;
        return size(strength > 0.7 ? 0.75 : 0.5);
      }
      if (strength >= 0.2) return rng() < 0.25 ? size(0.4) : CHECK;
      return rng() < cfg.bluff / opp ? size(0.55) : CHECK;
    }
    const odds = L.toCall / (L.pot + L.toCall);
    if (strength >= 0.65 && L.canRaise && rng() < 0.7) return size(0.8);
    if (eq >= odds + 0.04 - cfg.loose) return CALL;
    return FOLD;
  }

  // The computer's move for player p. Reads only p's own cards and public information.
  function decide(h, p, level, rng = Math.random) {
    const cfg = AI[level] || AI.normal;
    const L = legal(h);
    const a = h.street === 0 ? preflopMove(h, p, L, cfg, rng) : postflopMove(h, p, L, cfg, rng);
    if (a.type === 'raise') {
      if (!L.canRaise) return L.toCall ? CALL : CHECK;
      let to = Math.round(a.to / 10) * 10;
      if (to >= 0.75 * L.maxTo) to = L.maxTo;
      return raiseTo(clamp(to, L.minTo, L.maxTo));
    }
    if (a.type === 'fold' && !L.toCall) return CHECK;
    if (a.type === 'check' && L.toCall) return FOLD;
    if (a.type === 'call' && !L.toCall) return CHECK;
    return a;
  }

  const api = { newTable, startHand, legal, act, step, decide, equity, blindsFor, pot, inHand, liveCount, START_STACK, base };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.PokerTableEngine = api;
})();
