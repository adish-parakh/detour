// Last Card Table: an original colour-and-number shedding game in the Crazy Eights family, for
// 2 to 8 players, each on their own device. Rooms, seats and connections are party.js. The rules
// and the computer player at the top never touch the DOM, so they can be run in node.
(() => {
  'use strict';

  // ---------- rules ----------
  const SUIT_NAMES = ['Waves', 'Suns', 'Leaves', 'Peaks'];
  const KIND_ORDER = { num: 0, skip: 1, draw2: 2, swap: 3, wild: 4, wild3: 5 };

  // 4 suits x (1-9 twice, 2 Skip, 2 Draw 2, 2 Reverse) + 4 Wild + 2 Wild Draw 3 = 102 cards.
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
    const what = c.kind === 'num' ? String(c.num) : c.kind === 'skip' ? 'Skip' : c.kind === 'draw2' ? 'Draw 2' : 'Reverse';
    return what + ' of ' + SUIT_NAMES[c.suit];
  }

  function newRound(n, rng = Math.random) {
    const draw = shuffle(buildDeck(), rng);
    const hands = Array.from({ length: n }, () => []);
    for (let i = 0; i < 7 * n; i++) hands[i % n].push(draw.pop());
    // The starter must be a plain number; anything else goes back under the pile.
    while (draw[draw.length - 1].kind !== 'num') draw.unshift(draw.pop());
    const first = draw.pop();
    return {
      n, rng, hands, draw,
      discard: [first],
      suit: first.suit,   // the suit to follow (differs from the top card after a wild)
      turn: 0,
      dir: 1,
      phase: 'play',      // 'play' | 'drawn' (just drew a playable card) | 'over'
      drawn: null,
      stuck: 0,           // turns in a row where nobody could play or draw
      pending: 0,         // cards waiting from stacked Draw 2s; the player to move adds one or takes them
      winner: null,
    };
  }

  const topCard = (st) => st.discard[st.discard.length - 1];
  const seatAfter = (st, steps) => (((st.turn + st.dir * steps) % st.n) + st.n) % st.n;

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
    // Facing a Draw 2: only another Draw 2 (any suit) can be played, which passes the pile on.
    if (st.pending > 0) return hand.filter((c) => c.kind === 'draw2');
    return hand.filter((c) => fits(st, c));
  }

  function takeOne(st) {
    if (!st.draw.length && st.discard.length > 1) {
      const top = st.discard.pop();
      st.draw = shuffle(st.discard, st.rng);
      st.discard = [top];
    }
    return st.draw.length ? st.draw.pop() : null;
  }

  function give(st, p, k) {
    let got = 0;
    for (let i = 0; i < k; i++) {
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
    st.suit = wild ? suit : card.suit;
    st.phase = 'play';
    st.drawn = null;
    st.stuck = 0;
    const ev = { type: 'play', player: p, card, suit: st.suit, wild, hit: -1, drew: 0, skipped: -1, reversed: false, stack: 0, faces: -1 };
    if (!hand.length) {
      st.pending = 0;
      st.phase = 'over';
      st.winner = p;
      return ev;
    }
    let steps = 1;
    if (card.kind === 'swap') {
      // With two players reversing just hands the turn straight back.
      if (st.n === 2) { steps = 2; ev.skipped = seatAfter(st, 1); } else { st.dir = -st.dir; ev.reversed = true; }
    } else if (card.kind === 'draw2') {
      // Draw 2s stack: the next player may add their own, or takes the whole pile and misses a turn.
      st.pending += 2;
      ev.stack = st.pending;
      ev.faces = seatAfter(st, 1);
    } else if (card.kind !== 'num' && card.kind !== 'wild') {
      const victim = seatAfter(st, 1);
      if (card.kind === 'wild3') { ev.hit = victim; ev.drew = give(st, victim, 3); }
      ev.skipped = victim;
      steps = 2;
    }
    st.turn = seatAfter(st, steps);
    return ev;
  }

  function draw(st) {
    if (st.phase !== 'play') throw new Error('cannot draw now');
    const p = st.turn;
    if (st.pending > 0) {
      const drew = give(st, p, st.pending);
      st.pending = 0;
      st.stuck = 0;
      st.turn = seatAfter(st, 1);
      return { type: 'take', player: p, drew };
    }
    const c = takeOne(st);
    if (!c) {
      // Nothing left to draw: pass. If that goes all the way round, fewest cards wins.
      st.stuck += 1;
      if (st.stuck >= st.n) {
        let best = 0;
        st.hands.forEach((h, i) => { if (h.length < st.hands[best].length) best = i; });
        st.phase = 'over';
        st.winner = best;
      } else {
        st.turn = seatAfter(st, 1);
      }
      return { type: 'stuck', player: p };
    }
    st.stuck = 0;
    st.hands[p].push(c);
    if (fits(st, c)) {
      st.phase = 'drawn';
      st.drawn = c.id;
      return { type: 'draw', player: p, card: c, canPlay: true };
    }
    st.turn = seatAfter(st, 1);
    return { type: 'draw', player: p, card: c, canPlay: false };
  }

  // Keep the card that was just drawn and end the turn.
  function pass(st) {
    if (st.phase !== 'drawn') throw new Error('nothing to keep');
    const p = st.turn;
    st.phase = 'play';
    st.drawn = null;
    st.turn = seatAfter(st, 1);
    return { type: 'keep', player: p };
  }

  // ---------- computer player ----------
  // Looks only at its own hand, the top card, the active suit and how many cards the others hold.
  function botMove(st, level, rng = Math.random) {
    const me = st.turn;
    const hand = st.hands[me];
    const options = playable(st);
    if (!options.length) return { type: 'draw' };
    if (st.pending > 0) {
      // Passing the pile on is nearly always right; the easy player sometimes just takes it.
      if (level === 'easy' && rng() < 0.4) return { type: 'draw' };
      return { type: 'play', id: options[0].id };
    }
    const suitAfter = (card) => {
      const counts = [0, 0, 0, 0];
      hand.forEach((c) => { if (c !== card && c.suit >= 0) counts[c.suit] += 1; });
      let best = 0;
      for (let s = 1; s < 4; s++) if (counts[s] > counts[best]) best = s;
      return level === 'easy' || counts[best] === 0 ? Math.floor(rng() * 4) : best;
    };
    const done = (card) => ({ type: 'play', id: card.id, suit: card.suit < 0 ? suitAfter(card) : undefined });
    if (level === 'easy') return done(options[Math.floor(rng() * options.length)]);
    const nextCount = st.hands[seatAfter(st, 1)].length;
    const score = (card) => {
      const rest = hand.filter((c) => c !== card);
      if (!rest.length) return 1000;
      let s = (rng() - 0.5) * (level === 'hard' ? 0.6 : 3);
      if (card.suit < 0) {
        // Wilds always fit, so they are worth more later than now.
        s -= 6;
        if (card.kind === 'wild3') s += nextCount <= 2 ? 14 : -2;
        return s;
      }
      s += rest.filter((c) => c.suit === card.suit).length * 2; // steer play towards the suit I hold most of
      if (card.kind === 'num') return s;
      // Stop the next player when they are close to going out; otherwise shed action cards steadily.
      s += card.kind === 'swap' ? 1 : nextCount <= 2 ? 9 : 2;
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

  const Logic = { SUIT_NAMES, buildDeck, cardName, newRound, topCard, fits, playable, play, draw, pass, botMove };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Logic; return; }

  const { el, button } = window.Party;

  // ---------- the game, on the hosting device ----------

  function host(ctx) {
    const st = newRound(ctx.n);
    const tags = ctx.seats.map(() => '');
    const log = [];
    const say = (text) => { log.unshift(text); if (log.length > 4) log.pop(); };
    const cards = (k) => k + (k === 1 ? ' card' : ' cards');

    function view(i) {
      const sorted = st.hands[i].slice().sort((a, b) => (a.suit < 0 ? 9 : a.suit) - (b.suit < 0 ? 9 : b.suit) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.num - b.num || a.id - b.id);
      return {
        counts: st.hands.map((h) => h.length),
        mine: sorted,
        top: topCard(st),
        suit: st.suit,
        turn: st.phase === 'over' ? -1 : st.turn,
        dir: st.dir,
        deck: st.draw.length,
        pending: st.pending,
        tags: tags.slice(),
        log: log.slice(),
        winner: st.winner == null ? -1 : st.winner,
      };
    }

    function options() {
      return { kind: 'turn', playable: playable(st).map((c) => c.id), drawn: st.phase === 'drawn' ? st.drawn : null, pending: st.pending };
    }

    function autoMove() {
      if (st.phase === 'drawn') return { type: 'keep' };
      return { type: 'draw' };
    }

    function fix(a) {
      if (!a) return autoMove();
      if (a.type === 'play') {
        const card = playable(st).find((c) => c.id === a.id);
        if (card) return { type: 'play', id: card.id, suit: card.suit < 0 ? (a.suit >= 0 && a.suit <= 3 ? a.suit | 0 : 0) : undefined };
      }
      if (st.phase === 'drawn') return a.type === 'keep' ? { type: 'keep' } : autoMove();
      return { type: 'draw' };
    }

    function apply(a) {
      const p = st.turn;
      const who = ctx.name(p);
      if (a.type === 'play') {
        const ev = play(st, a.id, a.suit);
        let text = who + ' plays ' + cardName(ev.card) + (ev.wild ? ' and picks ' + SUIT_NAMES[ev.suit] : '') + '.';
        tags[p] = st.hands[p].length === 1 ? 'Last card!' : '';
        if (ev.stack) { text += ' ' + ctx.name(ev.faces) + ' must add a Draw 2 or draw ' + ev.stack + '.'; tags[p] = tags[p] || '+' + ev.stack; }
        else if (ev.hit >= 0) { text += ' ' + ctx.name(ev.hit) + ' draws ' + ev.drew + ' and misses a turn.'; tags[ev.hit] = 'Drew ' + ev.drew; }
        else if (ev.skipped >= 0) { text += ' ' + ctx.name(ev.skipped) + ' misses a turn.'; tags[ev.skipped] = 'Skipped'; }
        if (ev.reversed) text += ' Play turns round.';
        say(text);
      } else if (a.type === 'draw') {
        const ev = draw(st);
        if (ev.type === 'take') { say(who + ' draws ' + ev.drew + ' and misses a turn.'); tags[p] = 'Drew ' + ev.drew; }
        else if (ev.type === 'stuck') { say(who + ' cannot play or draw and passes.'); tags[p] = 'Passed'; }
        else { say(who + ' draws a card.'); tags[p] = 'Drew 1'; }
      } else {
        pass(st);
        say(who + ' keeps the card.');
      }
    }

    async function run() {
      say('Seven cards each. ' + ctx.name(0) + ' starts.');
      ctx.sync();
      await ctx.sleep(600);
      while (ctx.alive() && st.phase !== 'over') {
        const p = st.turn;
        let a;
        if (ctx.isBot(p)) {
          ctx.sync();
          await ctx.sleep(st.phase === 'drawn' ? 500 : 800 + Math.random() * 600);
          if (!ctx.alive()) return;
          a = botMove(st, ctx.level);
        } else {
          a = fix(await ctx.ask(p, { info: options(), auto: autoMove }));
          if (!ctx.alive()) return;
        }
        try { apply(a); } catch { apply(autoMove()); }
        ctx.sync();
      }
      if (!ctx.alive()) return;
      const w = st.winner;
      ctx.finish(w, st.hands[w].length ? 'Nobody can play. ' + ctx.name(w) + ' wins with the fewest cards (' + cards(st.hands[w].length) + ').' : ctx.name(w) + ' plays the last card and wins!');
    }

    return { run, view };
  }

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
  const WORDS = { skip: 'Skip', draw2: 'Draw 2', swap: 'Reverse', wild: 'Wild', wild3: 'Wild +3' };
  const KINDS = ['num', 'skip', 'draw2', 'swap', 'wild', 'wild3'];

  // Cards arrive from the host; only draw what is a real card.
  function sane(c) {
    if (!c || typeof c !== 'object' || !KINDS.includes(c.kind)) return null;
    const wild = c.kind === 'wild' || c.kind === 'wild3';
    const suit = wild ? -1 : c.suit | 0;
    if (!wild && (suit < 0 || suit > 3)) return null;
    return { id: c.id | 0, suit, kind: c.kind, num: Math.max(0, Math.min(9, c.num | 0)) };
  }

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

  // ---------- drawing, on every device ----------

  function build(ui) {
    let s = null;
    let picking = null;   // id of a wild waiting for its suit

    const table = el('div', 'lt-table');
    const othersEl = el('div', 'pt-others');
    const mid = el('div', 'lc-table');
    table.append(othersEl, mid);
    const logBox = el('ol', 'lc-log');
    const actions = el('div', 'lc-actions');
    const meRow = el('div', 'lc-row');
    const handBox = el('div', 'lc-hand');
    ui.root.append(table, logBox, actions, meRow, handBox);

    function cardEl(raw, tag) {
      const c = sane(raw);
      if (!c) return el(tag || 'div', 'lc-card');
      const n = el(tag || 'div', 'lc-card ' + (c.suit < 0 ? 'lc-wild' : 'lc-s' + c.suit) + (c.kind === 'num' ? '' : ' lc-act'));
      n.innerHTML = faceHtml(c);
      n.setAttribute('aria-label', cardName(c));
      return n;
    }

    function suitPill(suit, tag) {
      const k = Math.max(0, Math.min(3, suit | 0));
      const p = el(tag || 'span', 'lc-pill lc-s' + k);
      p.innerHTML = svg(SHAPES[k], 'lc-pip') + '<span>' + SUIT_NAMES[k] + '</span>';
      return p;
    }

    const ask = () => (s && s.phase === 'play' && s.ask && s.ask.kind === 'turn' ? s.ask : null);

    function send(a) {
      picking = null;
      ui.send(a);
      render(s);
    }

    function render(state) {
      s = state;
      const g = s.g;
      const n = s.seats.length;
      const a = ask();
      if (!a) picking = null;
      const okIds = a && Array.isArray(a.playable) ? a.playable : [];

      othersEl.textContent = '';
      for (let k = 1; k < n; k++) {
        const p = (s.you + k) % n;
        const d = el('div', 'pt-seat');
        if (p === g.turn) d.classList.add('pt-turn');
        if (g.winner === p) d.classList.add('pt-win');
        const head = el('div', 'pt-head');
        head.append(el('span', 'pt-name', s.seats[p].name));
        const tag = el('div', 'pt-tag', g.counts[p] === 1 ? 'Last card!' : g.tags[p] || (s.seats[p].away ? 'Away' : ''));
        if (g.counts[p] === 1) tag.classList.add('lt-last');
        d.append(head, el('span', 'pt-stack', g.counts[p] + (g.counts[p] === 1 ? ' card' : ' cards')), tag);
        othersEl.append(d);
      }

      mid.textContent = '';
      const deck = el('button', 'lc-deck');
      deck.type = 'button';
      deck.setAttribute('aria-label', 'Draw pile, ' + g.deck + ' cards. Draw a card.');
      deck.append(el('i', 'lc-back'), el('b', '', String(g.deck)));
      deck.disabled = !(a && a.drawn == null && picking == null);
      deck.addEventListener('click', () => send({ type: 'draw' }));
      const pile = el('div', 'lc-pile');
      const top = sane(g.top);
      const shown = cardEl(g.top);
      if (top && top.suit < 0) shown.classList.add('lc-s' + Math.max(0, Math.min(3, g.suit | 0)), 'lc-tinted');
      pile.append(shown);
      const info = el('div', 'lc-info');
      info.append(el('span', 'lc-k', top && top.suit < 0 ? 'Wild played — suit is now' : 'Suit to follow'), suitPill(g.suit));
      if (g.pending > 0) info.append(el('span', 'lc-flag', 'Draw 2 pile: ' + g.pending + ' cards'));
      if (n > 2) info.append(el('span', 'lc-k', g.dir === 1 ? 'Order: left to right →' : 'Order: right to left ←'));
      mid.append(deck, pile, info);

      logBox.textContent = '';
      g.log.forEach((t) => logBox.append(el('li', '', t)));

      actions.textContent = '';
      if (a && picking != null) {
        actions.append(el('span', 'lc-ask', 'Choose the next suit:'));
        [0, 1, 2, 3].forEach((k) => {
          const b = suitPill(k, 'button');
          b.type = 'button';
          b.addEventListener('click', () => send({ type: 'play', id: picking, suit: k }));
          actions.append(b);
        });
        actions.append(button('ghost', 'Cancel', () => { picking = null; render(s); }));
      } else if (a && a.drawn != null) {
        actions.append(
          button('primary', 'Play it', () => tap(a.drawn)),
          button('ghost', 'Keep it', () => send({ type: 'keep' })),
        );
      } else if (a) {
        const label = a.pending > 0 ? 'Draw ' + a.pending + ' cards' : okIds.length ? 'Draw a card instead' : 'Draw a card';
        actions.append(button(a.pending > 0 && !okIds.length ? 'primary' : 'ghost', label, () => send({ type: 'draw' })));
      }

      meRow.textContent = '';
      meRow.append(el('span', 'lc-who', 'Your hand · ' + g.mine.length + (g.mine.length === 1 ? ' card' : ' cards')));
      if (g.mine.length === 1) meRow.append(el('span', 'lc-flag', 'Last card!'));
      handBox.textContent = '';
      handBox.className = 'lc-hand' + (a ? ' live' : '') + (g.mine.length > 12 ? ' many' : g.mine.length < 6 ? ' few' : '');
      g.mine.forEach((raw) => {
        const b = cardEl(raw, 'button');
        b.type = 'button';
        const ok = okIds.includes(raw.id);
        b.disabled = !ok;
        if (ok) b.classList.add('ok');
        if (picking === raw.id) b.classList.add('sel');
        b.addEventListener('click', () => tap(raw.id));
        handBox.append(b);
      });
    }

    function tap(id) {
      const a = ask();
      if (!a || !a.playable.includes(id)) return;
      const card = sane(s.g.mine.find((c) => c.id === id));
      if (!card) return;
      if (card.suit < 0) { picking = id; render(s); } else send({ type: 'play', id });
    }

    function status(state, secs) {
      const g = state.g;
      const clock = secs ? ' (' + secs + 's)' : '';
      if (state.phase === 'over') return state.banner;
      if (state.ask) {
        if (state.ask.drawn != null) return 'The card you drew fits. Play it or keep it?' + clock;
        if (state.ask.pending > 0) return (state.ask.playable.length ? 'Draw 2 on you: play your own Draw 2 to pass it on, or draw ' + state.ask.pending + '.' : 'Draw 2 on you and you have none to add: draw ' + state.ask.pending + '.') + clock;
        return (state.ask.playable.length ? 'Your turn: tap a lit card to play it, or draw.' : 'Your turn: nothing fits, so draw a card.') + clock;
      }
      return g.turn >= 0 && state.seats[g.turn] ? 'Waiting for ' + state.seats[g.turn].name + '.' : '';
    }

    return { render, status };
  }

  window.Party.init({
    id: 'lastcardtable',
    title: 'Last Card Table',
    prefix: 'detour-lastcard-',
    help:
      '<p>Be the first to play every card in your hand. Two to eight players start with seven cards each.</p>' +
      '<ul>' +
      '<li>On your turn play a card that matches the top card’s <b>suit</b> (Waves, Suns, Leaves or Peaks) or its <b>number or action</b>. Cards you can play are lit: tap one to play it.</li>' +
      '<li>Can’t or don’t want to play? Draw one card. If it fits you may play it straight away; otherwise your turn ends.</li>' +
      '<li><b>Skip</b>: the next player misses a turn.</li>' +
      '<li><b>Draw 2</b> (+2): the next player draws two cards and misses a turn, unless they play a Draw 2 of their own (any suit). Then the pile grows by two and moves on to the next player, until someone can’t add one and draws the lot.</li>' +
      '<li><b>Reverse</b>: play turns round and goes the other way. With two players it works like a Skip.</li>' +
      '<li><b>Wild</b> (W): goes on anything; you choose the next suit. <b>Wild +3</b> also makes the next player draw three and miss a turn.</li>' +
      '<li>When the draw pile runs out, the played cards under the top one are shuffled to make a new one.</li>' +
      '</ul>',
    host,
    build,
  });
})();
