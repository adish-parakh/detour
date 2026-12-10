// Last Card: an original colour-and-number shedding game in the Crazy Eights family, for two players.
// The rules and the computer player at the top never touch the DOM, so they can be run in node.
(() => {
  'use strict';

  // ---------- rules ----------
  const SUIT_NAMES = ['Waves', 'Suns', 'Leaves', 'Peaks'];
  const KIND_ORDER = { num: 0, skip: 1, draw2: 2, swap: 3, wild: 4, wild3: 5 };

  // 4 suits x (1-9 twice, 2 Skip, 2 Draw 2, 2 Swap) + 4 Wild + 2 Wild Draw 3 = 102 cards.
  function buildDeck() {
    const deck = [];
    const add = (suit, kind, num) => deck.push({ id: deck.length, suit, kind, num: num || 0 });
    for (let s = 0; s < 4; s++) {
      for (let copy = 0; copy < 2; copy++) {
        for (let n = 1; n <= 9; n++) add(s, 'num', n);
        add(s, 'skip');
        add(s, 'draw2');
        add(s, 'swap');
      }
    }
    for (let i = 0; i < 4; i++) add(-1, 'wild');
    for (let i = 0; i < 2; i++) add(-1, 'wild3');
    return deck;
  }

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function cardName(c) {
    if (c.kind === 'wild') return 'Wild';
    if (c.kind === 'wild3') return 'Wild Draw 3';
    const what = c.kind === 'num' ? String(c.num) : c.kind === 'skip' ? 'Skip' : c.kind === 'draw2' ? 'Draw 2' : 'Swap';
    return what + ' of ' + SUIT_NAMES[c.suit];
  }

  function newRound(rng = Math.random, starter = 0) {
    const draw = shuffle(buildDeck(), rng);
    const hands = [[], []];
    for (let i = 0; i < 14; i++) hands[(starter + i) % 2].push(draw.pop());
    // The starter must be a plain number; anything else goes back under the pile.
    while (draw[draw.length - 1].kind !== 'num') draw.unshift(draw.pop());
    const first = draw.pop();
    return {
      rng, hands, draw,
      discard: [first],
      suit: first.suit,   // the suit to follow (differs from the top card after a wild)
      turn: starter,
      phase: 'play',      // 'play' | 'drawn' (just drew a playable card) | 'over'
      drawn: null,        // id of the card just drawn, while phase is 'drawn'
      stuck: 0,           // turns in a row where nobody could play or draw
      shuffles: 0,        // reshuffles since the turn last changed hands
      short: [-1, -1],    // the suit each player last had to draw on (public knowledge), or -1
      winner: null,
      stale: false,
    };
  }

  const topCard = (st) => st.discard[st.discard.length - 1];

  function fits(st, c) {
    if (c.suit < 0) return true;
    if (c.suit === st.suit) return true;
    const top = topCard(st);
    return top.suit >= 0 && c.kind === top.kind && (c.kind !== 'num' || c.num === top.num);
  }

  // Cards the player to move may play right now.
  function playable(st) {
    const hand = st.hands[st.turn];
    if (st.phase === 'drawn') return hand.filter((c) => c.id === st.drawn);
    if (st.phase !== 'play') return [];
    return hand.filter((c) => fits(st, c));
  }

  // One reshuffle per unbroken turn: without the limit a player on extra turns could recycle the same
  // couple of action cards for ever while the opponent holds nearly the whole deck.
  const deckHasCards = (st) => st.draw.length > 0 || (st.discard.length > 1 && st.shuffles < 1);
  const endTurn = (st) => { st.turn = 1 - st.turn; st.shuffles = 0; };
  // Drawing with nothing left to draw is only allowed as a forced pass.
  const canDraw = (st) => st.phase === 'play' && (deckHasCards(st) || playable(st).length === 0);

  function takeOne(st) {
    if (!st.draw.length && st.discard.length > 1 && st.shuffles < 1) {
      st.shuffles += 1;
      const top = st.discard.pop();
      st.draw = shuffle(st.discard, st.rng);
      st.discard = [top];
    }
    return st.draw.length ? st.draw.pop() : null;
  }

  function give(st, p, n) {
    let got = 0;
    for (let i = 0; i < n; i++) {
      const c = takeOne(st);
      if (!c) break;
      st.hands[p].push(c);
      got += 1;
    }
    return got;
  }

  function play(st, id, suit) {
    const p = st.turn;
    const card = playable(st).find((c) => c.id === id);
    if (!card) throw new Error('card cannot be played');
    const wild = card.suit < 0;
    if (wild && !(suit >= 0 && suit <= 3)) throw new Error('a wild needs a suit');
    const hand = st.hands[p];
    hand.splice(hand.indexOf(card), 1);
    st.discard.push(card);
    if (card.suit === st.short[p]) st.short[p] = -1;
    st.suit = wild ? suit : card.suit;
    st.phase = 'play';
    st.drawn = null;
    st.stuck = 0;
    const ev = { type: 'play', player: p, card, suit: st.suit, wild, drew: 0, again: false };
    if (!hand.length) {
      st.phase = 'over';
      st.winner = p;
      return ev;
    }
    // With two players, anything that makes the opponent miss a turn is simply "go again".
    if (card.kind === 'draw2') ev.drew = give(st, 1 - p, 2);
    if (card.kind === 'wild3') ev.drew = give(st, 1 - p, 3);
    ev.again = card.kind !== 'num' && card.kind !== 'wild';
    if (!ev.again) endTurn(st);
    return ev;
  }

  function draw(st) {
    if (!canDraw(st)) throw new Error('cannot draw now');
    const p = st.turn;
    const c = takeOne(st);
    if (!c) {
      // Nothing to draw and nothing to play: pass. If that happens to both players the round is dead.
      st.stuck += 1;
      if (st.stuck >= 2) {
        const a = st.hands[0].length;
        const b = st.hands[1].length;
        st.phase = 'over';
        st.stale = true;
        st.winner = a === b ? null : a < b ? 0 : 1;
      } else {
        endTurn(st);
      }
      return { type: 'stuck', player: p };
    }
    st.stuck = 0;
    st.short[p] = st.suit;
    st.hands[p].push(c);
    if (fits(st, c)) {
      st.phase = 'drawn';
      st.drawn = c.id;
      return { type: 'draw', player: p, card: c, canPlay: true };
    }
    endTurn(st);
    return { type: 'draw', player: p, card: c, canPlay: false };
  }

  // Keep the card that was just drawn and end the turn.
  function pass(st) {
    if (st.phase !== 'drawn') throw new Error('nothing to keep');
    const p = st.turn;
    st.phase = 'play';
    st.drawn = null;
    endTurn(st);
    return { type: 'keep', player: p };
  }

  // ---------- computer player ----------
  // How many more of these cards could go down in this same turn after `top` (with `suit` active)?
  // Action cards keep the turn, so the hard computer looks for the longest run. `budget` caps the search.
  function chain(cards, top, suit, budget) {
    let best = 0;
    for (let i = 0; i < cards.length && budget.left > 0; i++) {
      const c = cards[i];
      const ok = c.suit < 0 || c.suit === suit || (top.suit >= 0 && c.kind === top.kind && (c.kind !== 'num' || c.num === top.num));
      if (!ok) continue;
      budget.left -= 1;
      let n = 1;
      if (c.kind !== 'num' && c.kind !== 'wild') {
        const rest = cards.filter((x) => x !== c);
        if (c.suit >= 0) n += chain(rest, c, c.suit, budget);
        else n += Math.max(...[0, 1, 2, 3].map((s) => chain(rest, c, s, budget)));
      }
      if (n > best) best = n;
    }
    return best;
  }


  // Looks only at its own hand, the top card, the active suit, how many cards the opponent holds
  // and the suit the opponent last had to draw on.
  function aiMove(st, me, level, rng = Math.random) {
    const hand = st.hands[me];
    const options = playable(st);
    const oppCount = st.hands[1 - me].length;
    const oppShort = st.short[1 - me];
    if (!options.length) return { type: 'draw' };

    const suitAfter = (card) => {
      const counts = [0, 0, 0, 0];
      hand.forEach((c) => { if (c !== card && c.suit >= 0) counts[c.suit] += 1; });
      if (level === 'easy') return Math.floor(rng() * 4);
      // On hard, lean towards a suit the opponent was last seen drawing on.
      if (level === 'hard' && oppShort >= 0 && counts[oppShort] > 0) counts[oppShort] += 0.5;
      let best = 0;
      for (let s = 1; s < 4; s++) if (counts[s] > counts[best]) best = s;
      // Nothing coloured left: any suit will do, so don't always say the same one.
      return counts[best] === 0 ? Math.floor(rng() * 4) : best;
    };
    const done = (card) => ({ type: 'play', id: card.id, suit: card.suit < 0 ? suitAfter(card) : undefined });

    if (level === 'easy') return done(options[Math.floor(rng() * options.length)]);

    const hard = level === 'hard';
    const score = (card) => {
      const rest = hand.filter((c) => c !== card);
      if (!rest.length) return 1000;
      let s = (rng() - 0.5) * (hard ? 0.6 : 3);
      if (card.suit < 0) {
        // Wilds always fit, so they are worth more later than now.
        s -= hard ? 8 : 5;
        if (card.kind === 'wild3') s += oppCount <= 3 ? 12 : -2;
        return s;
      }
      const sameSuit = rest.filter((c) => c.suit === card.suit).length;
      s += sameSuit * 2; // steer play towards the suit I hold most of
      if (hard && card.suit === oppShort) s += 3; // they could not follow this suit a moment ago
      if (card.kind === 'num') return s;
      // Every action card gives another turn; it is best when there is something to follow it with.
      if (hard) {
        s += 1 + 3 * Math.min(3, chain(rest, card, card.suit, { left: 400 }));
      } else {
        const followUp = rest.some((c) => c.suit < 0 || c.suit === card.suit || c.kind === card.kind);
        s += followUp ? 4 : 1;
      }
      if (card.kind === 'draw2') {
        if (hard) s += oppCount <= 3 ? 8 : rest.length <= 2 ? 0 : -2; // keep it for when they are nearly out
        else s += 1;
      }
      return s;
    };
    let best = options[0];
    let bestScore = -Infinity;
    options.forEach((c) => {
      const v = score(c);
      if (v > bestScore) { best = c; bestScore = v; }
    });
    return done(best);
  }

  const Logic = { SUIT_NAMES, buildDeck, cardName, newRound, topCard, fits, playable, canDraw, deckHasCards, play, draw, pass, aiMove };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  if (typeof Duo === 'undefined') return;

  // ---------- card drawing ----------
  // Each suit has its own shape so it can be told apart without colour.
  const SHAPES = [
    '<path d="M2 9q2.5-5 5 0t5 0 5 0 5 0M2 17q2.5-5 5 0t5 0 5 0 5 0" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
    '<circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 1.8v3.4M12 18.8v3.4M1.8 12h3.4M18.8 12h3.4M4.8 4.8l2.4 2.4M16.8 16.8l2.4 2.4M19.2 4.8l-2.4 2.4M7.2 16.8l-2.4 2.4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    '<path d="M4 20C3 10 9 3.5 21 3c.5 12-6 18-17 17z" fill="currentColor"/><path d="M4.5 19.5 14 10" stroke="var(--lc-face)" stroke-width="1.8" stroke-linecap="round"/>',
    '<path d="M1.5 20 9 6l4 7 3-4.5L22.5 20z" fill="currentColor"/>',
  ];
  const ICONS = {
    skip: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M6.5 17.5 17.5 6.5" stroke="currentColor" stroke-width="3"/>',
    swap: '<path d="M4 9h15l-4.5-4.5M20 15H5l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  const svg = (inner, cls) => '<svg class="' + cls + '" viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
  const WORDS = { skip: 'Skip', draw2: 'Draw 2', swap: 'Swap', wild: 'Wild', wild3: 'Wild +3' };

  function faceHtml(c) {
    if (c.suit < 0) {
      return '<span class="lc-corner">' + (c.kind === 'wild3' ? '+3' : 'W') + '</span>' +
        '<span class="lc-quad">' + [0, 1, 2, 3].map((s) => '<i class="lc-s' + s + '">' + svg(SHAPES[s], '') + '</i>').join('') + '</span>' +
        '<span class="lc-word">' + WORDS[c.kind] + '</span>';
    }
    const corner = c.kind === 'num' ? String(c.num) : c.kind === 'draw2' ? '+2' : svg(ICONS[c.kind], 'lc-icon');
    return '<span class="lc-corner">' + corner + '</span>' + svg(SHAPES[c.suit], 'lc-pip') +
      svg(SHAPES[c.suit], 'lc-big') + (c.kind === 'num' ? '' : '<span class="lc-word">' + WORDS[c.kind] + '</span>');
  }

  Duo.init({
    id: 'lastcard',
    title: 'Last Card',
    accent: '#6b4fc0',
    accentDark: '#a993f2',
    players: ['Player 1', 'Player 2'],
    firstMove: true,
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'rounds', label: 'Length', value: 'single', choices: [['single', 'Single round'], ['match', 'First to 3 rounds']] },
    ],
    help:
      '<p>Be the first to play every card in your hand. Each player starts with seven.</p>' +
      '<ul>' +
      '<li>Play a card that matches the top card’s <b>suit</b> (Waves, Suns, Leaves or Peaks) or its <b>number or action</b>. ' +
      'Tap a card to lift it, then tap it again or press <b>Play</b>.</li>' +
      '<li>Can’t or don’t want to play? Draw one card. If it fits you may play it straight away; otherwise your turn ends.</li>' +
      '<li><b>Skip</b>: your opponent misses a turn, so you go again.</li>' +
      '<li><b>Draw 2</b> (+2): your opponent draws two cards and misses their turn. It can’t be passed back.</li>' +
      '<li><b>Swap</b>: with two players this is simply another turn for you.</li>' +
      '<li><b>Wild</b> (W): goes on anything; you choose the next suit. <b>Wild +3</b> also makes your opponent draw three and miss their turn.</li>' +
      '<li>When the draw pile runs out, the played cards under the top one are shuffled to make a new one.</li>' +
      '</ul>' +
      '<p>A “Last card!” flag shows when someone is down to one. With two players on one device, pass it over when asked.</p>',
    start,
  });

  function start(ctx) {
    const el = ctx.el;
    const match = ctx.opt.rounds === 'match';
    const won = [0, 0];
    let round = 0;
    let st = null;
    let viewer = ctx.cpu ? 0 : null; // whose hand is on screen; null while the device changes hands
    let sel = null;                  // id of the lifted card
    let picking = null;              // id of a wild waiting for its suit
    let between = false;             // showing the "next round" panel
    const log = [];

    const oppRow = el('div', 'lc-row');
    const table = el('div', 'lc-table');
    const logBox = el('ol', 'lc-log');
    logBox.setAttribute('aria-label', 'Recent events');
    const actions = el('div', 'lc-actions');
    const meRow = el('div', 'lc-row');
    const handBox = el('div', 'lc-hand');
    ctx.stage.append(oppRow, table, logBox, actions, meRow, handBox);

    const name = (i) => ctx.names[i];
    const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
    const say = (text) => { log.unshift(text); if (log.length > 3) log.pop(); };
    const myMove = () => !between && st.phase !== 'over' && viewer === st.turn && !ctx.isCpu(st.turn);

    function cardEl(c, tag) {
      const n = el(tag || 'div', 'lc-card ' + (c.suit < 0 ? 'lc-wild' : 'lc-s' + c.suit) + (c.kind === 'num' ? '' : ' lc-act'));
      n.innerHTML = faceHtml(c);
      n.setAttribute('aria-label', cardName(c));
      return n;
    }

    function suitPill(s, tag) {
      const p = el(tag || 'span', 'lc-pill lc-s' + s);
      p.innerHTML = svg(SHAPES[s], 'lc-pip') + '<span>' + SUIT_NAMES[s] + '</span>';
      return p;
    }

    function scores() {
      [0, 1].forEach((i) => ctx.setScore(i, st.hands[i].length + (match ? ' · ★' + won[i] : '')));
    }

    function rowFor(row, p, mine) {
      row.textContent = '';
      if (p == null) return;
      const n = st.hands[p].length;
      const label = mine ? (ctx.cpu ? 'Your hand' : name(p) + '’s hand') : name(p);
      row.append(el('span', 'lc-who', label + ' · ' + plural(n, 'card')));
      if (n === 1) row.append(el('span', 'lc-flag', 'Last card!'));
      if (!mine) {
        const fan = el('div', 'lc-fan');
        for (let i = 0; i < Math.min(n, 8); i++) fan.append(el('i', 'lc-back'));
        row.append(fan);
      }
    }

    function renderTable() {
      scores();
      rowFor(oppRow, viewer == null ? null : 1 - viewer, false);
      table.textContent = '';
      const top = topCard(st);
      const deck = el('button', 'lc-deck');
      deck.type = 'button';
      deck.setAttribute('aria-label', 'Draw pile, ' + plural(st.draw.length, 'card') + '. Draw a card.');
      deck.append(el('i', 'lc-back'), el('b', '', String(st.draw.length)));
      deck.disabled = !(myMove() && picking == null && canDraw(st));
      deck.addEventListener('click', doDraw);
      const pile = el('div', 'lc-pile');
      const shown = cardEl(top);
      if (top.suit < 0) shown.classList.add('lc-s' + st.suit, 'lc-tinted');
      pile.append(shown);
      const info = el('div', 'lc-info');
      info.append(el('span', 'lc-k', top.suit < 0 ? 'Wild played — suit is now' : 'Suit to follow'), suitPill(st.suit));
      table.append(deck, pile, info);
      logBox.textContent = '';
      log.forEach((t) => logBox.append(el('li', '', t)));
    }

    function button(cls, text, fn, disabled) {
      const b = el('button', cls, text);
      b.type = 'button';
      b.disabled = !!disabled;
      b.addEventListener('click', fn);
      return b;
    }

    function renderActions() {
      actions.textContent = '';
      if (between) {
        actions.append(button('primary', 'Next round', startRound));
        return;
      }
      if (!myMove()) return;
      if (picking != null) {
        actions.append(el('span', 'lc-ask', 'Choose the next suit:'));
        [0, 1, 2, 3].forEach((s) => {
          const b = suitPill(s, 'button');
          b.type = 'button';
          b.addEventListener('click', () => { const id = picking; picking = null; doPlay(id, s); });
          actions.append(b);
        });
        actions.append(button('ghost', 'Cancel', () => { picking = null; render(); prompt(); }));
        return;
      }
      const options = playable(st);
      const chosen = options.find((c) => c.id === sel);
      const text = chosen ? 'Play ' + cardName(chosen) : st.phase === 'drawn' ? 'Play it' : 'Play';
      actions.append(button('primary', text, () => choose(chosen.id), !chosen));
      if (st.phase === 'drawn') {
        actions.append(button('ghost', 'Keep it', () => after(pass(st))));
      } else {
        const none = !options.length && !deckHasCards(st);
        actions.append(button('ghost', none ? 'Pass (nothing to draw)' : 'Draw a card', doDraw, !canDraw(st)));
      }
    }

    function renderHand() {
      rowFor(meRow, viewer, true);
      handBox.textContent = '';
      if (viewer == null) return;
      const hand = st.hands[viewer].slice().sort((a, b) =>
        (a.suit < 0 ? 9 : a.suit) - (b.suit < 0 ? 9 : b.suit) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.num - b.num || a.id - b.id);
      const live = myMove();
      const options = live ? playable(st) : [];
      handBox.className = 'lc-hand' + (hand.length <= 5 ? ' few' : hand.length <= 14 ? '' : ' many') + (live ? ' live' : '');
      hand.forEach((c) => {
        const b = cardEl(c, 'button');
        b.type = 'button';
        const ok = options.includes(c);
        if (ok) b.classList.add('ok');
        if (c.id === sel && ok) b.classList.add('sel');
        if (c.id === st.drawn) b.classList.add('new');
        b.setAttribute('aria-disabled', String(!ok));
        b.addEventListener('click', () => {
          if (!myMove() || picking != null) return;
          if (!ok) {
            ctx.setStatus(st.phase === 'drawn' ? 'Only the card you just drew can be played now.' : cardName(c) + ' doesn’t fit — match the suit or the symbol.');
            return;
          }
          if (sel === c.id) { choose(c.id); return; }
          sel = c.id;
          handBox.querySelectorAll('.sel').forEach((n) => n.classList.remove('sel'));
          b.classList.add('sel'); // lifted in place so keyboard focus stays on the card
          renderActions();
        });
        handBox.append(b);
      });
    }

    function render() {
      renderTable();
      renderActions();
      renderHand();
    }

    function prompt() {
      const p = st.turn;
      const who = name(p) === 'You' ? 'Your turn' : name(p) + '’s turn';
      if (ctx.isCpu(p)) { ctx.setStatus('Computer is thinking…'); return; }
      if (st.phase === 'drawn') ctx.setStatus('You drew ' + cardName(st.hands[p].find((c) => c.id === st.drawn)) + '. Play it or keep it?');
      else if (playable(st).length) ctx.setStatus(who + ': play a card or draw one.');
      else ctx.setStatus(who + ': nothing fits — draw a card.');
    }

    // A wild needs a suit first; everything else goes straight down.
    function choose(id) {
      const card = st.hands[st.turn].find((c) => c.id === id);
      if (card.suit < 0) {
        picking = id;
        render();
        ctx.setStatus('Choose the suit your opponent must follow.');
      } else {
        doPlay(id);
      }
    }

    function doPlay(id, suit) {
      after(play(st, id, suit));
    }

    function doDraw() {
      if (!myMove() || picking != null || !canDraw(st)) return;
      after(draw(st));
    }

    // Online, the player who is waiting cannot see the table, so their cover says where things stand.
    // Everything in it is public: the last event, the top card and how many cards each player holds.
    function publicNote() {
      const top = topCard(st);
      return log[0] + ' Top card: ' + cardName(top) + (top.suit < 0 ? ' (suit: ' + SUIT_NAMES[st.suit] + ')' : '') +
        ' · ' + name(0) + ' has ' + plural(st.hands[0].length, 'card') + ', ' + name(1) + ' has ' + plural(st.hands[1].length, 'card') +
        ' · Draw pile: ' + st.draw.length + '.';
    }

    // Log what happened, then move on to whoever acts next.
    function after(ev) {
      const p = ev.player;
      const o = 1 - p;
      if (ev.type === 'play') {
        let t = name(p) + ' played ' + cardName(ev.card);
        if (ev.wild) t += ' and chose ' + SUIT_NAMES[ev.suit];
        if (ev.drew) t += '. ' + name(o) + ' drew ' + ev.drew;
        if (ev.again) t += ' (extra turn)';
        say(t + '.');
        if (st.hands[p].length === 1) say(name(p) + ': last card!');
      } else if (ev.type === 'draw') {
        say(name(p) + ' drew a card' + (ev.canPlay ? '.' : ' and couldn’t play it.'));
      } else if (ev.type === 'keep') {
        say(name(p) + ' kept the card.');
      } else {
        say(name(p) + ' had nothing to play or draw.');
      }
      sel = st.phase === 'drawn' ? st.drawn : null;
      picking = null;
      if (st.phase === 'over') { roundOver(); return; }
      if (st.turn !== p) { beginTurn(); return; }
      render();
      prompt();
      ctx.seat(p, publicNote()); // same player again: only the waiting player's note changes
      if (ctx.isCpu(p)) ctx.after(850, cpuStep);
    }

    function cpuStep() {
      const m = aiMove(st, 1, ctx.opt.level);
      // The computer always plays a drawn card that fits, so it never needs to "keep".
      after(m.type === 'play' ? play(st, m.id, m.suit) : draw(st));
    }

    function beginTurn() {
      const p = st.turn;
      ctx.setTurn(p);
      if (ctx.isCpu(p)) {
        render();
        prompt();
        ctx.after(850, cpuStep);
        return;
      }
      if (ctx.cpu || viewer === p) {
        render();
        prompt();
        return;
      }
      // Hide the table before the device changes hands.
      viewer = null;
      render();
      ctx.setStatus('');
      ctx.handoff(p, ctx.online ? publicNote() : undefined).then(() => {
        if (!ctx.alive) return;
        viewer = p;
        render();
        prompt();
      });
    }

    // Online, the end of a round is for both players to see, so no hand stays on screen.
    function showAll() {
      if (!ctx.online) return;
      viewer = null;
      render();
      ctx.share();
    }

    function roundOver() {
      const w = st.winner;
      if (w != null) won[w] += 1;
      const verb = (i, a, b) => name(i) + ' ' + (name(i) === 'You' ? a : b);
      let text;
      if (st.stale) text = w == null ? 'Nobody can move and the hands are level — a drawn round.' : 'Nobody can move. ' + verb(w, 'hold', 'holds') + ' fewer cards and ' + (name(w) === 'You' ? 'take' : 'takes') + ' the round.';
      else text = verb(w, 'are', 'is') + ' out of cards!';
      say(text);
      ctx.setTurn(null);
      if (!match) {
        render();
        ctx.setStatus('');
        showAll();
        ctx.end({ winner: w, text: st.stale ? text : undefined });
        return;
      }
      if (w != null && won[w] >= 3) {
        render();
        ctx.setStatus('');
        showAll();
        ctx.end({ winner: w, text: verb(w, 'win', 'wins') + ' the match ' + won[w] + '–' + won[1 - w] + '!' });
        return;
      }
      between = true;
      round += 1;
      render();
      ctx.setStatus(text + ' Rounds: ' + name(0) + ' ' + won[0] + ' – ' + won[1] + ' ' + name(1) + '.');
      showAll();
    }

    function startRound() {
      between = false;
      st = newRound(Math.random, (ctx.first + round) % 2); // ctx.first leads round one, then take turns
      sel = null;
      picking = null;
      log.length = 0;
      if (!ctx.cpu) viewer = null;
      say('Round ' + (round + 1) + ': ' + name(st.turn) + (name(st.turn) === 'You' ? ' lead.' : ' leads.'));
      beginTurn();
    }

    startRound();
  }
})();
