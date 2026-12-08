// Bluff Table (also known as Cheat / I Doubt It) for 2 to 8 players, each on their own device.
// Rooms, seats and connections are party.js. The rules and the computer player at the top never
// touch the DOM, so they can be run in node.
(() => {
  'use strict';

  // ---------- rules ----------
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const RANK_NAMES = ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
  const SUITS = ['♠︎', '♥︎', '♦︎', '♣︎'];
  const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
  const COUNT_WORDS = ['', 'one', 'two', 'three', 'four'];
  // A card is a number 0..51: rank in the high bits, suit in the low two.
  const rankOf = (id) => id >> 2;
  const plural = (rank, count) => RANK_NAMES[rank] + (count > 1 ? 's' : '');
  const claimText = (count, rank) => COUNT_WORDS[count] + ' ' + plural(rank, count);

  function newGame(n, rng = Math.random) {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = Array.from({ length: n }, () => []);
    deck.forEach((c, i) => hands[i % n].push(c));
    return { n, hands, pile: [], turn: 0, need: 0, last: null, winner: null, plays: 0 };
  }

  // The player to move puts 1-4 of their cards face down and claims they are all st.need.
  function play(st, ids) {
    const hand = st.hands[st.turn];
    if (st.last || !Array.isArray(ids) || ids.length < 1 || ids.length > 4 || new Set(ids).size !== ids.length || !ids.every((c) => hand.includes(c))) {
      throw new Error('bad play');
    }
    ids.forEach((c) => hand.splice(hand.indexOf(c), 1));
    st.pile.push(...ids);
    st.plays += 1;
    st.last = { player: st.turn, cards: ids.slice(), rank: st.need };
  }

  // caller: the seat calling bluff, or -1 if everyone lets the play stand.
  function resolve(st, caller) {
    const { player, cards, rank } = st.last;
    const ev = { called: caller >= 0, player, caller, rank, cards, truthful: null, picker: -1, picked: 0 };
    if (ev.called) {
      ev.truthful = cards.every((c) => rankOf(c) === rank);
      ev.picker = ev.truthful ? caller : player;
      ev.picked = st.pile.length;
      st.hands[ev.picker].push(...st.pile);
      st.pile = [];
    }
    st.last = null;
    // Going out only counts once the final play has survived.
    if (st.hands[player].length === 0) st.winner = player;
    else {
      st.turn = (player + 1) % st.n;
      st.need = (st.need + 1) % 13;
    }
    return ev;
  }

  // ---------- computer player ----------
  // Sees only its own hand and what is public: the claim and how many cards everyone holds.

  function botPlay(st, p, level, rng = Math.random) {
    const hand = st.hands[p];
    const mine = hand.filter((c) => rankOf(c) === st.need);
    const others = hand.filter((c) => rankOf(c) !== st.need);
    if (level === 'easy') return mine.length ? mine : [others[Math.floor(rng() * others.length)]];
    // My turns come round every n ranks; get rid of the cards I would wait longest to play honestly.
    const wait = (r) => {
      for (let k = 1; k <= 13; k++) if ((st.need + k * st.n) % 13 === r) return k;
      return 99;
    };
    others.sort((a, b) => wait(rankOf(b)) - wait(rankOf(a)) || a - b);
    if (mine.length) {
      const out = mine.slice();
      if (mine.length <= 2 && others.length >= 2 && st.pile.length <= 8 && rng() < (level === 'hard' ? 0.2 : 0.1)) out.push(others[0]);
      return out;
    }
    const k = others.length >= 5 && rng() < 0.15 ? 2 : 1;
    return others.slice(0, k);
  }

  function botCalls(st, p, level, rng = Math.random) {
    const { player, cards, rank } = st.last;
    const count = cards.length;
    const mineR = st.hands[p].filter((c) => rankOf(c) === rank).length;
    const out = st.hands[player].length === 0;
    if (count > 4 - mineR) return level === 'easy' ? rng() < 0.6 : true;   // an impossible claim
    if (out) return rng() < (level === 'easy' ? 0.5 : 0.85);               // accepting hands them the game
    // The more computers at the table, the less each one speaks up.
    let prob = (level === 'easy' ? 0.07 : level === 'hard' ? 0.13 : 0.1) / Math.sqrt(Math.max(1, st.n - 1));
    if (count + mineR === 4) prob *= 2.2;
    if (count >= 3) prob *= 1.8;
    if (st.hands[player].length <= 2) prob *= 2;
    if (st.pile.length >= 9) prob *= 0.5;
    return rng() < prob;
  }

  const Logic = { rankOf, claimText, newGame, play, resolve, botPlay, botCalls };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Logic; return; }

  const { el, button } = window.Party;

  // ---------- the game, on the hosting device ----------

  function host(ctx) {
    const st = newGame(ctx.n);
    let reveal = null;     // the last call, shown to everyone for a moment
    let phase = 'play';    // 'play' | 'respond' | 'reveal'
    const tags = ctx.seats.map(() => '');
    const log = [];
    const say = (text) => { log.unshift(text); if (log.length > 4) log.pop(); };

    function view(i) {
      return {
        counts: st.hands.map((h) => h.length),
        mine: st.hands[i].slice().sort((a, b) => a - b),
        pile: st.pile.length,
        turn: st.turn,
        need: st.need,
        phase,
        last: st.last ? { player: st.last.player, count: st.last.cards.length, rank: st.last.rank } : null,
        reveal,
        tags: tags.slice(),
        log: log.slice(),
        winner: st.winner == null ? -1 : st.winner,
      };
    }

    function fixPlay(a) {
      const hand = st.hands[st.turn];
      const ids = a && Array.isArray(a.ids) ? Array.from(new Set(a.ids.filter((c) => hand.includes(c)))).slice(0, 4) : [];
      if (ids.length) return ids;
      const honest = hand.filter((c) => rankOf(c) === st.need);
      return honest.length ? honest : [hand[0]];
    }

    // Everyone but the player may call. A person who calls is heard at once; a computer only
    // speaks up once every person at the table has let the play go.
    async function challenge(p) {
      const info = { kind: 'call', player: p, count: st.last.cards.length, rank: st.last.rank };
      const people = [];
      const botsCalling = [];
      for (let q = 0; q < ctx.n; q++) {
        if (q === p) continue;
        if (!ctx.isBot(q)) people.push(q);
        else if (botCalls(st, q, ctx.level)) botsCalling.push(q);
      }
      let caller = -1;
      if (people.length) {
        const ms = ctx.humans() > 1 ? 12000 : 0;
        caller = await new Promise((res) => {
          let left = people.length;
          people.forEach((q) => {
            ctx.ask(q, { info, auto: () => ({ call: false }), ms, quiet: true }).then((a) => {
              if (a && a.call === true) res(q);
              else if (--left === 0) res(-1);
            });
          });
          ctx.sync();
        });
        ctx.cancel();
      } else {
        await ctx.sleep(900);
      }
      if (caller < 0 && botsCalling.length) caller = botsCalling[Math.floor(Math.random() * botsCalling.length)];
      return caller;
    }

    async function run() {
      say('The cards are dealt. ' + ctx.name(0) + ' starts with Aces.');
      ctx.sync();
      await ctx.sleep(600);
      while (ctx.alive()) {
        const p = st.turn;
        phase = 'play';
        let ids;
        if (ctx.isBot(p)) {
          ctx.sync();
          await ctx.sleep(800 + Math.random() * 700);
          if (!ctx.alive()) return;
          ids = botPlay(st, p, ctx.level);
        } else {
          ids = fixPlay(await ctx.ask(p, { info: { kind: 'play', need: st.need }, auto: () => null }));
          if (!ctx.alive()) return;
        }
        play(st, ids);
        tags[p] = 'Played ' + claimText(ids.length, st.need);
        say(ctx.name(p) + ' plays ' + claimText(ids.length, st.need) + '.');
        phase = 'respond';
        ctx.sync();

        const caller = await challenge(p);
        if (!ctx.alive()) return;
        const ev = resolve(st, caller);
        if (ev.called) {
          tags[caller] = 'Called bluff';
          tags[ev.picker] = 'Picked up ' + ev.picked;
          say(ctx.name(caller) + ' calls bluff on ' + ctx.name(p) + ': ' + (ev.truthful ? 'it was true' : 'it was a bluff') + '. ' +
            ctx.name(ev.picker) + ' picks up ' + ev.picked + (ev.picked === 1 ? ' card.' : ' cards.'));
          reveal = { cards: ev.cards.slice(), truthful: ev.truthful, caller, player: p, picker: ev.picker, picked: ev.picked, rank: ev.rank };
          phase = 'reveal';
          ctx.sync();
          await ctx.sleep(3200);
          if (!ctx.alive()) return;
          reveal = null;
        }
        if (st.winner != null) {
          phase = 'over';
          ctx.finish(st.winner, ctx.name(st.winner) + ' is out of cards and wins!');
          return;
        }
      }
    }

    return { run, view };
  }

  // ---------- drawing, on every device ----------

  function build(ui) {
    let s = null;
    let sel = new Set();
    let handKey = '';

    const table = el('div', 'bt-table');
    const othersEl = el('div', 'pt-others');
    const mid = el('div', 'bt-mid');
    const pileEl = el('div', 'bt-pile');
    const info = el('div', 'bt-info');
    mid.append(pileEl, info);
    const revealEl = el('div', 'bt-reveal');
    table.append(othersEl, mid, revealEl);
    const logBox = el('ol', 'bt-log');
    const actions = el('div', 'bt-actions');
    const handLabel = el('p', 'bt-handlabel');
    const handBox = el('div', 'bt-hand');
    ui.root.append(table, logBox, actions, handLabel, handBox);

    function cardEl(c, tag) {
      const suit = c & 3;
      const n = el(tag || 'div', 'bt-card' + (suit === 1 || suit === 2 ? ' red' : ''));
      n.setAttribute('aria-label', RANK_NAMES[rankOf(c)] + ' of ' + SUIT_NAMES[suit]);
      n.append(el('span', 'r', RANKS[rankOf(c)]), el('span', 's', SUITS[suit]), el('span', 'big', SUITS[suit]));
      return n;
    }

    function render(state) {
      s = state;
      const g = s.g;
      const n = s.seats.length;
      const ask = s.phase === 'play' ? s.ask : null;

      othersEl.textContent = '';
      for (let k = 1; k < n; k++) {
        const p = (s.you + k) % n;
        const d = el('div', 'pt-seat');
        if ((g.phase === 'play' && p === g.turn) || (g.last && g.last.player === p)) d.classList.add('pt-turn');
        if (g.winner === p) d.classList.add('pt-win');
        const head = el('div', 'pt-head');
        head.append(el('span', 'pt-name', s.seats[p].name));
        d.append(head, el('span', 'pt-stack', g.counts[p] + (g.counts[p] === 1 ? ' card' : ' cards')),
          el('div', 'pt-tag', g.tags[p] || (s.seats[p].away ? 'Away' : '')));
        othersEl.append(d);
      }

      pileEl.textContent = '';
      for (let i = 0; i < Math.min(g.pile, 6); i++) {
        const b = el('i', 'bt-back');
        b.style.setProperty('--i', String(i));
        pileEl.append(b);
      }
      pileEl.append(el('b', '', String(g.pile)));
      info.textContent = '';
      if (g.last) {
        info.append(el('span', 'k', s.seats[g.last.player].name + ' says'), el('strong', '', claimText(g.last.count, g.last.rank)));
      } else {
        info.append(el('span', 'k', g.phase === 'play' ? s.seats[g.turn].name + ' must play' : 'Pile'), el('strong', '', plural(g.need, 2)));
      }

      revealEl.textContent = '';
      revealEl.hidden = !g.reveal;
      if (g.reveal) {
        const shown = el('div', 'bt-shown');
        g.reveal.cards.slice(0, 4).forEach((c) => {
          const card = cardEl(c);
          if (rankOf(c) !== g.reveal.rank) card.classList.add('lie');
          shown.append(card);
        });
        revealEl.append(shown, el('span', '', (g.reveal.truthful ? 'True! ' : 'A bluff! ') + s.seats[g.reveal.picker].name + ' picks up ' + g.reveal.picked + '.'));
      }

      logBox.textContent = '';
      g.log.forEach((t) => logBox.append(el('li', '', t)));

      // My hand. Cards stay picked while the table updates, as long as the hand is the same.
      const key = g.mine.join(',');
      if (key !== handKey) { handKey = key; sel = new Set(); }
      const playing = !!ask && ask.kind === 'play';
      if (!playing) sel = new Set();
      handLabel.textContent = 'Your hand · ' + g.mine.length + (g.mine.length === 1 ? ' card' : ' cards');
      handBox.textContent = '';
      handBox.className = 'bt-hand' + (g.mine.length > 20 ? ' lots' : g.mine.length > 12 ? ' many' : g.mine.length < 7 ? ' few' : '');
      g.mine.forEach((c) => {
        const b = cardEl(c, 'button');
        b.type = 'button';
        b.disabled = !playing;
        if (rankOf(c) === g.need && g.turn === s.you && g.phase === 'play') b.classList.add('need');
        if (sel.has(c)) b.classList.add('sel');
        b.setAttribute('aria-pressed', String(sel.has(c)));
        b.addEventListener('click', () => {
          if (sel.has(c)) sel.delete(c); else if (sel.size < 4) sel.add(c);
          render(s);
        });
        handBox.append(b);
      });

      actions.textContent = '';
      if (playing) {
        const b = button('primary', sel.size ? 'Play ' + sel.size + ' as ' + plural(ask.need, sel.size) : 'Pick 1 to 4 cards', () => {
          if (!sel.size) return;
          const ids = Array.from(sel);
          sel = new Set();
          ui.send({ ids });
          render(s);
        });
        b.disabled = !sel.size;
        actions.append(b);
      } else if (ask && ask.kind === 'call') {
        actions.append(
          button('ghost', 'Let it go', () => { ui.send({ call: false }); render(s); }),
          button('primary bt-call', 'Bluff!', () => { ui.send({ call: true }); render(s); }),
        );
      }
    }

    function status(state, secs) {
      const g = state.g;
      const clock = secs ? ' (' + secs + 's)' : '';
      if (state.phase === 'over') return state.banner;
      if (state.ask && state.ask.kind === 'play') return 'Your turn: play 1 to 4 cards as ' + plural(g.need, 2) + ', true or not.' + clock;
      if (state.ask && state.ask.kind === 'call') return state.seats[state.ask.player].name + ' says ' + claimText(state.ask.count, state.ask.rank) + '. Do you believe it?' + clock;
      if (g.phase === 'reveal') return g.log[0] || '';
      if (g.phase === 'respond' && g.last) return g.last.player === state.you ? 'Will anyone call your play?' : 'Waiting to see if anyone calls…';
      return 'Waiting for ' + state.seats[g.turn].name + ' to play ' + plural(g.need, 2) + '.';
    }

    return { render, status };
  }

  window.Party.init({
    id: 'blufftable',
    title: 'Bluff Table',
    prefix: 'detour-bluff-',
    help:
      '<p>Get rid of all your cards. The whole deck is dealt out between two to eight players.</p>' +
      '<ul>' +
      '<li>Turns go round the table and the rank to play goes up every turn: Ace, 2, 3 … King, then Ace again.</li>' +
      '<li>On your turn tap 1–4 cards and play them face down. You always claim they are the rank for that turn, whether or not that is true. Cards of the rank you need are marked with a dot.</li>' +
      '<li>After every play, <b>anyone else</b> may call <b>Bluff!</b> The first to call turns the cards over: if any of them is not the claimed rank, the player who played them picks up the whole pile. If they were all true, the caller picks it up.</li>' +
      '<li>If nobody calls within a few seconds, the play stands.</li>' +
      '<li>Play your last card and you win, but only if that play stands or survives a call.</li>' +
      '</ul>',
    host,
    build,
  });
})();
