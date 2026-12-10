// Bluff (also known as Cheat / I Doubt It) for two players.
// The rules and the computer player at the top never touch the DOM, so they can be run in node.
(() => {
  'use strict';

  // ---------- rules ----------
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const RANK_NAMES = ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
  const SUITS = ['♠', '♥', '♦', '♣'];
  const COUNT_WORDS = ['', 'One', 'Two', 'Three', 'Four'];
  // A card is a number 0..51: rank in the high bits, suit in the low two.
  const rankOf = (id) => id >> 2;
  const suitOf = (id) => id & 3;
  const claimText = (count, rank) => COUNT_WORDS[count] + ' ' + RANK_NAMES[rank] + (count > 1 ? 's' : '');

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function newGame(rng = Math.random, first = 0) {
    const deck = shuffle(Array.from({ length: 52 }, (_, i) => i), rng);
    return {
      hands: [deck.slice(0, 26), deck.slice(26)],
      pile: [],
      turn: first,    // who plays next (or who just played, while phase is 'respond')
      need: 0,        // rank index that must be claimed this turn
      phase: 'play',  // 'play' | 'respond' | 'over'
      last: null,     // { player, cards, rank } waiting for the opponent's answer
      winner: null,
      plays: 0,       // how many plays have been made so far
    };
  }

  // The player to move puts 1-4 of their cards face down and claims they are all st.need.
  function play(st, ids) {
    if (st.phase !== 'play') throw new Error('not time to play');
    if (ids.length < 1 || ids.length > 4 || new Set(ids).size !== ids.length) throw new Error('play 1-4 different cards');
    const hand = st.hands[st.turn];
    ids.forEach((id) => {
      const k = hand.indexOf(id);
      if (k < 0) throw new Error('card not in hand');
      hand.splice(k, 1);
    });
    st.pile.push(...ids);
    st.plays += 1;
    st.last = { player: st.turn, cards: ids.slice(), rank: st.need };
    st.phase = 'respond';
  }

  // The opponent accepts (call = false) or calls bluff. Returns what happened.
  function respond(st, call) {
    if (st.phase !== 'respond') throw new Error('nothing to respond to');
    const { player, cards, rank } = st.last;
    const caller = 1 - player;
    const ev = { called: !!call, player, caller, rank, cards, truthful: null, picker: null, picked: 0 };
    if (call) {
      ev.truthful = cards.every((c) => rankOf(c) === rank);
      ev.picker = ev.truthful ? caller : player;
      ev.picked = st.pile.length;
      st.hands[ev.picker].push(...st.pile);
      st.pile = [];
    }
    st.last = null;
    // Going out only counts once the final play has survived the opponent's answer.
    if (st.hands[player].length === 0) {
      st.phase = 'over';
      st.winner = player;
    } else {
      st.turn = caller;
      st.need = (st.need + 1) % 13;
      st.phase = 'play';
    }
    return ev;
  }

  // ---------- computer player ----------
  // It is only ever handed what a real player could see: its own hand, the public counts and claims,
  // its own plays, and the cards turned over after a call.
  function choose(n, k) {
    if (k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r;
  }

  const SLIP_AFTER = { easy: 1e9, normal: 50, hard: 70 };
  const SLIP_BASE = { easy: 0, normal: 0.03, hard: 0 };

  function makeAi(level, rng = Math.random) {
    let buried = [];             // my own cards sitting in the current pile
    const oppHeld = new Set();   // cards I have watched go into the opponent's hand

    return {
      // Called for every play; cards are only passed when they are the computer's own.
      notePlay(mine, cards) { if (mine) buried.push(...cards); },

      // Called after every answer. myHand is the computer's hand after any pickup.
      noteResolve(ev, me, myHand) {
        if (!ev.called) return;
        if (ev.picker !== me) {
          buried.forEach((c) => oppHeld.add(c));
          ev.cards.forEach((c) => oppHeld.add(c)); // turned face up for both players
        } else {
          myHand.forEach((c) => oppHeld.delete(c));
        }
        buried = [];
      },

      // view: { hand, rank, count, oppCount, pileSize, plays } — oppCount is the opponent's hand after their play.
      chooseCall(view) {
        const { hand, rank, count, oppCount, pileSize, plays } = view;
        const mineR = hand.filter((c) => rankOf(c) === rank).length;
        // Two perfect card counters can catch each other's every lie and go round for ever, so the
        // computer's attention slips a little once a game has dragged on. The going-out play is exempt.
        const slip = Math.min(0.3, Math.max(0, (plays - SLIP_AFTER[level]) / 300)) + SLIP_BASE[level];
        if (oppCount > 0 && rng() < slip) return false;
        if (level === 'easy') {
          if (count > 4 - mineR) return rng() < 0.6;
          if (oppCount === 0) return rng() < 0.7;
          return rng() < 0.12;
        }
        const hard = level === 'hard';
        const buriedR = hard ? buried.filter((c) => rankOf(c) === rank).length : 0;
        // With two players every card I can't account for is with the opponent or was buried by them.
        const K = 4 - mineR - buriedR;
        if (count > K) return true;         // impossible claim
        if (oppCount === 0) return true;    // accepting hands them the game, calling costs nothing extra
        const Z = 52 - hand.length - (hard ? buried.length : 0);
        const H = Math.min(Z, oppCount + count);
        const total = choose(Z, H);
        let truth = 0;
        let lie = 0;
        const lieShape = [0, 0.65, 0.25, 0.07, 0.03]; // how often an empty-handed liar claims n cards
        for (let x = 0; x <= K; x++) {
          const p = (choose(K, x) * choose(Z - K, H - x)) / total;
          if (x === count) truth += p * 0.85;
          else if (x > count) truth += p * 0.12;
          else if (x === 0) lie += p * lieShape[count];
          else lie += p * (count - x === 1 ? 0.15 : 0.05); // padded a true play
        }
        let pLie = lie + truth > 0 ? lie / (lie + truth) : 1;
        if (hard) {
          let seen = 0;
          oppHeld.forEach((c) => { if (rankOf(c) === rank) seen += 1; });
          if (seen >= count) pLie *= 0.5; // I watched them pick those up
        }
        let bar = hard ? 0.8 : 0.85; // a wrong call costs the pile, so only call when fairly sure
        if (oppCount <= 2) bar -= 0.2;                           // can't let them stroll out
        if (pileSize <= 3) bar -= 0.08;                          // cheap to be wrong
        if (pileSize >= 10 && hand.length <= 6) bar += 0.12;     // too much to lose
        return pLie > bar + (rng() - 0.5) * 0.16;
      },

      // view: { hand, need, pileSize, oppCount } → array of card ids to play.
      choosePlay(view) {
        const { hand, need, pileSize } = view;
        const mine = hand.filter((c) => rankOf(c) === need);
        const others = hand.filter((c) => rankOf(c) !== need);
        if (level === 'easy') {
          if (mine.length) return mine;
          return [others[Math.floor(rng() * others.length)]];
        }
        const hard = level === 'hard';
        // My turns come round every second rank, so this is how long each card has to wait.
        const turnsUntil = (r) => {
          const d = (r - need + 13) % 13;
          return d % 2 === 0 ? d / 2 : (d + 13) / 2;
        };
        others.sort((a, b) => turnsUntil(rankOf(b)) - turnsUntil(rankOf(a)) || a - b);
        if (mine.length) {
          const out = mine.slice();
          let oppKnows = 0;
          if (hard) oppHeld.forEach((c) => { if (rankOf(c) === need) oppKnows += 1; });
          // Slip one unwanted card in with a true play now and then (never as the going-out play).
          if (mine.length <= 2 && others.length >= 2 && pileSize <= 10 && mine.length + 1 + oppKnows <= 4 &&
              rng() < (hard ? 0.2 : 0.1)) out.push(others[0]);
          return out;
        }
        const n = others.length >= 6 && rng() < (hard ? 0.22 : 0.12) ? 2 : 1;
        return others.slice(0, n);
      },
    };
  }

  const Logic = { RANKS, RANK_NAMES, rankOf, suitOf, claimText, newGame, play, respond, makeAi };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  if (typeof Duo === 'undefined') return;

  // ---------- page ----------
  Duo.init({
    id: 'bluff',
    title: 'Bluff',
    accent: '#b4472f',
    accentDark: '#ec8d73',
    players: ['Player 1', 'Player 2'],
    firstMove: true,
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    help:
      '<p>Get rid of all your cards. The whole deck is dealt, 26 cards each.</p>' +
      '<ul>' +
      '<li>The rank to play goes up every turn: Ace, 2, 3 … King, then Ace again.</li>' +
      '<li>On your turn tap 1–4 cards and play them face down. You always claim they are the rank for that turn — ' +
      'whether or not that is true.</li>' +
      '<li>Your opponent either accepts or calls <b>Bluff!</b> The cards are then turned over: if any of them is not the ' +
      'claimed rank, the player who played them picks up the whole pile. If they were all true, the caller picks it up.</li>' +
      '<li>Play your last card and you win — but only if that play is accepted or survives a call.</li>' +
      '<li>Cards of the rank you need right now are marked with a dot.</li>' +
      '</ul>' +
      '<p>With two players on one device, pass it over when asked so nobody sees the other hand. ' +
      'Cards can be picked with <kbd>Tab</kbd> and <kbd>Space</kbd> too.</p>',
    start,
  });

  function start(ctx) {
    const el = ctx.el;
    const st = newGame(Math.random, ctx.first);
    const ai = ctx.cpu ? makeAi(ctx.opt.level) : null;
    let viewer = ctx.cpu ? 0 : null; // whose hand is on screen; null while the device changes hands
    let waiting = false;             // the computer is busy, so buttons are off
    let reveal = null;               // the last called play, left face up until the next play
    const selected = new Set();
    const log = [];

    const table = el('div', 'bluff-table');
    const oppRow = el('div', 'bluff-opp');
    const mid = el('div', 'bluff-mid');
    const revealBox = el('div', 'bluff-reveal');
    table.append(oppRow, mid, revealBox);
    const logBox = el('ol', 'bluff-log');
    logBox.setAttribute('aria-label', 'Recent events');
    const actions = el('div', 'bluff-actions');
    const handLabel = el('p', 'bluff-handlabel');
    const handBox = el('div', 'bluff-hand');
    ctx.stage.append(table, logBox, actions, handLabel, handBox);

    const name = (i) => ctx.names[i];
    const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
    const ranksWord = (r) => RANK_NAMES[r] + 's';
    const say = (text) => { log.unshift(text); if (log.length > 4) log.pop(); };
    const myTurnToPlay = () => st.phase === 'play' && viewer === st.turn && !ctx.isCpu(st.turn) && !waiting;
    const myTurnToAnswer = () => st.phase === 'respond' && viewer === 1 - st.last.player && !ctx.isCpu(viewer) && !waiting;

    function cardEl(id, tag) {
      const c = el(tag || 'div', 'bluff-card' + (suitOf(id) === 1 || suitOf(id) === 2 ? ' red' : ''));
      c.append(el('span', 'r', RANKS[rankOf(id)]), el('span', 's', SUITS[suitOf(id)]), el('span', 'big', SUITS[suitOf(id)]));
      c.setAttribute('aria-label', RANK_NAMES[rankOf(id)] + ' ' + SUITS[suitOf(id)]);
      return c;
    }

    function renderTable() {
      [0, 1].forEach((i) => ctx.setScore(i, st.hands[i].length));
      oppRow.textContent = '';
      if (viewer != null) {
        const opp = 1 - viewer;
        const n = st.hands[opp].length;
        oppRow.append(el('span', '', name(opp) + ' · ' + plural(n, 'card')));
        const fan = el('div', 'bluff-fan');
        for (let i = 0; i < Math.min(n, 13); i++) fan.append(el('i', 'bluff-back'));
        oppRow.append(fan);
      }

      mid.textContent = '';
      const pile = el('div', 'bluff-pile');
      const layers = Math.min(5, st.pile.length);
      for (let i = 0; i < layers; i++) {
        const b = el('i', 'bluff-back');
        b.style.setProperty('--i', i);
        pile.append(b);
      }
      pile.append(el('b', '', String(st.pile.length)));
      pile.setAttribute('aria-label', 'Pile: ' + plural(st.pile.length, 'card'));
      const info = el('div', 'bluff-info');
      info.append(el('span', 'k', 'Pile: ' + plural(st.pile.length, 'card')));
      if (st.phase === 'respond') {
        const l = st.last;
        info.append(el('strong', '', '“' + claimText(l.cards.length, l.rank) + '”'));
        info.append(el('span', 'k', 'claimed by ' + name(l.player) + ' · next rank: ' + ranksWord((st.need + 1) % 13)));
      } else if (st.phase === 'play') {
        info.append(el('strong', '', 'Rank to play: ' + ranksWord(st.need)));
        info.append(el('span', 'k', 'No claim on the table · next rank: ' + ranksWord((st.need + 1) % 13)));
      } else {
        info.append(el('strong', '', name(st.winner) + ' went out'));
      }
      mid.append(pile, info);

      revealBox.textContent = '';
      revealBox.hidden = !reveal;
      if (reveal) {
        revealBox.append(el('span', 'k', 'Turned over (' + (reveal.truthful ? 'all true' : 'a bluff') + '):'));
        const row = el('div', 'bluff-shown');
        reveal.cards.forEach((id) => {
          const c = cardEl(id);
          if (rankOf(id) !== reveal.rank) c.classList.add('lie');
          row.append(c);
        });
        revealBox.append(row);
      }

      logBox.textContent = '';
      log.forEach((t) => logBox.append(el('li', '', t)));
    }

    function renderActions() {
      actions.textContent = '';
      if (myTurnToPlay()) {
        const n = selected.size;
        const b = el('button', 'primary', n ? 'Play as “' + claimText(n, st.need) + '”' : 'Pick 1–4 cards');
        b.type = 'button';
        b.disabled = !n;
        b.addEventListener('click', () => {
          const ids = [...selected];
          selected.clear();
          doPlay(ids);
        });
        actions.append(b);
      } else if (myTurnToAnswer()) {
        const ok = el('button', 'ghost', 'Accept');
        ok.type = 'button';
        ok.addEventListener('click', () => doRespond(false));
        const no = el('button', 'primary', 'Call bluff!');
        no.type = 'button';
        no.addEventListener('click', () => doRespond(true));
        actions.append(ok, no);
      }
    }

    function renderHand() {
      handBox.textContent = '';
      handLabel.textContent = '';
      if (viewer == null) return;
      const hand = st.hands[viewer].slice().sort((a, b) => a - b);
      const live = myTurnToPlay();
      handLabel.textContent = (ctx.cpu ? 'Your hand' : name(viewer) + '’s hand') + ' · ' + plural(hand.length, 'card');
      handBox.className = 'bluff-hand' + (hand.length <= 6 ? ' few' : hand.length <= 14 ? '' : hand.length <= 28 ? ' many' : ' lots');
      hand.forEach((id) => {
        const c = cardEl(id, 'button');
        c.type = 'button';
        if (st.phase === 'play' && viewer === st.turn && rankOf(id) === st.need) c.classList.add('need');
        if (selected.has(id)) c.classList.add('sel');
        c.setAttribute('aria-pressed', String(selected.has(id)));
        c.disabled = !live;
        c.addEventListener('click', () => {
          if (!myTurnToPlay()) return;
          if (selected.has(id)) selected.delete(id);
          else if (selected.size >= 4) { ctx.setStatus('Four cards at most — put one back first.'); return; }
          else selected.add(id);
          // Toggled in place so keyboard focus stays on the card.
          c.classList.toggle('sel', selected.has(id));
          c.setAttribute('aria-pressed', String(selected.has(id)));
          renderActions();
        });
        handBox.append(c);
      });
    }

    function render() {
      renderTable();
      renderActions();
      renderHand();
    }

    function viewFor(p) {
      // Everything here is public or the player's own.
      return {
        hand: st.hands[p].slice(),
        need: st.need,
        pileSize: st.pile.length,
        oppCount: st.hands[1 - p].length,
        plays: st.plays,
        rank: st.last ? st.last.rank : null,
        count: st.last ? st.last.cards.length : 0,
      };
    }

    function promptPlay() {
      const p = st.turn;
      ctx.setTurn(p);
      ctx.setStatus((name(p) === 'You' ? 'Your turn' : name(p) + '’s turn') + ': play 1–4 cards as ' + ranksWord(st.need) + '.');
    }

    function doPlay(ids) {
      const p = st.turn;
      const text = claimText(ids.length, st.need);
      play(st, ids);
      reveal = null;
      if (ai) ai.notePlay(p === 1, p === 1 ? ids : null);
      say(name(p) + ' played ' + plural(ids.length, 'card') + ', claiming “' + text + '”.');
      const r = 1 - p;
      ctx.setTurn(r);
      if (ctx.isCpu(r)) {
        waiting = true;
        render();
        ctx.setStatus('Computer is deciding whether to believe you…');
        ctx.after(1000, () => { waiting = false; doRespond(ai.chooseCall(viewFor(1))); });
      } else if (ctx.cpu) {
        render();
        ctx.setStatus('Computer claims “' + text + '”. Accept, or call bluff?');
      } else {
        viewer = null;
        render();
        ctx.setStatus('');
        // Online the player who just played waits behind a cover; tell them what is going on.
        const note = ctx.online
          ? name(p) + ' played ' + plural(ids.length, 'card') + ' as “' + text + '” · Pile: ' + plural(st.pile.length, 'card') +
            ' · ' + name(r) + ' is deciding whether to call bluff.'
          : undefined;
        ctx.handoff(r, note).then(() => {
          if (!ctx.alive) return;
          viewer = r;
          render();
          ctx.setStatus(name(p) + ' claims “' + text + '”. Accept, or call bluff?');
        });
      }
    }

    function doRespond(call) {
      const ev = respond(st, call);
      if (ai) ai.noteResolve(ev, 1, st.hands[1]);
      if (!ev.called) say(name(ev.caller) + ' accepted.');
      else if (ev.truthful) say(name(ev.caller) + ' called bluff, but it was true. ' + name(ev.caller) + ' picked up ' + plural(ev.picked, 'card') + '.');
      else say(name(ev.caller) + ' called bluff — caught! ' + name(ev.player) + ' picked up ' + plural(ev.picked, 'card') + '.');
      reveal = ev.called ? ev : null;
      if (st.phase === 'over') {
        say(name(st.winner) + ' got rid of every card.');
        if (ctx.online) viewer = null; // the result is for both players, so no hand stays on screen
        render();
        ctx.setStatus('');
        ctx.share();
        ctx.end({ winner: st.winner });
        return;
      }
      const p = st.turn;
      if (ctx.online) {
        // The answer was given on the caller's screen. They play next, so it stays theirs, but the
        // other player should hear what happened, and see the cards when they are turned over.
        const count = (i) => name(i) + ' ' + st.hands[i].length;
        const note = log[0] + ' ' + name(p) + ' is playing ' + ranksWord(st.need) + ' · Pile: ' + plural(st.pile.length, 'card') +
          ' · Cards: ' + count(0) + ', ' + count(1) + '.';
        const resume = () => {
          ctx.seat(p, note);
          viewer = p;
          render();
          promptPlay();
        };
        if (!ev.called) { resume(); return; }
        viewer = null;
        render();
        ctx.setTurn(p);
        ctx.setStatus(log[0]);
        ctx.share();
        ctx.after(2600, resume);
        return;
      }
      if (ctx.isCpu(p)) {
        cpuPlay(ev.called ? 2000 : 900); // leave a moment to read the turned-over cards
      } else {
        render();
        promptPlay();
      }
    }

    function cpuPlay(delay) {
      waiting = true;
      render();
      ctx.setTurn(1);
      ctx.setStatus('Computer is choosing cards…');
      ctx.after(delay, () => { waiting = false; doPlay(ai.choosePlay(viewFor(1))); });
    }

    if (ctx.cpu) {
      // The computer may lead (ctx.first); in other modes ctx.first is always 0.
      if (ctx.isCpu(st.turn)) cpuPlay(900);
      else {
        render();
        promptPlay();
      }
    } else {
      ctx.setTurn(0);
      const first = ctx.online
        ? name(0) + ' starts, playing ' + ranksWord(st.need) + ' · ' + plural(st.hands[1].length, 'card') + ' each.'
        : 'Each player only looks at their own hand.';
      ctx.handoff(0, first).then(() => {
        if (!ctx.alive) return;
        viewer = 0;
        render();
        promptPlay();
      });
    }
  }
})();
