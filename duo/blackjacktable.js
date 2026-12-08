// Blackjack Table: 2 to 8 players, each on their own device, all against one house dealer, with
// play chips only. Rooms, seats and connections are party.js. The rules and the computer player
// at the top never touch the DOM, so they can be run in node.
(() => {
  'use strict';

  // ---------- rules ----------
  // A card is an integer 0..51: rank = c >> 2 (0 = two … 12 = ace), suit = c & 3.
  const START_CHIPS = 1000;
  const MIN_BET = 10;
  const DECKS = 6;
  const ROUNDS = 10;

  const cardValue = (c) => { const r = c >> 2; return r === 12 ? 11 : r >= 8 ? 10 : r + 2; };

  // Best total of a hand and whether an ace is still counting as 11 ("soft").
  function handTotal(cards) {
    let total = 0;
    let aces = 0;
    cards.forEach((c) => { const v = cardValue(c); total += v; if (v === 11) aces += 1; });
    while (total > 21 && aces > 0) { total -= 10; aces -= 1; }
    return { total, soft: aces > 0 };
  }

  const isNatural = (hand) => hand.cards.length === 2 && !hand.fromSplit && handTotal(hand.cards).total === 21;

  function newTable(n, rng = Math.random) {
    return {
      n, rng,
      players: Array.from({ length: n }, () => ({ chips: START_CHIPS, out: false, bet: 0, last: 50, hands: [], delta: 0 })),
      shoe: [], dealer: [], hole: true, handNo: 0,
    };
  }

  function draw(t) {
    if (!t.shoe.length) {
      for (let d = 0; d < DECKS; d++) for (let c = 0; c < 52; c++) t.shoe.push(c);
      for (let i = t.shoe.length - 1; i > 0; i--) {
        const j = Math.floor(t.rng() * (i + 1));
        [t.shoe[i], t.shoe[j]] = [t.shoe[j], t.shoe[i]];
      }
    }
    return t.shoe.pop();
  }

  // Start a hand: who is still in, fresh shoe when it runs low. Bets come next.
  function openHand(t) {
    t.handNo += 1;
    if (t.shoe.length < 80) t.shoe = [];
    t.dealer = [];
    t.hole = true;
    t.players.forEach((p) => {
      if (p.chips < MIN_BET) p.out = true;
      p.bet = 0;
      p.hands = [];
      p.delta = 0;
    });
  }

  function placeBet(t, i, amount) {
    const p = t.players[i];
    const bet = Math.max(MIN_BET, Math.min(p.chips, Math.round(Number(amount) || MIN_BET)));
    p.bet = bet;
    p.last = bet;
    p.chips -= bet;
    p.delta = -bet;
  }

  function deal(t) {
    t.players.forEach((p) => { if (!p.out) p.hands = [{ cards: [], bet: p.bet, fromSplit: false, done: false, result: '' }]; });
    for (let round = 0; round < 2; round++) {
      t.players.forEach((p) => { if (!p.out) p.hands[0].cards.push(draw(t)); });
      t.dealer.push(draw(t));
    }
    t.players.forEach((p) => { if (!p.out && isNatural(p.hands[0])) p.hands[0].done = true; });
  }

  const dealerBlackjack = (t) => t.dealer.length === 2 && handTotal(t.dealer).total === 21;

  function options(t, i, hi) {
    const p = t.players[i];
    const hand = p.hands[hi];
    const two = hand.cards.length === 2;
    return {
      double: two && p.chips >= hand.bet,
      split: two && p.hands.length === 1 && p.chips >= hand.bet && cardValue(hand.cards[0]) === cardValue(hand.cards[1]),
    };
  }

  function act(t, i, hi, type) {
    const p = t.players[i];
    const hand = p.hands[hi];
    const can = options(t, i, hi);
    if (type === 'split' && can.split) {
      const aces = hand.cards[0] >> 2 === 12;
      const second = { cards: [hand.cards.pop()], bet: hand.bet, fromSplit: true, done: false, result: '' };
      hand.fromSplit = true;
      p.chips -= hand.bet;
      p.delta -= hand.bet;
      p.hands.push(second);
      hand.cards.push(draw(t));
      second.cards.push(draw(t));
      // Split aces get one card each.
      p.hands.forEach((h) => { if (aces || handTotal(h.cards).total === 21) h.done = true; });
      return 'split';
    }
    if (type === 'double' && can.double) {
      p.chips -= hand.bet;
      p.delta -= hand.bet;
      hand.bet *= 2;
      hand.cards.push(draw(t));
      hand.done = true;
      return 'double';
    }
    if (type === 'hit') {
      hand.cards.push(draw(t));
      if (handTotal(hand.cards).total >= 21) hand.done = true;
      return 'hit';
    }
    hand.done = true;
    return 'stand';
  }

  // Does the dealer need to draw at all? Only if some hand is still standing.
  const anyLive = (t) => t.players.some((p) => p.hands.some((h) => handTotal(h.cards).total <= 21 && !isNatural(h)));

  function settle(t) {
    const d = handTotal(t.dealer).total;
    const dBJ = dealerBlackjack(t);
    t.players.forEach((p) => {
      p.hands.forEach((h) => {
        const total = handTotal(h.cards).total;
        let back = 0;
        if (total > 21) h.result = 'bust';
        else if (isNatural(h)) {
          if (dBJ) { h.result = 'push'; back = h.bet; } else { h.result = 'blackjack'; back = h.bet + Math.ceil(h.bet * 1.5); }
        } else if (dBJ) h.result = 'lose';
        else if (d > 21 || total > d) { h.result = 'win'; back = h.bet * 2; }
        else if (total === d) { h.result = 'push'; back = h.bet; }
        else h.result = 'lose';
        p.chips += back;
        p.delta += back;
      });
    });
  }

  // ---------- computer player ----------
  // Basic strategy; the easier levels make more mistakes.
  function basic(cards, up, can) {
    const { total, soft } = handTotal(cards);
    const u = cardValue(up);
    if (can.split) {
      const v = cardValue(cards[0]);
      const r = cards[0] >> 2;
      if (r === 12 || v === 8) return 'split';
      if (v === 9 && u !== 7 && u <= 9) return 'split';
      if ((v === 7 || v === 2 || v === 3) && u <= 7) return 'split';
      if (v === 6 && u <= 6) return 'split';
    }
    if (soft) {
      if (total >= 19) return 'stand';
      if (total === 18) return can.double && u >= 3 && u <= 6 ? 'double' : u <= 8 ? 'stand' : 'hit';
      return can.double && u >= 5 && u <= 6 ? 'double' : 'hit';
    }
    if (total >= 17) return 'stand';
    if (total >= 13) return u <= 6 ? 'stand' : 'hit';
    if (total === 12) return u >= 4 && u <= 6 ? 'stand' : 'hit';
    if (total === 11) return can.double ? 'double' : 'hit';
    if (total === 10) return can.double && u <= 9 ? 'double' : 'hit';
    if (total === 9) return can.double && u >= 3 && u <= 6 ? 'double' : 'hit';
    return 'hit';
  }

  function botAction(t, i, hi, level, rng = Math.random) {
    const hand = t.players[i].hands[hi];
    const slip = level === 'easy' ? 0.25 : level === 'hard' ? 0 : 0.08;
    // A slip is playing like the dealer: hit anything under 17.
    if (rng() < slip) return handTotal(hand.cards).total < 17 ? 'hit' : 'stand';
    return basic(hand.cards, t.dealer[0], options(t, i, hi));
  }

  function botBet(t, i, rng = Math.random) {
    const chips = t.players[i].chips;
    const want = Math.round((chips * (0.04 + rng() * 0.08)) / 10) * 10;
    return Math.max(MIN_BET, Math.min(chips, want));
  }

  const Logic = { handTotal, isNatural, newTable, openHand, placeBet, deal, dealerBlackjack, options, act, anyLive, settle, draw, basic, botAction, botBet, START_CHIPS, MIN_BET, ROUNDS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Logic; return; }

  const { el, button, clamp } = window.Party;
  const RANK_LABEL = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const RANK_NAME = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  const SUIT_GLYPH = ['♠︎', '♥︎', '♦︎', '♣︎'];
  const SUIT_NAME = ['spades', 'hearts', 'diamonds', 'clubs'];

  // ---------- the game, on the hosting device ----------

  function host(ctx) {
    const t = newTable(ctx.n);
    let phase = 'bet';   // 'bet' | 'play' | 'dealer' | 'done'
    let turn = -1;
    let turnHand = 0;
    let msg = '';

    function view() {
      return {
        handNo: t.handNo, rounds: ROUNDS, phase, turn, turnHand, msg,
        // The dealer's second card stays face down (-1) until the players have finished.
        dealer: t.dealer.map((c, k) => (t.hole && k === 1 ? -1 : c)),
        players: t.players.map((p) => ({
          chips: p.chips, out: p.out, bet: p.bet, delta: p.delta,
          hands: p.hands.map((h) => ({ cards: h.cards.slice(), bet: h.bet, result: h.result })),
        })),
      };
    }

    const signed = (x) => (x > 0 ? '+' + x : x < 0 ? '−' + (-x) : 'even');

    async function betting() {
      phase = 'bet';
      turn = -1;
      msg = 'Place your bets.';
      const waits = [];
      t.players.forEach((p, i) => {
        if (p.out) return;
        if (ctx.isBot(i)) { placeBet(t, i, botBet(t, i)); return; }
        const info = { kind: 'bet', min: MIN_BET, max: p.chips, last: clamp(p.last, MIN_BET, p.chips) };
        waits.push(ctx.ask(i, { info, auto: () => ({ bet: info.last }), ms: ctx.humans() > 1 ? 30000 : 0, quiet: true }).then((a) => {
          if (!ctx.alive()) return;
          placeBet(t, i, a && Number.isFinite(a.bet) ? a.bet : info.last);
          ctx.sync();
        }));
      });
      ctx.sync();
      await Promise.all(waits);
    }

    async function playerTurns() {
      phase = 'play';
      for (let i = 0; i < ctx.n; i++) {
        const p = t.players[i];
        for (let hi = 0; hi < p.hands.length; hi++) {
          while (ctx.alive() && !p.hands[hi].done) {
            turn = i;
            turnHand = hi;
            let type;
            if (ctx.isBot(i)) {
              ctx.sync();
              await ctx.sleep(650 + Math.random() * 450);
              if (!ctx.alive()) return;
              type = botAction(t, i, hi, ctx.level);
            } else {
              const a = await ctx.ask(i, { info: { kind: 'play', hand: hi, can: options(t, i, hi) }, auto: () => ({ type: 'stand' }) });
              if (!ctx.alive()) return;
              type = a && typeof a.type === 'string' ? a.type : 'stand';
            }
            const did = act(t, i, hi, type);
            const total = handTotal(p.hands[hi].cards).total;
            msg = ctx.name(i) + (did === 'hit' ? ' hits' : did === 'stand' ? ' stands' : did === 'double' ? ' doubles' : ' splits') +
              (did === 'split' ? '.' : total > 21 ? ' and busts with ' + total + '.' : did === 'stand' ? ' on ' + total + '.' : ': ' + total + '.');
            ctx.sync();
            if (total > 21) await ctx.sleep(500);
          }
        }
      }
      turn = -1;
    }

    async function run() {
      while (ctx.alive()) {
        openHand(t);
        if (t.players.every((p) => p.out)) break;
        await betting();
        if (!ctx.alive()) return;
        deal(t);
        phase = 'play';
        msg = 'Cards are dealt.';
        ctx.sync();
        await ctx.sleep(900);
        if (!ctx.alive()) return;

        if (dealerBlackjack(t)) {
          t.hole = false;
          msg = 'The dealer has blackjack.';
        } else {
          await playerTurns();
          if (!ctx.alive()) return;
          phase = 'dealer';
          t.hole = false;
          msg = 'The dealer shows ' + handTotal(t.dealer).total + '.';
          ctx.sync();
          await ctx.sleep(900);
          while (ctx.alive() && anyLive(t) && handTotal(t.dealer).total < 17) {
            t.dealer.push(draw(t));
            const d = handTotal(t.dealer).total;
            msg = 'The dealer draws: ' + d + (d > 21 ? ', bust!' : '.');
            ctx.sync();
            await ctx.sleep(900);
          }
          if (!ctx.alive()) return;
        }
        settle(t);
        phase = 'done';
        const d = handTotal(t.dealer).total;
        const lines = t.players.map((p, i) => (p.hands.length ? ctx.name(i) + ' ' + signed(p.delta) : '')).filter(Boolean);
        const text = (dealerBlackjack(t) ? 'Dealer has blackjack. ' : d > 21 ? 'Dealer busts. ' : 'Dealer has ' + d + '. ') + lines.join(', ') + '.';
        msg = text;

        const alive = t.players.filter((p) => p.chips >= MIN_BET).length;
        const last = t.handNo >= ROUNDS || alive === 0 || (ctx.n > 1 && alive <= 1 && t.players.some((p) => p.chips < MIN_BET));
        if (last) {
          const best = Math.max.apply(null, t.players.map((p) => p.chips));
          const top = t.players.map((p, i) => (p.chips === best ? i : -1)).filter((i) => i >= 0);
          const end = best === 0 ? 'Everyone is out of chips: the house wins.'
            : top.length > 1 ? top.map((i) => ctx.name(i)).join(' and ') + ' tie with ' + best + ' chips.'
              : ctx.name(top[0]) + ' wins the table with ' + best + ' chips.';
          ctx.finish(best > 0 && top.length === 1 ? top[0] : null, text + ' ' + end);
          return;
        }
        await ctx.pause(9000, text, 'Next hand');
      }
      if (ctx.alive()) ctx.finish(null, 'Everyone is out of chips: the house wins.');
    }

    return { run, view };
  }

  // ---------- drawing, on every device ----------

  const RESULT = { win: 'Win', lose: 'Lose', bust: 'Bust', push: 'Push', blackjack: 'Blackjack!' };

  function build(ui) {
    let s = null;
    let betKey = '';
    let betAmount = MIN_BET;

    const table = el('div', 'bj-table');
    const dealerEl = el('div', 'bj-dealer');
    const othersEl = el('div', 'pt-others');
    const meSlot = el('div');
    table.append(dealerEl, othersEl, meSlot);

    const panel = el('div', 'bj-panel');
    const betting = el('div', 'bj-betting');
    const prompt = el('p', 'bj-prompt');
    const slider = el('input', 'bj-slider');
    slider.type = 'range';
    slider.step = '10';
    slider.setAttribute('aria-label', 'Bet');
    slider.addEventListener('input', () => setBet(Number(slider.value)));
    const quick = el('div', 'bj-quick');
    const quickBtns = [['min', 'Min'], ['-', '−50'], ['+', '+50'], ['half', 'Half'], ['max', 'All in']].map(([key, label]) => {
      const b = button('bj-chipbtn', label, () => {
        const a = ask('bet');
        if (!a) return;
        setBet(key === 'min' ? a.min : key === 'max' ? a.max : key === 'half' ? Math.round(a.max / 20) * 10 : betAmount + (key === '+' ? 50 : -50));
      });
      quick.append(b);
      return b;
    });
    const goBtn = button('primary bj-go', 'Bet', () => { if (ask('bet')) { ui.send({ bet: betAmount }); render(s); } });
    betting.append(prompt, slider, quick, goBtn);
    const actions = el('div', 'bj-actions');
    const btns = {};
    [['hit', 'Hit'], ['stand', 'Stand'], ['double', 'Double'], ['split', 'Split']].forEach(([type, label]) => {
      btns[type] = button('bj-btn bj-' + type, label, () => choose(type));
      actions.append(btns[type]);
    });
    panel.append(betting, actions);
    ui.root.append(table, panel);

    const ask = (kind) => (s && s.phase === 'play' && s.ask && s.ask.kind === kind ? s.ask : null);

    function setBet(v) {
      const a = ask('bet');
      if (!a) return;
      betAmount = clamp(Math.round(v), a.min, a.max);
      slider.value = String(betAmount);
      goBtn.textContent = 'Bet ' + betAmount;
    }

    function choose(type) {
      const a = ask('play');
      if (!a || ((type === 'double' || type === 'split') && !(a.can && a.can[type]))) return;
      ui.send({ type });
      render(s);
    }

    function cardEl(c) {
      const slot = el('div', 'bj-slot');
      if (!Number.isInteger(c) || c < 0 || c > 51) {
        const b = el('div', 'bj-card bj-back');
        b.setAttribute('aria-label', 'Face-down card');
        slot.append(b);
        return slot;
      }
      const suit = c & 3;
      const d = el('div', 'bj-card' + (suit === 1 || suit === 2 ? ' bj-red' : ''));
      d.setAttribute('role', 'img');
      d.setAttribute('aria-label', RANK_NAME[c >> 2] + ' of ' + SUIT_NAME[suit]);
      d.append(el('b', '', RANK_LABEL[c >> 2]), el('span', '', SUIT_GLYPH[suit]));
      slot.append(d);
      return slot;
    }

    function totalText(cards) {
      const shown = cards.filter((c) => Number.isInteger(c) && c >= 0 && c <= 51);
      if (!shown.length) return '';
      const { total, soft } = handTotal(shown);
      return (soft && total < 21 ? 'Soft ' : '') + total;
    }

    function handEl(h, active) {
      const d = el('div', 'bj-hand' + (active ? ' bj-active' : '') + (h.result ? ' bj-is-' + h.result : ''));
      const cards = el('div', 'bj-cards');
      (Array.isArray(h.cards) ? h.cards : []).slice(0, 12).forEach((c) => cards.append(cardEl(c)));
      const natural = h.cards.length === 2 && !h.result && handTotal(h.cards).total === 21;
      d.append(cards, el('div', 'bj-meta', (RESULT[h.result] || (natural ? '21' : totalText(h.cards))) + ' · bet ' + h.bet));
      return d;
    }

    function seatEl(g, p, mine) {
      const pl = g.players[p];
      const who = s.seats[p];
      const d = el('div', 'pt-seat' + (mine ? ' bj-me' : ''));
      if (g.turn === p) d.classList.add('pt-turn');
      if (pl.out) d.classList.add('pt-out');
      if (s.winner === p) d.classList.add('pt-win');
      const head = el('div', 'pt-head');
      head.append(el('span', 'pt-name', who.name), el('span', 'pt-stack', pl.out && !pl.hands.length ? 'Out' : String(pl.chips)));
      d.append(head);
      const hands = el('div', 'bj-hands');
      pl.hands.forEach((h, hi) => hands.append(handEl(h, g.turn === p && g.turnHand === hi && g.phase === 'play')));
      d.append(hands);
      let tag = '';
      if (!pl.hands.length && !pl.out) tag = g.phase === 'bet' ? (pl.bet ? 'Bet ' + pl.bet : 'Betting…') : '';
      if (g.phase === 'done' && pl.hands.length) tag = pl.delta > 0 ? '+' + pl.delta : pl.delta < 0 ? '−' + (-pl.delta) : 'Even';
      if (!tag && who.away) tag = 'Away';
      d.append(el('div', 'pt-tag', tag));
      return d;
    }

    function render(state) {
      s = state;
      const g = s.g;
      const n = s.seats.length;

      dealerEl.textContent = '';
      const dCards = el('div', 'bj-cards');
      g.dealer.slice(0, 12).forEach((c) => dCards.append(cardEl(c)));
      if (!g.dealer.length) dCards.append(el('div', 'bj-card bj-empty'), el('div', 'bj-card bj-empty'));
      dealerEl.append(el('div', 'pt-name', 'Dealer' + (g.dealer.length ? ' · ' + totalText(g.dealer) : '')), dCards);

      othersEl.textContent = '';
      for (let k = 1; k < n; k++) othersEl.append(seatEl(g, (s.you + k) % n, false));
      meSlot.textContent = '';
      meSlot.append(seatEl(g, s.you, true));

      const bet = ask('bet');
      const play = ask('play');
      betting.hidden = !bet;
      actions.hidden = !!bet || s.phase === 'over' || g.phase === 'done' || g.phase === 'bet';
      if (bet) {
        const key = g.handNo + '/' + bet.max;
        slider.min = String(bet.min);
        slider.max = String(bet.max);
        slider.disabled = bet.min >= bet.max;
        if (key !== betKey) { betKey = key; betAmount = bet.last; }
        setBet(betAmount);
        prompt.textContent = 'Hand ' + g.handNo + ' of ' + g.rounds + ': how much do you bet? You have ' + bet.max + '.';
        quickBtns.forEach((b) => { b.disabled = false; });
      }
      btns.hit.disabled = !play;
      btns.stand.disabled = !play;
      btns.double.disabled = !(play && play.can && play.can.double);
      btns.split.disabled = !(play && play.can && play.can.split);
    }

    function status(state, secs) {
      const g = state.g;
      const clock = secs ? ' (' + secs + 's)' : '';
      if (state.phase === 'over') return state.banner;
      const lead = 'Hand ' + g.handNo + ' of ' + g.rounds + ' · ';
      if (state.ask && state.ask.kind === 'bet') return lead + 'Place your bet.' + clock;
      if (state.ask && state.ask.kind === 'play') return lead + 'Your turn' + (g.players[state.you].hands.length > 1 ? ' (hand ' + (state.ask.hand + 1) + ')' : '') + ': hit or stand?' + clock;
      if (g.phase === 'bet') return lead + 'Waiting for the other bets…';
      if (g.phase === 'play' && g.turn >= 0 && state.seats[g.turn]) return lead + (g.msg || '') + ' Waiting for ' + state.seats[g.turn].name + '.';
      return lead + (g.msg || '');
    }

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement && e.target !== slider) return;
      if (e.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
      if (e.code === 'KeyH') choose('hit');
      else if (e.code === 'KeyS') choose('stand');
      else if (e.code === 'KeyD') choose('double');
      else if (e.code === 'KeyP') choose('split');
      else if (e.code === 'Enter' && ask('bet') && !(e.target instanceof HTMLButtonElement)) goBtn.click();
    });

    return { render, status };
  }

  window.Party.init({
    id: 'blackjacktable',
    title: 'Blackjack Table',
    prefix: 'detour-bj-',
    help:
      '<p>Two to eight players sit at one table and each play their own hand against the dealer, using play chips — just for fun. Everyone starts with 1000. After 10 hands the player with the most chips wins the table.</p>' +
      '<ul>' +
      '<li>Get closer to 21 than the dealer without going over. Pictures count 10, an ace counts 11 or 1.</li>' +
      '<li>Each hand, everyone bets at the same time (at least 10). Then the players take their turns in order.</li>' +
      '<li>On your turn: <kbd>H</kbd> hit (take a card), <kbd>S</kbd> stand, <kbd>D</kbd> double (first two cards only: double the bet, take exactly one card), <kbd>P</kbd> split a pair into two hands.</li>' +
      '<li>You can split once per hand. Split aces get one card each, and 21 after a split is not a blackjack.</li>' +
      '<li>The dealer checks for blackjack with an ace or ten showing, draws to 17 and stands on every 17. There is no insurance.</li>' +
      '<li>Blackjack (an ace and a ten-value card as your first two) pays 3 to 2, a win pays 1 to 1, and a push returns your bet.</li>' +
      '<li>A player who cannot cover the minimum bet is out. If only one player still has chips, the game ends early.</li>' +
      '</ul>',
    host,
    build,
  });
})();
