// Blackjack for Detour: two players at one table against a house dealer, play chips only.
// The first half (shoe, hand totals, the hand engine, the computer player) never touches the DOM,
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

  const START_CHIPS = 1000;
  const MIN_BET = 10;
  const DECKS = 6;
  const SHOE_SIZE = DECKS * 52;
  const RESHUFFLE_BELOW = 60;
  const DEAL_ORDER = [0, 1, 2, 0, 1, 2]; // 2 = dealer

  // Points for one card: 2-10 at face value, pictures 10, ace 11 (handTotal lowers it to 1 when needed).
  const cardValue = (c) => { const r = c >> 2; return r === 12 ? 11 : r >= 8 ? 10 : r + 2; };

  // Best total of a hand and whether an ace is still counting as 11 ("soft").
  function handTotal(cards) {
    let total = 0;
    let aces = 0;
    for (let i = 0; i < cards.length; i++) {
      const v = cardValue(cards[i]);
      total += v;
      if (v === 11) aces++;
    }
    while (total > 21 && aces > 0) { total -= 10; aces--; }
    return { total, soft: aces > 0 };
  }

  const isNatural = (hand) => hand.cards.length === 2 && !hand.fromSplit && handTotal(hand.cards).total === 21;
  const dealerHasBlackjack = (cards) => cards.length === 2 && handTotal(cards).total === 21;
  // Blackjack pays 3:2; odd bets round to whole chips (half a chip rounds up, in the player's favour).
  const blackjackWin = (bet) => Math.round(bet * 1.5);

  // ---------- shoe ----------
  function fillAndShuffle(shoe, skip) {
    const cards = [];
    for (let d = 0; d < DECKS; d++) for (let c = 0; c < 52; c++) cards.push(c);
    // Cards still on the table stay out of a mid-hand reshuffle.
    (skip || []).forEach((c) => { cards.splice(cards.indexOf(c), 1); });
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(shoe.rng() * (i + 1));
      const t = cards[i]; cards[i] = cards[j]; cards[j] = t;
    }
    shoe.cards = cards;
    shoe.shuffles++;
  }

  function newShoe(rng) {
    const shoe = { cards: [], rng, shuffles: 0 };
    fillAndShuffle(shoe);
    return shoe;
  }

  // ---------- match and hand engine ----------
  function newMatch(hands, rng) {
    const random = rng || Math.random;
    return { hands, handNo: 0, stacks: [START_CHIPS, START_CHIPS], shoe: newShoe(random), rng: random };
  }

  function startHand(m) {
    m.handNo++;
    let shuffled = m.handNo === 1;
    if (m.shoe.cards.length < RESHUFFLE_BELOW) { fillAndShuffle(m.shoe); shuffled = true; }
    return {
      m,
      no: m.handNo,
      phase: 'bet', // bet → deal → (peek) → play → dealer → done
      bettor: 0,
      seats: [{ hands: [], split: false }, { hands: [], split: false }],
      dealer: [],
      reveal: false, // the dealer's hole card is face up
      turn: null, // { p, hi } while a player hand is waiting for a decision
      dealt: 0,
      shuffled,
      dealerBlackjack: false,
      net: [0, 0], // chips won or lost this hand, per player
      done: false,
    };
  }

  function inPlay(h) {
    const out = h.dealer.slice();
    h.seats.forEach((s) => s.hands.forEach((hand) => out.push(...hand.cards)));
    return out;
  }

  function draw(h) {
    const shoe = h.m.shoe;
    // Practically unreachable (a hand starts with at least 60 cards), but never deal from an empty shoe.
    if (!shoe.cards.length) fillAndShuffle(shoe, inPlay(h));
    return shoe.cards.pop();
  }

  const clampBet = (m, p, amount) => Math.max(MIN_BET, Math.min(m.stacks[p], Math.round(amount) || 0));

  // The player whose turn it is to bet puts chips down. Bets leave the stack straight away.
  function placeBet(h, amount) {
    if (h.phase !== 'bet') return null;
    const p = h.bettor;
    const bet = clampBet(h.m, p, amount);
    h.m.stacks[p] -= bet;
    h.seats[p].hands = [{ cards: [], bet, doubled: false, fromSplit: false, done: false, bust: false, outcome: null, net: 0 }];
    h.bettor++;
    if (h.bettor === 2) { h.bettor = null; h.phase = 'deal'; }
    return { p, bet };
  }

  // Hand the turn to the next unfinished player hand, or to the dealer.
  function advance(h) {
    for (let p = 0; p < 2; p++) {
      const hands = h.seats[p].hands;
      for (let hi = 0; hi < hands.length; hi++) {
        if (!hands[hi].done) { h.turn = { p, hi }; h.phase = 'play'; return; }
      }
    }
    h.turn = null;
    h.phase = 'dealer';
  }

  function beginPlay(h) {
    // A two-card 21 needs no decision.
    h.seats.forEach((s) => { if (isNatural(s.hands[0])) s.hands[0].done = true; });
    advance(h);
  }

  function legal(h) {
    if (h.phase !== 'play') return null;
    const { p, hi } = h.turn;
    const seat = h.seats[p];
    const hand = seat.hands[hi];
    const two = hand.cards.length === 2;
    const afford = h.m.stacks[p] >= hand.bet;
    return {
      p, hi, hit: true, stand: true,
      double: two && afford,
      split: two && afford && !seat.split && (hand.cards[0] >> 2) === (hand.cards[1] >> 2),
    };
  }

  // Apply a decision ('hit' | 'stand' | 'double' | 'split') for the hand whose turn it is.
  function act(h, type) {
    const L = legal(h);
    if (!L || !L[type]) return null;
    const seat = h.seats[L.p];
    const hand = seat.hands[L.hi];
    const stacks = h.m.stacks;
    if (type === 'stand') {
      hand.done = true;
    } else if (type === 'hit' || type === 'double') {
      if (type === 'double') { stacks[L.p] -= hand.bet; hand.bet *= 2; hand.doubled = true; }
      hand.cards.push(draw(h));
      const t = handTotal(hand.cards).total;
      if (t > 21) hand.bust = true;
      // Nothing left to decide on a bust, on 21, or after the one card of a double.
      if (t >= 21 || type === 'double') hand.done = true;
    } else {
      stacks[L.p] -= hand.bet;
      seat.split = true;
      const aces = (hand.cards[0] >> 2) === 12;
      seat.hands = hand.cards.map((c) => {
        const cards = [c, draw(h)];
        // Split aces get one card each; any other split hand plays on unless it already shows 21.
        return { cards, bet: hand.bet, doubled: false, fromSplit: true, done: aces || handTotal(cards).total === 21, bust: false, outcome: null, net: 0 };
      });
    }
    advance(h);
    return { p: L.p, hi: L.hi, type };
  }

  function settle(h) {
    const d = handTotal(h.dealer).total;
    const dealerBust = d > 21;
    h.seats.forEach((seat, p) => {
      seat.hands.forEach((hand) => {
        const t = handTotal(hand.cards).total;
        let outcome;
        let back = 0; // chips returned to the stack, stake included
        if (hand.bust) outcome = 'bust';
        else if (isNatural(hand)) {
          if (h.dealerBlackjack) { outcome = 'push'; back = hand.bet; } else { outcome = 'blackjack'; back = hand.bet + blackjackWin(hand.bet); }
        } else if (h.dealerBlackjack) outcome = 'lose';
        else if (dealerBust || t > d) { outcome = 'win'; back = hand.bet * 2; } else if (t === d) { outcome = 'push'; back = hand.bet; } else outcome = 'lose';
        hand.outcome = outcome;
        hand.net = back - hand.bet;
        hand.done = true;
        h.m.stacks[p] += back;
        h.net[p] += hand.net;
      });
    });
    h.turn = null;
    h.phase = 'done';
    h.done = true;
  }

  // The dealer only has to draw if some hand is still waiting on the comparison.
  const dealerMustPlay = (h) => h.seats.some((s) => s.hands.some((hand) => !hand.bust && !isNatural(hand)));

  // Advance one visible beat of everything that is not a player decision: one dealt card,
  // the peek, the hole-card reveal, one dealer draw. The UI pauses between calls.
  function step(h) {
    if (h.phase === 'deal') {
      const who = DEAL_ORDER[h.dealt++];
      const c = draw(h);
      if (who === 2) h.dealer.push(c); else h.seats[who].hands[0].cards.push(c);
      if (h.dealt === DEAL_ORDER.length) {
        // The dealer peeks under an ace or a ten-value card; otherwise a blackjack is impossible.
        if (cardValue(h.dealer[0]) >= 10) h.phase = 'peek'; else beginPlay(h);
      }
    } else if (h.phase === 'peek') {
      if (dealerHasBlackjack(h.dealer)) { h.dealerBlackjack = true; h.reveal = true; settle(h); } else beginPlay(h);
    } else if (h.phase === 'dealer') {
      if (!h.reveal) {
        h.reveal = true;
        if (!dealerMustPlay(h) || handTotal(h.dealer).total >= 17) settle(h);
      } else {
        // Dealer draws to 17 and stands on every 17, soft 17 included.
        h.dealer.push(draw(h));
        if (handTotal(h.dealer).total >= 17) settle(h);
      }
    }
  }

  // After a finished hand: null to keep playing, or { winner: 0|1|null, reason: 'hands'|'out' }.
  function matchResult(m) {
    const [a, b] = m.stacks;
    const lead = a === b ? null : a > b ? 0 : 1;
    if (m.handNo >= m.hands) return { winner: lead, reason: 'hands' };
    const out0 = a < MIN_BET;
    const out1 = b < MIN_BET;
    if (out0 && out1) return { winner: lead, reason: 'out' };
    if (out0 || out1) return { winner: out0 ? 1 : 0, reason: 'out' };
    return null;
  }

  // ---------- computer player ----------
  // Basic strategy for six decks, dealer stands on soft 17, double after split allowed, one split, dealer peeks.
  // `up` is the dealer's up-card value (2..11).
  function basicStrategy(cards, up, canDouble, canSplit) {
    const { total, soft } = handTotal(cards);
    if (canSplit) {
      const v = cardValue(cards[0]);
      const split =
        v === 11 || v === 8 ? true
          : v === 9 ? up <= 9 && up !== 7
            : v === 7 ? up <= 7
              : v === 6 ? up <= 6
                : v === 4 ? up === 5 || up === 6
                  : v === 3 || v === 2 ? up <= 7
                    : false; // tens stand, fives play as a hard ten
      if (split) return 'split';
    }
    if (soft) {
      if (total >= 19) return 'stand';
      if (total === 18) {
        if (canDouble && up >= 3 && up <= 6) return 'double';
        return up <= 8 ? 'stand' : 'hit';
      }
      const from = total === 17 ? 3 : total >= 15 ? 4 : 5;
      return canDouble && up >= from && up <= 6 ? 'double' : 'hit';
    }
    if (total >= 17) return 'stand';
    if (total >= 13) return up <= 6 ? 'stand' : 'hit';
    if (total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
    if (canDouble) {
      if (total === 11 && up <= 10) return 'double';
      if (total === 10 && up <= 9) return 'double';
      if (total === 9 && up >= 3 && up <= 6) return 'double';
    }
    return 'hit';
  }

  function cpuAction(h, level, rng) {
    const L = legal(h);
    const cards = h.seats[L.p].hands[L.hi].cards;
    const likeDealer = handTotal(cards).total < 17 ? 'hit' : 'stand';
    if (level === 'easy') return likeDealer;
    // Normal slips into "just play like the dealer" now and then.
    if (level === 'normal' && (rng || Math.random)() < 0.15) return likeDealer;
    return basicStrategy(cards, cardValue(h.dealer[0]), L.double, L.split);
  }

  // Bet for player p. oppBet is the other player's bet if it is already on the table (bets are open).
  function cpuBet(m, p, level, rng, oppBet) {
    const stack = m.stacks[p];
    const fit = (v) => Math.max(MIN_BET, Math.min(stack, Math.round(v / 5) * 5));
    if (level === 'easy') return fit(50);
    if (level === 'normal') return fit([25, 50, 50, 75, 100][Math.floor((rng || Math.random)() * 5)]);
    const theirs = oppBet || 50;
    const diff = stack - (m.stacks[1 - p] + (oppBet || 0)); // > 0 when ahead
    const left = m.hands - m.handNo; // hands still to come after this one
    if (left === 0) {
      // Last hand. Behind: bet enough that a win overtakes even if the leader wins too.
      if (diff < 0) return fit(-diff + theirs + 5);
      if (diff === 0) return fit(theirs + 5);
      // Ahead: sit tight if the lead survives the leader losing and the chaser doubling up;
      // otherwise mirror the bet so the dealer's result moves both stacks the same way.
      return diff - MIN_BET > theirs * 2 ? MIN_BET : fit(theirs);
    }
    if (left <= 2) {
      if (diff < 0) return fit(Math.min(stack * 0.5, Math.max(stack * 0.12, -diff * 0.75)));
      if (diff > 0) return diff > theirs * 2 ? MIN_BET : fit(theirs);
      return fit(stack * 0.06);
    }
    if (diff < -0.15 * stack) return fit(stack * 0.1);
    if (diff > 0.15 * stack) return fit(stack * 0.03);
    return fit(stack * 0.05);
  }

  const engine = {
    START_CHIPS, MIN_BET, SHOE_SIZE, RESHUFFLE_BELOW,
    cardValue, handTotal, isNatural, dealerHasBlackjack, blackjackWin,
    newShoe, newMatch, startHand, placeBet, legal, act, step, settle, inPlay, matchResult,
    basicStrategy, cpuAction, cpuBet,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  if (typeof window === 'undefined' || !window.Duo) return;

  // ---------- table UI ----------
  const TAGS = { bust: 'Bust', blackjack: 'Blackjack', win: 'Win', push: 'Push', lose: 'Lose' };

  window.Duo.init({
    id: 'blackjack',
    title: 'Blackjack',
    accent: '#b3263c',
    accentDark: '#f07a8c',
    players: ['Player 1', 'Player 2'],
    options: [
      { id: 'hands', label: 'Match', value: '10', choices: [['10', '10 hands'], ['15', '15 hands'], ['20', '20 hands']] },
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    help:
      '<p>Two players sit at the same table and each play their own hand against the dealer, using play chips — just for fun. ' +
      'Both start with 1000 chips; after the last hand the bigger stack wins.</p>' +
      '<ul>' +
      '<li>Get closer to 21 than the dealer without going over. Pictures count 10, an ace counts 11 or 1 (a hand with an ace still counting 11 is “soft”).</li>' +
      '<li>Each hand, both players bet (at least 10) with the slider or the quick buttons, then <kbd>Enter</kbd>. Bets are open for both to see.</li>' +
      '<li>On your turn: <kbd>H</kbd> hit (take a card), <kbd>S</kbd> stand, <kbd>D</kbd> double (first two cards only: double the bet, take exactly one card), ' +
      '<kbd>P</kbd> split a pair of the same rank into two hands with a second bet.</li>' +
      '<li>You can split once per hand. Split aces get one card each, and 21 after a split is not a blackjack. You may double after a split.</li>' +
      '<li>The dealer checks for blackjack with an ace or ten showing, draws to 17 and stands on every 17. There is no insurance.</li>' +
      '<li>Blackjack (an ace and a ten-value card as your first two) pays 3 to 2, a win pays 1 to 1, and a push returns your bet.</li>' +
      '<li>A player who cannot cover the minimum bet is out, and the other player wins. <kbd>Enter</kbd> deals the next hand.</li>' +
      '</ul>',

    start(ctx) {
      const el = ctx.el;
      const names = ctx.names;
      const m = newMatch(Number(ctx.opt.hands) || 10);
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const beat = (ms) => ctx.wait(calm ? Math.min(ms, 260) : ms);
      const verb = (i, base) => (names[i] === 'You' ? base : base + 's');
      let h = null;
      let seen = new Set(); // cards already on screen, so only new ones animate
      let pendingBet = null; // { resolve, p } while a human is choosing a bet
      let pendingAct = null; // { resolve, L } while a human is choosing an action
      let nextResolve = null;
      let betAmount = 50;
      const lastBet = [50, 50];
      let note = '';

      // ----- static structure -----
      const table = el('div', 'blackjack-table');
      const dealerBox = el('div', 'blackjack-dealer');
      const dealerHead = el('div', 'blackjack-head');
      const dealerTotal = el('span', 'blackjack-total');
      dealerHead.append(el('span', 'blackjack-name', 'Dealer'), dealerTotal);
      const dealerCards = el('div', 'blackjack-cards');
      const noteEl = el('div', 'blackjack-note');
      noteEl.setAttribute('aria-live', 'polite');
      dealerBox.append(dealerHead, dealerCards, noteEl);
      const seatsBox = el('div', 'blackjack-seats');
      const seats = [0, 1].map((i) => {
        const box = el('div', 'blackjack-seat blackjack-seat' + i);
        const head = el('div', 'blackjack-head');
        const stack = el('span', 'blackjack-stack');
        head.append(el('span', 'blackjack-name', names[i]), stack);
        const hands = el('div', 'blackjack-hands');
        box.append(head, hands);
        seatsBox.append(box);
        return { box, stack, hands };
      });
      table.append(dealerBox, seatsBox);

      const panel = el('div', 'blackjack-panel');
      const betBox = el('div', 'blackjack-betting');
      const betPrompt = el('p', 'blackjack-prompt');
      const slider = el('input', 'blackjack-slider');
      slider.type = 'range';
      slider.step = '5';
      slider.setAttribute('aria-label', 'Bet size');
      const quick = el('div', 'blackjack-quick');
      const quickBtns = [['10', () => 10], ['50', () => 50], ['100', () => 100], ['½', (s) => Math.floor(s / 2)], ['Max', (s) => s]].map(([label, fn]) => {
        const b = el('button', 'blackjack-chipbtn', label);
        b.type = 'button';
        if (label === '½') b.setAttribute('aria-label', 'Half your chips');
        b.addEventListener('click', () => { if (pendingBet) setBet(fn(m.stacks[pendingBet.p])); });
        quick.append(b);
        return { b, fn };
      });
      const betBtn = el('button', 'primary blackjack-go');
      betBtn.type = 'button';
      betBtn.addEventListener('click', () => confirmBet());
      slider.addEventListener('input', () => setBet(Number(slider.value)));
      betBox.append(betPrompt, slider, quick, betBtn);

      const actBox = el('div', 'blackjack-actions');
      const actBtns = {};
      [['hit', 'Hit'], ['stand', 'Stand'], ['double', 'Double'], ['split', 'Split']].forEach(([type, label]) => {
        const b = el('button', 'blackjack-btn blackjack-' + type, label);
        b.type = 'button';
        b.addEventListener('click', () => choose(type));
        actBtns[type] = b;
        actBox.append(b);
      });

      const nextBox = el('div', 'blackjack-next');
      const resultEl = el('p', 'blackjack-result');
      const nextBtn = el('button', 'primary', 'Next hand');
      nextBtn.type = 'button';
      nextBtn.addEventListener('click', () => {
        if (!nextResolve) return;
        const r = nextResolve;
        nextResolve = null;
        r();
      });
      nextBox.append(resultEl, nextBtn);
      panel.append(betBox, actBox, nextBox);
      ctx.stage.append(table, panel);

      ctx.on(window, 'keydown', (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
        if (e.code === 'KeyH') choose('hit');
        else if (e.code === 'KeyS') choose('stand');
        else if (e.code === 'KeyD') choose('double');
        else if (e.code === 'KeyP') choose('split');
        else if (e.code === 'Enter' && (pendingBet || nextResolve)) {
          // Handle it here so a focused button does not also fire its own click.
          e.preventDefault();
          if (pendingBet) confirmBet(); else nextBtn.click();
        }
      });

      // ----- drawing -----
      function cardEl(c, faceUp, key) {
        const slot = el('div', 'blackjack-slot');
        let d;
        if (!faceUp) {
          d = el('div', 'blackjack-card blackjack-back');
          d.setAttribute('role', 'img');
          d.setAttribute('aria-label', 'Face-down card');
        } else {
          const s = c & 3;
          d = el('div', 'blackjack-card' + (s === 1 || s === 2 ? ' blackjack-red' : ''));
          d.setAttribute('role', 'img');
          d.setAttribute('aria-label', ONE[c >> 2] + ' of ' + SUIT_NAME[s]);
          d.append(el('b', '', RANK_LABEL[c >> 2]), el('span', '', SUIT_GLYPH[s]));
        }
        if (!seen.has(key)) { seen.add(key); d.classList.add('blackjack-dealt'); }
        slot.append(d);
        return slot;
      }

      function emptySlots(box) {
        for (let i = 0; i < 2; i++) {
          const slot = el('div', 'blackjack-slot');
          slot.append(el('div', 'blackjack-card blackjack-empty'));
          box.append(slot);
        }
      }

      function totalText(cards) {
        if (!cards.length) return '';
        const t = handTotal(cards);
        return (t.soft && t.total < 21 ? 'soft ' : '') + t.total;
      }

      function tagFor(hand) {
        if (hand.outcome) return hand.outcome;
        if (hand.bust) return 'bust';
        if (isNatural(hand)) return 'blackjack';
        return '';
      }

      function render() {
        // Dealer
        dealerCards.textContent = '';
        if (!h.dealer.length) emptySlots(dealerCards);
        h.dealer.forEach((c, i) => {
          const up = i === 0 || h.reveal;
          dealerCards.append(cardEl(c, up, 'd:' + i + ':' + (up ? c : 'x')));
        });
        const shown = h.reveal ? h.dealer : h.dealer.slice(0, 1);
        dealerTotal.textContent = totalText(shown);
        dealerTotal.hidden = !shown.length;
        const dBust = h.reveal && handTotal(h.dealer).total > 21;
        dealerBox.classList.toggle('blackjack-dbust', dBust);
        noteEl.textContent = h.dealerBlackjack ? 'Dealer has blackjack' : dBust ? 'Dealer busts' : note;

        // Players
        seats.forEach((s, p) => {
          s.stack.textContent = String(m.stacks[p]);
          ctx.setScore(p, m.stacks[p]);
          s.hands.textContent = '';
          const hands = h.seats[p].hands;
          s.box.classList.toggle('blackjack-turn', (h.turn && h.turn.p === p) || (h.phase === 'bet' && h.bettor === p));
          if (!hands.length) {
            const box = el('div', 'blackjack-hand');
            const cards = el('div', 'blackjack-cards');
            emptySlots(cards);
            const meta = el('div', 'blackjack-meta');
            meta.append(el('span', 'blackjack-wait', h.phase === 'bet' && h.bettor === p ? 'Betting…' : 'No bet yet'));
            box.append(cards, meta);
            s.hands.append(box);
            return;
          }
          hands.forEach((hand, hi) => {
            const active = h.turn && h.turn.p === p && h.turn.hi === hi;
            const tag = tagFor(hand);
            const box = el('div', 'blackjack-hand' + (active ? ' blackjack-active' : '') + (tag ? ' blackjack-is-' + tag : ''));
            const cards = el('div', 'blackjack-cards');
            if (!hand.cards.length) emptySlots(cards);
            hand.cards.forEach((c, ci) => cards.append(cardEl(c, true, p + ':' + hi + ':' + ci + ':' + c)));
            if (tag) cards.append(el('span', 'blackjack-tag', TAGS[tag]));
            const meta = el('div', 'blackjack-meta');
            if (hand.cards.length) meta.append(el('span', 'blackjack-total', totalText(hand.cards)));
            const bet = el('span', 'blackjack-bet', String(hand.bet));
            bet.setAttribute('aria-label', 'Bet ' + hand.bet + (hand.doubled ? ', doubled' : ''));
            meta.append(bet);
            if (hand.doubled) meta.append(el('span', 'blackjack-x2', '×2'));
            box.append(cards, meta);
            s.hands.append(box);
          });
        });
      }

      function showPanel(which) {
        betBox.hidden = which !== 'bet';
        actBox.hidden = which !== 'act';
        nextBox.hidden = which !== 'next';
      }

      function paintActions() {
        const L = pendingAct ? pendingAct.L : null;
        Object.keys(actBtns).forEach((type) => { actBtns[type].disabled = !L || !L[type]; });
      }

      // ----- human input -----
      function setBet(v) {
        if (!pendingBet) return;
        betAmount = clampBet(m, pendingBet.p, v);
        slider.value = String(betAmount);
        const all = betAmount === m.stacks[pendingBet.p];
        betBtn.textContent = 'Bet ' + betAmount + (all ? ' (all your chips)' : '');
      }

      function confirmBet() {
        if (!pendingBet) return;
        const r = pendingBet.resolve;
        pendingBet = null;
        r(betAmount);
      }

      function humanBet(p) {
        return new Promise((resolve) => {
          pendingBet = { resolve, p };
          const stack = m.stacks[p];
          betPrompt.textContent = (names[p] === 'You' ? 'Your bet' : names[p] + '’s bet') + ' — ' + stack + ' chips';
          slider.min = String(MIN_BET);
          slider.max = String(stack);
          slider.disabled = stack <= MIN_BET;
          quickBtns.forEach(({ b, fn }) => { const v = fn(stack); b.disabled = v < MIN_BET || v > stack; });
          setBet(lastBet[p]);
          showPanel('bet');
        });
      }

      function choose(type) {
        if (!pendingAct || !pendingAct.L[type]) return;
        const r = pendingAct.resolve;
        pendingAct = null;
        paintActions();
        r(type);
      }

      function humanAction() {
        return new Promise((resolve) => {
          pendingAct = { resolve, L: legal(h) };
          paintActions();
        });
      }

      function waitForNext() {
        return new Promise((resolve) => {
          nextResolve = resolve;
          nextBtn.hidden = false;
          showPanel('next');
          nextBtn.focus({ preventScroll: true });
        });
      }

      // ----- words -----
      const handLine = () => 'Hand ' + h.no + ' of ' + m.hands;

      function resultText() {
        const d = handTotal(h.dealer).total;
        // Under 17 means every hand was already decided, so the dealer never drew.
        const parts = [h.dealerBlackjack ? 'Dealer has blackjack.' : d > 21 ? 'Dealer busts with ' + d + '.' : d < 17 ? 'Dealer stays on ' + d + '.' : 'Dealer has ' + d + '.'];
        [0, 1].forEach((p) => {
          const n = h.net[p];
          const bj = h.seats[p].hands.some((hand) => hand.outcome === 'blackjack');
          if (n > 0) parts.push(names[p] + ' ' + verb(p, 'win') + ' ' + n + (bj ? ' with a blackjack.' : '.'));
          else if (n < 0) parts.push(names[p] + ' ' + verb(p, 'lose') + ' ' + -n + '.');
          else parts.push(names[p] + ' ' + (names[p] === 'You' ? 'break' : 'breaks') + ' even.');
        });
        return parts.join(' ');
      }

      function finish(res) {
        const [a, b] = m.stacks;
        const w = res.winner;
        let text;
        if (res.reason === 'out' && w != null) {
          const l = 1 - w;
          text = names[l] + ' ' + (names[l] === 'You' ? 'are' : 'is') + ' out of chips. ' + names[w] + ' ' + verb(w, 'win') + '!';
        } else if (w == null) {
          text = 'Level on ' + a + ' chips each. It’s a draw.';
        } else {
          text = names[w] + ' ' + verb(w, 'win') + ', ' + Math.max(a, b) + ' chips to ' + Math.min(a, b) + '.';
        }
        ctx.setStatus(handLine() + ' — match over');
        ctx.end({ winner: w, text });
      }

      // ----- the match loop -----
      async function run() {
        while (ctx.alive) {
          h = startHand(m);
          seen = new Set();
          note = '';
          showPanel('act');
          paintActions();
          if (h.shuffled) {
            note = 'Shuffling the shoe…';
            ctx.setTurn(null);
            ctx.setStatus(handLine() + ' — shuffling');
            render();
            await beat(900);
            if (!ctx.alive) return;
            note = '';
          }

          // Bets, player 0 first. They are open information, so no pass-the-device screen.
          for (let p = 0; p < 2; p++) {
            ctx.setTurn(p);
            ctx.setStatus(handLine() + ' — ' + names[p] + ' to bet');
            render();
            let amount;
            if (ctx.isCpu(p)) {
              showPanel('act');
              await ctx.wait(700);
              if (!ctx.alive) return;
              amount = cpuBet(m, p, ctx.opt.level, m.rng, h.seats[0].hands[0].bet);
            } else {
              amount = await humanBet(p);
              if (!ctx.alive) return;
            }
            lastBet[p] = placeBet(h, amount).bet;
          }
          showPanel('act');
          ctx.setTurn(null);
          ctx.setStatus(handLine() + ' — dealing');
          render();

          while (!h.done) {
            if (h.phase === 'play') {
              const { p, hi } = h.turn;
              const many = h.seats[p].hands.length > 1 ? ' (hand ' + (hi + 1) + ' of 2)' : '';
              ctx.setTurn(p);
              ctx.setStatus(handLine() + ' — ' + (names[p] === 'You' ? 'your move' : names[p] + ' to act') + many);
              render();
              let type;
              if (ctx.isCpu(p)) {
                await ctx.wait(800);
                if (!ctx.alive) return;
                type = cpuAction(h, ctx.opt.level, m.rng);
              } else {
                type = await humanAction();
                if (!ctx.alive) return;
              }
              act(h, type);
              render();
              continue;
            }
            if (h.phase === 'peek') {
              note = 'Dealer checks for blackjack…';
              render();
              await beat(800);
            } else if (h.phase === 'dealer') {
              ctx.setTurn(null);
              ctx.setStatus(handLine() + ' — dealer’s turn');
              await beat(h.reveal ? 750 : 600);
            } else {
              await beat(330);
            }
            if (!ctx.alive) return;
            note = '';
            step(h);
            render();
          }

          ctx.setTurn(null);
          ctx.setStatus(handLine() + ' — ' + (h.net[0] === h.net[1] ? 'settled' : 'paid out'));
          resultEl.textContent = resultText();
          const res = matchResult(m);
          if (res) {
            nextBtn.hidden = true;
            showPanel('next');
            finish(res);
            return;
          }
          await waitForNext();
          if (!ctx.alive) return;
        }
      }

      run();
    },
  });
})();
