// Heads-up no-limit Texas hold'em for Detour.
// The first half (cards, hand evaluator, betting engine, computer player) never touches the DOM,
// so it can be loaded and tested in node; the second half is the table UI.
(() => {
  'use strict';

  // ---------- cards ----------
  // A card is an integer 0..51: rank = c >> 2 (0 = two … 12 = ace), suit = c & 3.
  const RANK_LABEL = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  // U+FE0E keeps phones from swapping the suit glyphs for colour emoji.
  const SUIT_GLYPH = ['♠︎', '♥︎', '♦︎', '♣︎'];
  const SUIT_NAME = ['spades', 'hearts', 'diamonds', 'clubs'];
  const ONE = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  const MANY = ['twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];

  // Highest card of a straight in a 13-bit rank mask, or -1. The wheel (A-2-3-4-5) counts as five high.
  function straightHigh(mask) {
    for (let hi = 12; hi >= 4; hi--) if (((mask >> (hi - 4)) & 31) === 31) return hi;
    return (mask & 0x100f) === 0x100f ? 3 : -1;
  }

  const pack = (cat, a = 0, b = 0, c = 0, d = 0, e = 0) => (cat << 20) | (a << 16) | (b << 12) | (c << 8) | (d << 4) | e;

  // Best five-card hand out of 5 to 7 cards as one comparable number:
  // category in the top bits, then the ranks that break ties, most important first.
  function evaluate(cards) {
    const rc = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const sc = [0, 0, 0, 0];
    const sm = [0, 0, 0, 0];
    let rm = 0;
    for (let i = 0; i < cards.length; i++) {
      const r = cards[i] >> 2;
      const s = cards[i] & 3;
      rc[r]++;
      sc[s]++;
      sm[s] |= 1 << r;
      rm |= 1 << r;
    }
    let fs = -1;
    for (let s = 0; s < 4; s++) if (sc[s] >= 5) fs = s;
    if (fs >= 0) {
      const sf = straightHigh(sm[fs]);
      if (sf >= 0) return pack(8, sf);
    }
    let quad = -1;
    const trips = [];
    const pairs = [];
    const singles = [];
    for (let r = 12; r >= 0; r--) {
      const n = rc[r];
      if (n === 4) quad = r;
      else if (n === 3) trips.push(r);
      else if (n === 2) pairs.push(r);
      else if (n === 1) singles.push(r);
    }
    if (quad >= 0) {
      let k = 0;
      for (let r = 12; r >= 0; r--) if (r !== quad && rc[r]) { k = r; break; }
      return pack(7, quad, k);
    }
    if (trips.length && (trips.length > 1 || pairs.length)) {
      // A second set of trips can supply the pair.
      const pr = Math.max(trips.length > 1 ? trips[1] : -1, pairs.length ? pairs[0] : -1);
      return pack(6, trips[0], pr);
    }
    if (fs >= 0) {
      const top = [];
      for (let r = 12; r >= 0 && top.length < 5; r--) if (sm[fs] & (1 << r)) top.push(r);
      return pack(5, top[0], top[1], top[2], top[3], top[4]);
    }
    const st = straightHigh(rm);
    if (st >= 0) return pack(4, st);
    if (trips.length) return pack(3, trips[0], singles[0], singles[1]);
    if (pairs.length >= 2) {
      // With three pairs the lowest pair may still be the best kicker.
      const k = Math.max(pairs.length > 2 ? pairs[2] : -1, singles.length ? singles[0] : -1);
      return pack(2, pairs[0], pairs[1], k);
    }
    if (pairs.length) return pack(1, pairs[0], singles[0], singles[1], singles[2]);
    return pack(0, singles[0], singles[1], singles[2], singles[3], singles[4]);
  }

  const nib = (score, i) => (score >> (16 - 4 * i)) & 15;

  function describe(score) {
    const a = nib(score, 0);
    const b = nib(score, 1);
    switch (score >> 20) {
      case 8: return a === 12 ? 'Royal flush' : 'Straight flush, ' + ONE[a] + ' high';
      case 7: return 'Four of a kind, ' + MANY[a];
      case 6: return 'Full house, ' + MANY[a] + ' over ' + MANY[b];
      case 5: return 'Flush, ' + ONE[a] + ' high';
      case 4: return 'Straight, ' + ONE[a] + ' high';
      case 3: return 'Three of a kind, ' + MANY[a];
      case 2: return 'Two pair, ' + MANY[a] + ' and ' + MANY[b];
      case 1: return 'Pair of ' + MANY[a];
      default: return 'High card, ' + ONE[a];
    }
  }

  // Names for both hands at showdown; when the names match but a kicker decides it, say which.
  function describePair(s0, s1) {
    const names = [describe(s0), describe(s1)];
    if (names[0] === names[1] && s0 !== s1) {
      for (let i = 0; i < 5; i++) {
        if (nib(s0, i) !== nib(s1, i)) {
          names[0] += ', ' + ONE[nib(s0, i)] + ' kicker';
          names[1] += ', ' + ONE[nib(s1, i)] + ' kicker';
          break;
        }
      }
    }
    return names;
  }

  // ---------- betting engine ----------
  const START_STACK = 1000;
  const HANDS_PER_LEVEL = 8;
  const BLINDS = [[10, 20], [15, 30], [25, 50], [40, 80], [60, 120], [100, 200], [150, 300], [200, 400], [300, 600], [500, 1000]];
  const blindsFor = (handNo) => BLINDS[Math.min(BLINDS.length - 1, Math.floor((handNo - 1) / HANDS_PER_LEVEL))];

  // `button` deals the first hand, so it posts the small blind and acts first; it swaps every hand after.
  function newMatch(button = 0) {
    return {
      stacks: [START_STACK, START_STACK],
      button,
      handNo: 0,
      // Public tendencies the computer may use to adjust (never hole cards).
      stats: [0, 1].map(() => ({ hands: 0, shoves: 0, postActs: 0, postAggr: 0 })),
    };
  }

  function commit(h, p, amount) {
    const a = Math.min(amount, h.stacks[p]);
    h.stacks[p] -= a;
    h.bet[p] += a;
    h.total[p] += a;
    return a;
  }

  function startHand(m, rng = Math.random) {
    m.handNo += 1;
    const [sb, bb] = blindsFor(m.handNo);
    const deck = [];
    for (let c = 0; c < 52; c++) deck.push(c);
    for (let i = 51; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    const h = {
      m, sb, bb,
      btn: m.button,
      stacks: m.stacks,
      hole: [[deck.pop(), deck.pop()], [deck.pop(), deck.pop()]],
      deck,
      board: [],
      street: 0, // 0 preflop, 1 flop, 2 turn, 3 river
      bet: [0, 0], // chips put in on this street
      total: [0, 0], // chips put in this hand (the pot is their sum)
      acted: [false, false],
      lastRaise: bb, // size of the last full raise = minimum next raise
      toAct: null,
      folded: null,
      reveal: false, // hole cards are turned up (all-in run-out or showdown)
      refund: null,
      hist: [],
      last: null,
      done: false,
      result: null,
    };
    m.stats[0].hands += 1;
    m.stats[1].hands += 1;
    // Heads-up: the button posts the small blind and acts first before the flop.
    h.posted = [0, 0];
    h.posted[h.btn] = commit(h, h.btn, sb);
    h.posted[1 - h.btn] = commit(h, 1 - h.btn, bb);
    settle(h, h.btn);
    return h;
  }

  function needsAct(h, p) {
    const o = 1 - p;
    if (h.stacks[p] === 0) return false;
    return h.bet[p] < h.bet[o] || (!h.acted[p] && h.stacks[o] > 0);
  }

  // Give back the part of a bet the other player could not or did not match.
  function returnUncalled(h) {
    const p = h.bet[0] > h.bet[1] ? 0 : 1;
    const d = h.bet[p] - h.bet[1 - p];
    if (d > 0) {
      h.stacks[p] += d;
      h.bet[p] -= d;
      h.total[p] -= d;
      h.refund = { p, amount: d };
    }
  }

  // Find who must act next, starting with `first`; if nobody, the betting round is closed.
  function settle(h, first) {
    if (needsAct(h, first)) h.toAct = first;
    else if (needsAct(h, 1 - first)) h.toAct = 1 - first;
    else {
      h.toAct = null;
      returnUncalled(h);
      // Nobody can bet any more, so the hands go face up for the run-out.
      if (h.folded == null && (h.stacks[0] === 0 || h.stacks[1] === 0)) h.reveal = true;
    }
  }

  // What the player to act may do. `minTo`/`maxTo` are total bets for this street ("raise to").
  function legal(h) {
    const p = h.toAct;
    const o = 1 - p;
    const toCall = Math.max(0, Math.min(h.bet[o] - h.bet[p], h.stacks[p]));
    // Betting more than the other player can call would only be returned, so cap it there.
    const maxTo = Math.min(h.bet[p] + h.stacks[p], h.bet[o] + h.stacks[o]);
    const canRaise = maxTo > h.bet[o];
    // An all-in for less than a full raise is allowed.
    const minTo = Math.min(maxTo, h.bet[o] + h.lastRaise);
    return { p, toCall, canCheck: toCall === 0, canRaise, minTo, maxTo, pot: h.total[0] + h.total[1] };
  }

  function act(h, a) {
    const p = h.toAct;
    if (p == null || h.done) throw new Error('No action expected');
    const o = 1 - p;
    const L = legal(h);
    const rec = { street: h.street, p, type: a.type, to: h.bet[p], amount: 0, allIn: false, opened: false, frac: 0 };
    const stackBefore = h.stacks[p] + h.bet[p];
    if (a.type === 'fold') {
      if (!L.toCall) throw new Error('Fold with nothing to call');
      h.folded = p;
    } else if (a.type === 'check') {
      if (L.toCall) throw new Error('Check facing a bet');
    } else if (a.type === 'call') {
      if (!L.toCall) throw new Error('Nothing to call');
      rec.amount = commit(h, p, L.toCall);
    } else if (a.type === 'raise') {
      if (!L.canRaise || !Number.isInteger(a.to) || a.to < L.minTo || a.to > L.maxTo) throw new Error('Bad raise to ' + a.to);
      const inc = a.to - h.bet[o];
      rec.opened = h.bet[o] === 0;
      rec.frac = inc / (L.pot + L.toCall);
      rec.amount = commit(h, p, a.to - h.bet[p]);
      if (inc >= h.lastRaise) h.lastRaise = inc;
    } else {
      throw new Error('Unknown action ' + a.type);
    }
    rec.to = h.bet[p];
    rec.allIn = rec.amount > 0 && h.stacks[p] === 0;
    const st = h.m.stats[p];
    if (h.street === 0) {
      if (a.type === 'raise' && !h.acted[p] && a.to >= 0.6 * stackBefore) st.shoves += 1;
    } else {
      st.postActs += 1;
      if (a.type === 'raise') st.postAggr += 1;
    }
    h.acted[p] = true;
    h.hist.push(rec);
    h.last = rec;
    if (h.folded != null) {
      h.toAct = null;
      returnUncalled(h);
    } else {
      settle(h, o);
    }
  }

  // Advance one step once the betting round is closed: deal the next street or pay out the pot.
  function step(h) {
    if (h.done || h.toAct != null) throw new Error('Betting is still open');
    const pot = h.total[0] + h.total[1];
    if (h.folded != null) {
      const w = 1 - h.folded;
      h.stacks[w] += pot;
      h.result = { type: 'fold', winner: w, pot };
    } else if (h.street === 3) {
      const scores = [evaluate(h.hole[0].concat(h.board)), evaluate(h.hole[1].concat(h.board))];
      const winner = scores[0] > scores[1] ? 0 : scores[1] > scores[0] ? 1 : null;
      // After uncalled chips go back both players have put in the same, so a split is always even.
      if (winner == null) { h.stacks[0] += h.total[0]; h.stacks[1] += h.total[1]; } else h.stacks[winner] += pot;
      h.reveal = true;
      h.result = { type: 'showdown', winner, pot, scores, names: describePair(scores[0], scores[1]) };
    } else {
      h.street += 1;
      const n = h.street === 1 ? 3 : 1;
      for (let i = 0; i < n; i++) h.board.push(h.deck.pop());
      h.bet = [0, 0];
      h.acted = [false, false];
      h.lastRaise = h.bb;
      h.last = null;
      settle(h, 1 - h.btn); // after the flop the button acts last
      return;
    }
    h.total = [0, 0];
    h.bet = [0, 0];
    h.done = true;
    h.m.button = 1 - h.btn;
  }

  // ---------- computer player ----------
  // Preflop chart: heads-up all-in equity (x1000) of every starting hand against a random hand.
  // Index by rank (0 = two … 12 = ace): PRE[high][low] is offsuit or a pair, PRE[low][high] is suited.
  const PRE = [
    [501, 358, 367, 379, 379, 379, 401, 423, 449, 473, 498, 532, 572],
    [324, 537, 390, 397, 397, 401, 411, 435, 455, 484, 514, 540, 586],
    [326, 352, 570, 415, 412, 418, 428, 439, 466, 490, 522, 551, 589],
    [344, 361, 382, 599, 431, 437, 444, 462, 470, 497, 530, 561, 599],
    [340, 358, 379, 396, 632, 448, 461, 474, 489, 502, 536, 568, 601],
    [346, 363, 387, 406, 422, 663, 483, 490, 502, 522, 539, 577, 611],
    [366, 374, 392, 416, 430, 447, 694, 506, 521, 540, 559, 585, 618],
    [390, 405, 407, 427, 444, 459, 479, 719, 540, 559, 576, 601, 632],
    [417, 424, 439, 445, 457, 477, 497, 517, 750, 574, 594, 616, 645],
    [443, 456, 465, 470, 479, 497, 515, 530, 550, 778, 602, 623, 655],
    [474, 479, 493, 501, 508, 514, 537, 549, 569, 582, 800, 634, 663],
    [505, 519, 519, 533, 545, 551, 560, 579, 599, 606, 615, 824, 670],
    [552, 557, 568, 580, 576, 590, 596, 607, 626, 636, 644, 651, 852],
  ];

  function chartEquity(hole) {
    const a = hole[0] >> 2;
    const b = hole[1] >> 2;
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    const suited = (hole[0] & 3) === (hole[1] & 3);
    return (suited ? PRE[lo][hi] : PRE[hi][lo]) / 1000;
  }

  // Monte Carlo showdown equity of `hole` on `board` against the other player's likely hands.
  // `trim` (0..0.8) is how much of the weakest part of a random range to mostly discount,
  // because the other player has been betting: those hands are kept only as occasional bluffs.
  function equity(hole, board, n, rng, trim) {
    const used = new Uint8Array(52);
    hole.forEach((c) => { used[c] = 1; });
    board.forEach((c) => { used[c] = 1; });
    const rest = [];
    for (let c = 0; c < 52; c++) if (!used[c]) rest.push(c);
    const need = 5 - board.length;
    const draw = 2 + need;
    const samples = [];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < draw; k++) {
        const j = k + Math.floor(rng() * (rest.length - k));
        const t = rest[k]; rest[k] = rest[j]; rest[j] = t;
      }
      const opp = [rest[0], rest[1]];
      const full = board.concat(rest.slice(2, draw));
      const mine = evaluate(hole.concat(full));
      const theirs = evaluate(opp.concat(full));
      const now = trim > 0 ? (board.length ? evaluate(opp.concat(board)) : chartEquity(opp)) : 0;
      samples.push([now, mine > theirs ? 1 : mine === theirs ? 0.5 : 0]);
    }
    if (trim > 0) samples.sort((x, y) => x[0] - y[0]);
    const cut = Math.floor(trim * n);
    let sum = 0;
    let weight = 0;
    for (let i = 0; i < n; i++) {
      const w = i < cut ? 0.2 : 1;
      sum += w * samples[i][1];
      weight += w;
    }
    return sum / weight;
  }

  const AI = {
    easy: { n: 120, noise: 0.1, loose: 0.07, bluff: 0.06, range: 0, adapt: false },
    normal: { n: 260, noise: 0.04, loose: 0.02, bluff: 0.14, range: 0.6, adapt: true },
    hard: { n: 500, noise: 0.015, loose: 0, bluff: 0.2, range: 1, adapt: true },
  };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const gauss = (rng) => (rng() + rng() + rng() - 1.5) * 2; // roughly standard normal

  const FOLD = { type: 'fold' };
  const CHECK = { type: 'check' };
  const CALL = { type: 'call' };
  const raiseTo = (to) => ({ type: 'raise', to });

  function preflopMove(h, p, L, cfg, rng) {
    const o = 1 - p;
    const bb = h.bb;
    const e = chartEquity(h.hole[p]) + gauss(rng) * cfg.noise * 0.6;
    const eff = Math.min(h.stacks[p] + h.bet[p], h.stacks[o] + h.bet[o]);
    const effBB = eff / bb;
    const raises = h.hist.filter((a) => a.type === 'raise').length;
    const st = h.m.stats[o];
    // Someone who shoves most hands has a weak range, so call them lighter.
    const wild = cfg.adapt ? st.shoves / (st.hands + 4) : 0;

    if (raises === 0) {
      if (L.toCall > 0) {
        // On the button, first to act: open most hands, limp a few, fold the worst.
        if (effBB <= 8) return e >= 0.5 - cfg.loose ? raiseTo(L.maxTo) : e >= 0.42 - cfg.loose ? CALL : FOLD;
        // Against a habitual shover, do not open hands that would have to fold to the shove.
        if (wild > 0.3 && e < 0.52) return e >= 0.42 ? CALL : FOLD;
        if (e >= 0.45 - cfg.loose / 2) return raiseTo(bb * (2.2 + rng() * 0.6));
        if (e >= 0.39 - cfg.loose) return CALL;
        return FOLD;
      }
      // Big blind after a limp: raise the good hands and now and then a bad one.
      if (e >= 0.57 || (e < 0.42 && rng() < cfg.bluff)) return raiseTo(bb * 3.5);
      return CHECK;
    }

    const odds = L.toCall / (L.pot + L.toCall);
    if (h.stacks[o] === 0 || h.bet[o] >= 0.4 * eff) {
      // Facing an all-in (or as good as): a straight call-or-fold decision on equity.
      let need = effBB <= 6 ? 0.46 : effBB <= 12 ? 0.52 : effBB <= 25 ? 0.57 : 0.62;
      if (raises >= 3) need += 0.03;
      need -= Math.min(0.12, wild * 0.3) + cfg.loose;
      need = Math.min(need, odds + 0.12); // already pot-committed: the price decides
      if (e < need) return FOLD;
      return L.canRaise && e >= need + 0.08 ? raiseTo(L.maxTo) : CALL;
    }
    const x = h.bet[o] / bb;
    if (raises === 1) {
      const light = e >= 0.46 && e < 0.54 && rng() < cfg.bluff * 0.5;
      if (e >= 0.64 - cfg.loose / 2 || light) return raiseTo(h.bet[o] * (p === h.btn ? 3 : 3.4));
      if (e >= 0.44 + 0.03 * (x - 2) - cfg.loose) return CALL;
      return FOLD;
    }
    if (e >= 0.71) return raiseTo(h.bet[o] * 2.5);
    if (e >= 0.57 - cfg.loose) return CALL;
    return FOLD;
  }

  // How strongly the other player's betting this hand narrows their range.
  function rangeTrim(h, p, cfg) {
    const o = 1 - p;
    let q = 0;
    h.hist.forEach((a) => {
      if (a.p !== o || a.type !== 'raise') return;
      if (a.street === h.street) q += 0.2 + 0.2 * Math.min(1, a.frac) + (a.opened ? 0 : 0.15);
      else q += a.street === 0 ? 0.08 : 0.12;
    });
    const st = h.m.stats[o];
    // Bets from someone who bets all the time mean less; bets from a quiet player mean more.
    if (cfg.adapt && st.postActs >= 12) q *= clamp(1.5 - 2.5 * (st.postAggr / st.postActs), 0.35, 1.15);
    return Math.min(0.8, q * cfg.range);
  }

  function postflopMove(h, p, L, cfg, rng) {
    const o = 1 - p;
    const pot = L.pot;
    const raw = equity(h.hole[p], h.board, cfg.n, rng, rangeTrim(h, p, cfg));
    const eq = clamp(raw + gauss(rng) * cfg.noise, 0, 1);

    if (L.toCall === 0) {
      if (eq >= 0.62) {
        // Value: bet bigger the stronger the hand; sometimes slow-play a monster.
        if (eq > 0.88 && h.street < 3 && rng() < 0.2) return CHECK;
        let frac = eq > 0.85 ? 0.8 : eq > 0.72 ? 0.62 : 0.45;
        if (h.street === 3 && eq < 0.7) frac = 0.35;
        return raiseTo(pot * frac * (0.85 + rng() * 0.3));
      }
      if (eq >= 0.48) {
        // Medium hands mostly keep the pot small, with the odd probe in position.
        return p === h.btn && h.street < 3 && rng() < 0.35 ? raiseTo(pot * 0.4) : CHECK;
      }
      const prev = h.hist.filter((a) => a.type === 'raise' && a.street === h.street - 1).pop();
      const lead = prev && prev.p === p; // follow up last street's aggression
      const chance = cfg.bluff * (lead ? 2.2 : 1) * (h.street < 3 && eq > 0.28 ? 1.3 : 1);
      return rng() < chance ? raiseTo(pot * (0.5 + rng() * 0.25)) : CHECK;
    }

    const odds = L.toCall / (pot + L.toCall);
    if (eq >= 0.8 && L.canRaise && rng() < 0.75) return raiseTo(h.bet[o] + 0.8 * (pot + L.toCall));
    if (eq >= odds + 0.05 - cfg.loose * 1.2) return CALL;
    if (L.canRaise && L.toCall < 0.25 * h.stacks[p] && rng() < cfg.bluff * 0.3) {
      return raiseTo(h.bet[o] + 0.9 * (pot + L.toCall));
    }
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
      // Never leave a few chips behind: with most of the stack going in, go all the way.
      if (to >= 0.75 * L.maxTo) to = L.maxTo;
      return raiseTo(clamp(to, L.minTo, L.maxTo));
    }
    if (a.type === 'fold' && !L.toCall) return CHECK;
    if (a.type === 'check' && L.toCall) return FOLD;
    if (a.type === 'call' && !L.toCall) return CHECK;
    return a;
  }

  const engine = {
    evaluate, describe, describePair, straightHigh, newMatch, startHand, legal, act, step, decide, equity, chartEquity,
    blindsFor, START_STACK, PRE, AI,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  // Poker Table (pokertable.js) reuses the cards and hand evaluator.
  if (typeof window !== 'undefined') window.PokerEngine = engine;
  if (typeof Duo === 'undefined') return;

  // ---------- table UI ----------
  Duo.init({
    id: 'poker',
    title: 'Poker',
    accent: '#1f7a5a',
    accentDark: '#3fbf93',
    players: ['Player 1', 'Player 2'],
    firstMove: true,
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    help:
      '<p>Heads-up no-limit Texas hold\'em. Both players start with 1000 chips; the match ends when one player has them all.</p>' +
      '<ul>' +
      '<li>Each hand you get two private cards. Five shared cards arrive in stages: the flop (three), the turn and the river. Your hand is the best five cards out of the seven.</li>' +
      '<li>The dealer button <b>D</b> swaps every hand. The button posts the small blind and acts first before the flop, then last on every later round. Blinds start at 10/20 and rise every 8 hands.</li>' +
      '<li>On your turn: <kbd>F</kbd> fold, <kbd>C</kbd> check or call, <kbd>R</kbd> bet or raise the amount on the slider. Min, ½ pot, Pot and All-in set the slider quickly.</li>' +
      '<li>A raise must be at least as big as the previous bet or raise, unless you are going all-in. Chips the other player cannot match are returned.</li>' +
      '<li>Hands from best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, pair, high card. Equal hands split the pot.</li>' +
      '<li>With two players on one device, pass it when asked: only the player to act sees their own cards.</li>' +
      '</ul>',

    start(ctx) {
      const el = ctx.el;
      const names = ctx.names;
      const m = newMatch(ctx.first);
      let h = null;
      let viewer = ctx.cpu ? 0 : null; // whose hole cards are face up on screen
      let tags = ['', '']; // last action shown beside each seat
      let lastMsg = '';
      let pending = null; // { resolve, L } while a human is choosing
      let nextResolve = null;
      let raiseAmount = 0;
      let boardShown = 0;
      let matchOver = false;

      const verb = (i, base) => (names[i] === 'You' ? base : base + 's');
      const possessive = (i) => (names[i] === 'You' ? 'Your' : names[i] + '’s');

      // ----- build the table -----
      const table = el('div', 'poker-table');
      const seats = [0, 1].map((i) => {
        const seat = el('div', 'poker-seat poker-seat' + i);
        const row = el('div', 'poker-row');
        const info = el('div', 'poker-info');
        const name = el('span', 'poker-name', names[i]);
        const stack = el('span', 'poker-stack');
        const dealer = el('i', 'poker-dealer', 'D');
        dealer.title = 'Dealer button';
        info.append(name, stack, dealer);
        const hole = el('div', 'poker-hole');
        const tag = el('div', 'poker-tag');
        row.append(info, hole, tag);
        const hand = el('div', 'poker-handname');
        const bet = el('div', 'poker-bet');
        // Bets sit between the seat and the middle of the table.
        if (i === 0) seat.append(bet, row, hand); else seat.append(row, hand, bet);
        return { seat, stack, dealer, hole, tag, hand, bet };
      });
      const mid = el('div', 'poker-mid');
      const boardEl = el('div', 'poker-board');
      const potEl = el('div', 'poker-pot');
      mid.append(boardEl, potEl);
      table.append(seats[1].seat, mid, seats[0].seat);

      const panel = el('div', 'poker-panel');
      const controls = el('div', 'poker-controls');
      const sizer = el('div', 'poker-sizer');
      const quick = el('div', 'poker-quick');
      const quickBtns = [['min', 'Min'], ['half', '½ pot'], ['pot', 'Pot'], ['max', 'All-in']].map(([key, label]) => {
        const b = el('button', 'poker-chipbtn', label);
        b.type = 'button';
        b.addEventListener('click', () => { if (pending) setRaise(quickSize(key)); });
        quick.append(b);
        return b;
      });
      const slider = el('input', 'poker-slider');
      slider.type = 'range';
      slider.setAttribute('aria-label', 'Bet size');
      slider.addEventListener('input', () => {
        if (!pending) return;
        const L = pending.L;
        let v = Number(slider.value);
        // Snap to tens in the middle of the range, but allow the exact minimum and all-in.
        if (v > L.minTo && v < L.maxTo) v = clamp(Math.round(v / 10) * 10, L.minTo, L.maxTo);
        raiseAmount = v;
        paintButtons();
      });
      sizer.append(quick, slider);
      const actions = el('div', 'poker-actions');
      const foldBtn = el('button', 'poker-btn poker-fold', 'Fold');
      const callBtn = el('button', 'poker-btn poker-call', 'Check');
      const raiseBtn = el('button', 'poker-btn poker-raise', 'Bet');
      [foldBtn, callBtn, raiseBtn].forEach((b) => { b.type = 'button'; });
      foldBtn.addEventListener('click', () => choose('fold'));
      callBtn.addEventListener('click', () => choose('call'));
      raiseBtn.addEventListener('click', () => choose('raise'));
      actions.append(foldBtn, callBtn, raiseBtn);
      controls.append(sizer, actions);

      const next = el('div', 'poker-next');
      const nextText = el('p', 'poker-result');
      const nextBtn = el('button', 'primary', 'Next hand');
      nextBtn.type = 'button';
      nextBtn.addEventListener('click', () => {
        if (!nextResolve) return;
        const r = nextResolve;
        nextResolve = null;
        r();
      });
      next.append(nextText, nextBtn);
      next.hidden = true;
      panel.append(controls, next);
      ctx.stage.append(table, panel);

      ctx.on(window, 'keydown', (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
        // Online both keyboards reach this page (the guest's keys are replayed, so they are not
        // "trusted"); only the player whose turn it is may act with theirs.
        if (ctx.online && pending && e.code !== 'KeyN' && e.isTrusted !== (pending.L.p === 0)) return;
        if (e.code === 'KeyF') choose('fold');
        else if (e.code === 'KeyC') choose('call');
        else if (e.code === 'KeyR') choose('raise');
        else if (e.code === 'KeyN' && nextResolve) nextBtn.click();
      });

      // ----- drawing -----
      function cardEl(c, faceUp) {
        if (!faceUp) {
          const back = el('div', 'poker-card poker-back');
          back.setAttribute('aria-label', 'Face-down card');
          return back;
        }
        const s = c & 3;
        const d = el('div', 'poker-card' + (s === 1 || s === 2 ? ' poker-red' : ''));
        d.setAttribute('role', 'img');
        d.setAttribute('aria-label', ONE[c >> 2] + ' of ' + SUIT_NAME[s]);
        d.append(el('b', '', RANK_LABEL[c >> 2]), el('span', '', SUIT_GLYPH[s]));
        return d;
      }

      function faceUp(i) {
        return h.reveal || viewer === i;
      }

      function render() {
        const showdown = h.result && h.result.type === 'showdown';
        seats.forEach((s, i) => {
          s.stack.textContent = String(h.stacks[i]);
          s.dealer.hidden = h.btn !== i;
          s.hole.textContent = '';
          h.hole[i].forEach((c) => s.hole.append(cardEl(c, faceUp(i))));
          s.hole.classList.toggle('poker-folded', h.folded === i);
          s.tag.textContent = tags[i];
          s.hand.textContent = showdown ? h.result.names[i] : '';
          s.bet.textContent = h.bet[i] > 0 ? String(h.bet[i]) : '';
          s.bet.classList.toggle('poker-on', h.bet[i] > 0);
          s.seat.classList.toggle('poker-win', !!h.result && (h.result.winner === i || h.result.winner == null));
          s.seat.classList.toggle('poker-turn', !h.done && h.toAct === i);
          ctx.setScore(i, h.stacks[i]);
        });
        // Only add the new board cards so the ones already down do not re-animate.
        if (h.board.length < boardShown) boardShown = 0;
        if (boardShown === 0) {
          boardEl.textContent = '';
          for (let i = 0; i < 5; i++) boardEl.append(el('div', 'poker-card poker-slot'));
        }
        for (; boardShown < h.board.length; boardShown++) {
          const c = cardEl(h.board[boardShown], true);
          c.classList.add('poker-dealt');
          boardEl.replaceChild(c, boardEl.children[boardShown]);
        }
        const pot = h.done ? h.result.pot : h.total[0] + h.total[1];
        potEl.textContent = 'Pot ' + pot;
        ctx.setTurn(h.done ? null : h.toAct);
        controls.hidden = h.done;
        next.hidden = !h.done || matchOver;
        paintButtons();
      }

      function headline(extra) {
        ctx.setStatus('Hand ' + m.handNo + ' · Blinds ' + h.sb + '/' + h.bb + (extra ? ' · ' + extra : ''));
      }

      function quickSize(key) {
        const L = pending.L;
        const o = 1 - L.p;
        if (key === 'min') return L.minTo;
        if (key === 'max') return L.maxTo;
        // A pot-sized raise is the call plus the pot as it would stand after calling.
        const frac = key === 'half' ? 0.5 : 1;
        const to = h.bet[o] + frac * (L.pot + L.toCall);
        return clamp(Math.round(to / 10) * 10, L.minTo, L.maxTo);
      }

      function setRaise(v) {
        raiseAmount = v;
        slider.value = String(v);
        paintButtons();
      }

      function paintButtons() {
        const on = !!pending;
        const L = on ? pending.L : null;
        foldBtn.disabled = !on || L.toCall === 0;
        callBtn.disabled = !on;
        const canRaise = on && L.canRaise;
        raiseBtn.disabled = !canRaise;
        slider.disabled = !canRaise || L.minTo === L.maxTo;
        quickBtns.forEach((b) => { b.disabled = !canRaise; });
        if (!on) {
          callBtn.textContent = 'Check';
          raiseBtn.textContent = 'Bet';
          return;
        }
        const p = L.p;
        callBtn.textContent = L.toCall === 0 ? 'Check' : 'Call ' + L.toCall + (L.toCall === h.stacks[p] ? ' (all-in)' : '');
        if (!canRaise) { raiseBtn.textContent = 'Raise'; return; }
        const allIn = raiseAmount === h.bet[p] + h.stacks[p];
        raiseBtn.textContent = allIn ? 'All-in ' + raiseAmount : (h.bet[1 - p] === 0 ? 'Bet ' : 'Raise to ') + raiseAmount;
      }

      function choose(kind) {
        if (!pending) return;
        const L = pending.L;
        let a;
        if (kind === 'fold') {
          if (L.toCall === 0) return;
          a = { type: 'fold' };
        } else if (kind === 'call') {
          a = { type: L.toCall === 0 ? 'check' : 'call' };
        } else {
          if (!L.canRaise) return;
          a = { type: 'raise', to: clamp(Math.round(raiseAmount), L.minTo, L.maxTo) };
        }
        const r = pending.resolve;
        pending = null;
        // Online the page is copied to the other device: don't leave the bet size that was being considered on it.
        if (ctx.online) { raiseAmount = 0; slider.value = slider.min; }
        r(a);
      }

      function humanAction() {
        return new Promise((resolve) => {
          const L = legal(h);
          pending = { resolve, L };
          if (L.canRaise) {
            slider.min = String(L.minTo);
            slider.max = String(L.maxTo);
            slider.step = '1';
            setRaise(L.minTo);
          }
          paintButtons();
        });
      }

      // Short label beside the seat, and a full sentence for the status line and the handoff screen.
      function describeAction(rec) {
        const who = names[rec.p];
        const you = who === 'You';
        if (rec.type === 'fold') return ['Fold', who + (you ? ' fold.' : ' folds.')];
        if (rec.type === 'check') return ['Check', who + (you ? ' check.' : ' checks.')];
        if (rec.type === 'call') {
          const tail = rec.allIn ? ' and ' + (you ? 'are' : 'is') + ' all-in.' : '.';
          return [(rec.allIn ? 'All-in call ' : 'Call ') + rec.amount, who + (you ? ' call ' : ' calls ') + rec.amount + tail];
        }
        if (rec.allIn) return ['All-in ' + rec.to, who + (you ? ' go' : ' goes') + ' all-in for ' + rec.to + '.'];
        if (rec.opened) return ['Bet ' + rec.to, who + (you ? ' bet ' : ' bets ') + rec.to + '.'];
        return ['Raise to ' + rec.to, who + (you ? ' raise to ' : ' raises to ') + rec.to + '.'];
      }

      // "with a flush, ace high" but "with two pair, aces and eights".
      const withHand = (n) => 'with ' + (/^(Pair|Straight|Flush|Full|Royal)/.test(n) ? 'a ' : '') + n.toLowerCase();

      function resultText(r) {
        if (r.type === 'fold') return names[r.winner] + ' ' + verb(r.winner, 'win') + ' ' + r.pot + '.';
        if (r.winner == null) return 'Split pot of ' + r.pot + ': both have ' + r.names[0].toLowerCase() + '.';
        return names[r.winner] + ' ' + verb(r.winner, 'win') + ' ' + r.pot + ' ' + withHand(r.names[r.winner]) + '.';
      }

      // Online, the player who is waiting cannot see the table, so their cover says where things stand.
      // Everything in it is public.
      function publicNote() {
        const cardText = (c) => RANK_LABEL[c >> 2] + SUIT_GLYPH[c & 3];
        const parts = [lastMsg.replace(/\.$/, ''), 'Pot ' + (h.total[0] + h.total[1])];
        if (h.board.length) parts.push('Board ' + h.board.map(cardText).join(' '));
        parts.push('Stacks: ' + names[0] + ' ' + h.stacks[0] + ', ' + names[1] + ' ' + h.stacks[1]);
        return parts.join(' · ');
      }

      // ----- the match loop -----
      async function run() {
        while (ctx.alive) {
          const before = m.handNo ? blindsFor(m.handNo)[1] : 0;
          h = startHand(m);
          if (!ctx.cpu) viewer = null;
          tags = ['', ''];
          tags[h.btn] = 'Small blind ' + h.posted[h.btn];
          tags[1 - h.btn] = 'Big blind ' + h.posted[1 - h.btn];
          lastMsg = 'Hand ' + m.handNo + '. ' + names[h.btn] + (names[h.btn] === 'You' ? ' have' : ' has') + ' the button.';
          if (before && h.bb > before) lastMsg += ' Blinds are up to ' + h.sb + '/' + h.bb + '.';
          render();
          headline(before && h.bb > before ? 'Blinds are up' : '');

          while (!h.done) {
            if (h.toAct == null) {
              // Betting is closed: pause, then deal the next street or settle the pot.
              await ctx.wait(h.reveal ? 1000 : 600);
              if (!ctx.alive) return;
              const street = h.street;
              step(h);
              if (!h.done && h.street !== street) {
                tags = ['', ''];
                lastMsg += ' ' + ['', 'The flop is out.', 'The turn is out.', 'The river is out.'][h.street];
              }
              render();
              if (ctx.online && !h.done && h.toAct != null) {
                // Both players are watching: let the new cards be seen before one screen is covered again.
                headline(['', 'The flop', 'The turn', 'The river'][h.street]);
                await ctx.wait(1300);
                if (!ctx.alive) return;
              }
              continue;
            }
            const p = h.toAct;
            let a;
            if (ctx.isCpu(p)) {
              render();
              headline('Computer is thinking…');
              await ctx.wait(650 + Math.random() * 550);
              if (!ctx.alive) return;
              a = decide(h, p, ctx.opt.level);
            } else {
              if (!ctx.cpu && viewer !== p) {
                // Hide everything before the device changes hands.
                viewer = null;
                render();
                headline('');
                await ctx.handoff(p, ctx.online ? publicNote() : lastMsg);
                if (!ctx.alive) return;
                viewer = p;
              }
              render();
              headline(possessive(p) + ' turn');
              a = await humanAction();
              if (!ctx.alive) return;
            }
            act(h, a);
            const [label, sentence] = describeAction(h.last);
            tags[p] = label;
            lastMsg = sentence;
            // Online, once the betting round is closed the table is for both players to watch
            // (the next street, an all-in run-out or the result), so the hand goes face down first.
            const open = ctx.online && h.toAct == null;
            if (open) viewer = null;
            render();
            headline(sentence);
            if (open) ctx.share();
          }

          // After a fold nobody gets to see anything in a shared-device game.
          if (!ctx.cpu && h.result.type === 'fold') viewer = null;
          const text = (h.result.type === 'fold' ? lastMsg + ' ' : '') + resultText(h.result);
          const broke = m.stacks[0] === 0 ? 0 : m.stacks[1] === 0 ? 1 : -1;
          matchOver = broke >= 0;
          nextText.textContent = text;
          render();
          headline(text);
          ctx.share(); // the result is for both players (hole cards are down unless it was a showdown)
          if (matchOver) {
            const w = 1 - broke;
            ctx.end({ winner: w, text: names[w] + ' ' + verb(w, 'win') + ' the match in ' + m.handNo + (m.handNo === 1 ? ' hand' : ' hands') + '.' });
            return;
          }
          await new Promise((resolve) => {
            nextResolve = resolve;
            nextBtn.focus({ preventScroll: true });
          });
          if (!ctx.alive) return;
        }
      }

      run();
    },
  });
})();
