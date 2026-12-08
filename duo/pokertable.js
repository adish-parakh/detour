// Poker Table: no-limit hold'em for 2 to 8 players, each on their own device, with computer
// players filling any empty seats. One device hosts: it runs the game (pokertable-engine.js) and
// sends every player a picture of the table that contains only what that player may see, so
// nobody's hole cards ever reach another device before a showdown. Players send back their
// actions. Devices link directly through PeerJS; the room code is only used to find each other.
(() => {
  'use strict';

  const E = window.PokerTableEngine;
  const MAX = 8;
  const VERSION = 1;
  const PREFIX = 'detour-table-';
  const PEER_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const BOTS = ['Ada', 'Bruno', 'Cleo', 'Dmitri', 'Esme', 'Felix', 'Gia', 'Hugo'];
  const TURN_SECONDS = 45;
  const SILENT_MS = 14000;
  const RANK_LABEL = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const RANK_NAME = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  const SUIT_GLYPH = ['♠︎', '♥︎', '♦︎', '♣︎'];
  const SUIT_NAME = ['spades', 'hearts', 'diamonds', 'clubs'];

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const button = (cls, label, fn) => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  };
  const store = (area, key, value) => {
    try {
      if (value === undefined) return area.getItem(key);
      area.setItem(key, value);
    } catch { /* private mode */ }
    return null;
  };
  const clean = (name) => String(name == null ? '' : name).replace(/\s+/g, ' ').trim().slice(0, 14);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

  // ---------- page ----------

  const top = el('header', 'top');
  const lead = el('div', 'lead');
  const back = el('a', 'hub-link');
  back.href = '../index.html';
  back.title = 'All games';
  back.setAttribute('aria-label', 'All games');
  back.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>';
  lead.append(back, el('h1', '', 'Poker Table'));
  const actions = el('nav', 'actions');
  const leaveBtn = button('ghost', 'Leave table', () => {
    if (role === 'guest') goLocal('');
    else { stopGame(); room.phase = 'lobby'; tidySeats(); sync(); }
  });
  const helpBtn = button('ghost', 'How to play', () => help.showModal());
  actions.append(leaveBtn, helpBtn);
  top.append(lead, actions);

  const main = el('main', 'wrap');
  const bar = el('div', 'pt-bar');
  const barText = el('span');
  const barCopy = button('ghost', 'Copy invite link', () => copyLink(barCopy));
  bar.append(barText, barCopy);
  const status = el('p', 'status');
  status.setAttribute('aria-live', 'polite');
  const stage = el('section', 'stage');
  main.append(bar, status, stage);

  const help = el('dialog', 'help');
  const helpBody = el('div', 'help-body');
  helpBody.innerHTML =
    '<h2>How to play Poker Table</h2>' +
    '<p>No-limit Texas hold\'em for two to eight players. Everyone starts with 1000 chips; the last player with chips wins the table.</p>' +
    '<ul>' +
    '<li><b>With friends:</b> one person presses <b>Invite friends</b> and shares the room code or link. Everyone else opens the link (or types the code) on their own phone or computer, enters a name and joins. The host presses <b>Start game</b>.</li>' +
    '<li><b>On your own:</b> add as many computer players as you like and start.</li>' +
    '<li>Each hand you get two private cards that only your screen shows. Five shared cards arrive in stages: the flop (three), the turn and the river. Your hand is the best five cards out of the seven.</li>' +
    '<li>The dealer button <b>D</b> moves one seat each hand. The two players after it post the small and big blind. Blinds start at 10/20 and rise every 10 hands.</li>' +
    '<li>On your turn: <kbd>F</kbd> fold, <kbd>C</kbd> check or call, <kbd>R</kbd> bet or raise the amount on the slider. With friends you have 45 seconds, then you check or fold automatically.</li>' +
    '<li>If a player is all-in for less than the others, they can only win the part of the pot they matched; the rest goes to the best of the other hands.</li>' +
    '<li>Hands from best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, pair, high card.</li>' +
    '<li>If someone loses their connection they check or fold until they come back with the same link.</li>' +
    '</ul>';
  help.append(helpBody, button('primary', 'Got it', () => help.close()));
  help.addEventListener('click', (e) => { if (e.target === help) help.close(); });

  document.body.prepend(top, main, help);

  // ----- lobby -----
  const lobbyEl = el('div', 'pt-lobby');
  const seatBox = el('div', 'pt-box');
  const seatTitle = el('h2', '', 'Your table');
  const nameField = el('label', 'pt-field');
  const nameInput = el('input');
  nameInput.type = 'text';
  nameInput.maxLength = 14;
  nameInput.autocomplete = 'off';
  nameInput.placeholder = 'Player';
  nameInput.value = clean(store(localStorage, 'pokertable.v1.name')) || '';
  nameField.append(el('span', '', 'Your name'), nameInput);
  const list = el('ul', 'pt-list');
  const botRow = el('div', 'pt-row');
  const addBotBtn = button('ghost', '+ Add computer player', () => { addBot(); sync(); });
  const levelField = el('label', 'pt-field');
  const levelSel = el('select');
  [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].forEach(([v, text]) => {
    const o = el('option', '', text);
    o.value = v;
    levelSel.append(o);
  });
  levelField.append(el('span', '', 'Computers'), levelSel);
  botRow.append(addBotBtn, levelField);
  const startBtn = button('primary pt-start', 'Start game', () => startGame());
  const waitNote = el('p', 'pt-note', 'Waiting for the host to start the game.');
  seatBox.append(seatTitle, nameField, list, botRow, startBtn, waitNote);

  const inviteBox = el('div', 'pt-box');
  const joinBox = el('div', 'pt-box');
  const joinNote = el('p', 'pt-note');
  joinNote.hidden = true;
  const joinForm = el('form', 'pt-row');
  const codeInput = el('input', 'room-code');
  codeInput.type = 'text';
  codeInput.placeholder = 'CODE';
  codeInput.maxLength = 4;
  codeInput.autocapitalize = 'characters';
  codeInput.autocomplete = 'off';
  codeInput.spellcheck = false;
  codeInput.setAttribute('aria-label', 'Room code');
  const joinBtn = el('button', 'primary', 'Join');
  joinBtn.type = 'submit';
  joinForm.append(codeInput, joinBtn);
  joinForm.addEventListener('submit', (e) => { e.preventDefault(); join(codeInput.value); });
  joinBox.append(el('h2', '', 'Join a friend\'s table'), el('p', '', 'Type the four-letter code they gave you. Set your name above first.'), joinForm, joinNote);
  lobbyEl.append(seatBox, inviteBox, joinBox);

  // ----- table -----
  const tableWrap = el('div', 'stage');
  tableWrap.style.width = '100%';
  const table = el('div', 'pt-table');
  const othersEl = el('div', 'pt-others');
  const mid = el('div', 'pt-mid');
  const boardEl = el('div', 'pt-board');
  const potEl = el('div', 'pt-pot');
  mid.append(boardEl, potEl);
  const meSlot = el('div');
  table.append(othersEl, mid, meSlot);

  const panel = el('div', 'poker-panel');
  const controls = el('div', 'poker-controls');
  const sizer = el('div', 'poker-sizer');
  const quick = el('div', 'poker-quick');
  const quickBtns = [['min', 'Min'], ['half', '½ pot'], ['pot', 'Pot'], ['max', 'All-in']].map(([key, label]) => {
    const b = button('poker-chipbtn', label, () => { if (view && view.legal) setRaise(quickSize(key)); });
    quick.append(b);
    return b;
  });
  const slider = el('input', 'poker-slider');
  slider.type = 'range';
  slider.setAttribute('aria-label', 'Bet size');
  slider.addEventListener('input', () => {
    const L = view && view.legal;
    if (!L) return;
    let v = Number(slider.value);
    if (v > L.minTo && v < L.maxTo) v = clamp(Math.round(v / 10) * 10, L.minTo, L.maxTo);
    raiseAmount = v;
    paintButtons();
  });
  sizer.append(quick, slider);
  const actRow = el('div', 'poker-actions');
  const foldBtn = button('poker-btn poker-fold', 'Fold', () => choose('fold'));
  const callBtn = button('poker-btn poker-call', 'Check', () => choose('call'));
  const raiseBtn = button('poker-btn poker-raise', 'Bet', () => choose('raise'));
  actRow.append(foldBtn, callBtn, raiseBtn);
  controls.append(sizer, actRow);
  const next = el('div', 'poker-next');
  const nextText = el('p', 'poker-result');
  const nextBtn = button('primary', 'Next hand', () => {
    if (role !== 'host') return;
    if (room.phase === 'over') { room.phase = 'lobby'; tidySeats(); sync(); } else if (nextSkip) nextSkip();
  });
  next.append(nextText, nextBtn);
  panel.append(controls, next);
  tableWrap.append(table, panel);
  stage.append(lobbyEl, tableWrap);

  // ---------- state ----------

  let role = 'host';     // this device runs a table ('host') or sits at someone else's ('guest')
  let view = null;       // the latest picture of the table, as this player may see it
  let peer = null;
  let guestConn = null;
  let peerLoading = null;
  // Host only.
  const room = { phase: 'lobby', code: '', seats: [], level: 'normal', t: null, h: null, tags: [], msg: '', result: '', over: '' };
  let runId = 0;
  let pending = null;    // the decision the table is waiting for
  let nextSkip = null;
  // Table drawing.
  let raiseAmount = 0;
  let sizerKey = '';
  let boardKey = '';
  let boardShown = 0;
  let deadline = 0;
  let lastPhase = 'lobby';

  let token = store(sessionStorage, 'pokertable.v1.token');
  if (!token) {
    token = Array.from({ length: 16 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
    store(sessionStorage, 'pokertable.v1.token', token);
  }
  const saved = store(localStorage, 'pokertable.v1.level');
  if (saved === 'easy' || saved === 'hard') room.level = saved;
  levelSel.value = room.level;

  const myName = () => clean(nameInput.value) || 'Player';

  // ---------- host: seats ----------

  function uniqueName(name, skip) {
    const taken = (n) => room.seats.some((s) => s !== skip && s.name.toLowerCase() === n.toLowerCase());
    if (!taken(name)) return name;
    for (let k = 2; k < 20; k++) {
      const n = name.slice(0, 12) + ' ' + k;
      if (!taken(n)) return n;
    }
    return name;
  }

  function addBot() {
    if (room.phase !== 'lobby' || room.seats.length >= MAX) return;
    const name = BOTS.find((b) => !room.seats.some((s) => s.name.toLowerCase() === b.toLowerCase())) || 'Computer';
    room.seats.push({ kind: 'bot', name: uniqueName(name) });
  }

  function removeSeat(i) {
    const s = room.seats[i];
    if (room.phase !== 'lobby' || !s || s.kind === 'host') return;
    room.seats.splice(i, 1);
    if (s.conn) {
      try { s.conn.send({ t: 'no', why: 'removed' }); } catch { /* already gone */ }
      const c = s.conn;
      setTimeout(() => { try { c.close(); } catch { /* already closed */ } }, 300);
    }
  }

  // Back in the lobby, people who lost their connection during the game give up their seats.
  function tidySeats() {
    room.seats = room.seats.filter((s) => s.kind !== 'guest' || (s.conn && s.conn.open));
    room.seats.forEach((s) => { s.away = false; });
  }

  function resetRoom() {
    room.phase = 'lobby';
    room.code = '';
    room.seats = [{ kind: 'host', name: myName() }];
    for (let i = 0; i < 3; i++) addBot();
  }

  // ---------- host: what each player may see ----------

  function viewFor(i) {
    const h = room.phase === 'lobby' ? null : room.h;
    const mine = pending && pending.seat === i ? pending : null;
    return {
      phase: room.phase,
      code: room.code,
      you: i,
      level: room.level,
      seats: room.seats.map((s, p) => {
        const dealt = !!h && h.dealt[p];
        let cards = null;
        if (dealt) {
          if (p === i || (h.reveal && !h.folded[p])) cards = h.hole[p].slice();
          else if (!h.folded[p]) cards = 'back';
        }
        return {
          name: s.name,
          kind: s.kind,
          away: !!s.away,
          stack: h ? h.stacks[p] : E.START_STACK,
          bet: h ? h.bet[p] : 0,
          folded: dealt && h.folded[p],
          out: !!h && !dealt,
          cards,
          tag: room.tags[p] || '',
          win: !!h && h.done && !!h.result.won[p],
        };
      }),
      board: h ? h.board.slice() : [],
      pot: h ? (h.done ? h.result.pot : E.pot(h)) : 0,
      handNo: h ? room.t.handNo : 0,
      sb: h ? h.sb : 0,
      bb: h ? h.bb : 0,
      btn: h ? h.btn : -1,
      street: h ? h.street : 0,
      toAct: h && !h.done && h.toAct != null ? h.toAct : -1,
      done: !!h && h.done,
      legal: mine ? mine.L : null,
      left: mine && mine.deadline ? Math.max(1, Math.ceil((mine.deadline - Date.now()) / 1000)) : 0,
      msg: room.msg,
      result: room.result,
      over: room.phase === 'over' ? room.over : '',
      winner: room.phase === 'over' ? room.winner : -1,
    };
  }

  function sync() {
    if (role !== 'host') return;
    room.seats.forEach((s, i) => {
      if (s.kind !== 'guest' || !s.conn || !s.conn.open) return;
      try { s.conn.send({ t: 'state', s: viewFor(i) }); } catch { /* the link just dropped */ }
    });
    apply(viewFor(0));
  }

  // ---------- host: the game ----------

  function stopGame() {
    runId += 1;
    if (pending) clearTimeout(pending.timer);
    pending = null;
    if (nextSkip) { const go = nextSkip; nextSkip = null; go(); }
  }

  const autoAction = (L) => ({ type: L.toCall ? 'fold' : 'check' });

  function ask(p) {
    return new Promise((resolve) => {
      const L = E.legal(room.h);
      const seat = room.seats[p];
      const humans = room.seats.filter((s) => s.kind !== 'bot').length;
      // Someone who has lost their connection checks or folds; with friends there is a clock.
      const ms = seat.away ? 1500 : humans > 1 ? TURN_SECONDS * 1000 : 0;
      const me = { seat: p, L, deadline: ms && !seat.away ? Date.now() + ms : 0, timer: 0 };
      me.done = (a) => {
        if (pending !== me) return;
        clearTimeout(me.timer);
        pending = null;
        resolve(a);
      };
      if (ms) me.timer = setTimeout(() => me.done(autoAction(L)), ms);
      pending = me;
      sync();
    });
  }

  // An action arriving from seat i (this device or a guest). Anything not allowed is put right.
  function submit(i, a) {
    if (!pending || pending.seat !== i || !a || typeof a !== 'object') return;
    const L = pending.L;
    let out;
    if (a.type === 'fold') out = L.toCall ? { type: 'fold' } : { type: 'check' };
    else if (a.type === 'raise' && L.canRaise && Number.isFinite(a.to)) out = { type: 'raise', to: clamp(Math.round(a.to), L.minTo, L.maxTo) };
    else out = { type: L.toCall ? 'call' : 'check' };
    pending.done(out);
  }

  function describeAction(rec, who) {
    if (rec.type === 'fold') return ['Fold', who + ' folds.'];
    if (rec.type === 'check') return ['Check', who + ' checks.'];
    if (rec.type === 'call') return [(rec.allIn ? 'All-in call ' : 'Call ') + rec.amount, who + ' calls ' + rec.amount + (rec.allIn ? ' and is all-in.' : '.')];
    if (rec.allIn) return ['All-in ' + rec.to, who + ' goes all-in for ' + rec.to + '.'];
    if (rec.opened) return ['Bet ' + rec.to, who + ' bets ' + rec.to + '.'];
    return ['Raise to ' + rec.to, who + ' raises to ' + rec.to + '.'];
  }

  const withHand = (n) => 'with ' + (/^(Pair|Straight|Flush|Full|Royal)/.test(n) ? 'a ' : '') + n.toLowerCase();

  function resultText(h) {
    const r = h.result;
    const name = (p) => room.seats[p].name;
    if (r.type === 'fold') return name(r.winners[0]) + ' wins ' + r.pot + '.';
    const parts = r.winners.map((p) => name(p) + ' wins ' + r.paid[p] + ' ' + withHand(r.names[p]));
    return parts.join('; ') + '.';
  }

  function pause(ms) {
    return new Promise((res) => {
      const timer = setTimeout(() => go(), ms);
      function go() { clearTimeout(timer); if (nextSkip === go) nextSkip = null; res(); }
      nextSkip = go;
    });
  }

  async function startGame() {
    if (role !== 'host' || room.phase !== 'lobby' || room.seats.length < 2) return;
    stopGame();
    const id = runId;
    const alive = () => id === runId;
    const seats = room.seats;
    const t = room.t = E.newTable(seats.length);
    room.phase = 'play';
    room.over = '';
    room.winner = -1;
    while (alive()) {
      const before = t.handNo ? E.blindsFor(t.handNo)[1] : 0;
      const h = room.h = E.startHand(t);
      room.tags = seats.map(() => '');
      room.tags[h.sbSeat] = 'Small blind ' + h.bet[h.sbSeat];
      room.tags[h.bbSeat] = 'Big blind ' + h.bet[h.bbSeat];
      room.result = '';
      room.msg = seats[h.btn].name + ' has the button.' + (before && h.bb > before ? ' Blinds are up to ' + h.sb + '/' + h.bb + '.' : '');
      sync();
      await sleep(900);

      while (alive() && !h.done) {
        if (h.toAct == null) {
          await sleep(h.reveal ? 1200 : 700);
          if (!alive()) return;
          const street = h.street;
          E.step(h);
          if (!h.done && h.street !== street) {
            room.tags = room.tags.map((tag, p) => (h.dealt[p] && (h.folded[p] || h.stacks[p] === 0) ? tag : ''));
            room.msg = ['', 'The flop.', 'The turn.', 'The river.'][h.street];
          }
          sync();
          continue;
        }
        const p = h.toAct;
        let a;
        if (seats[p].kind === 'bot') {
          room.msg = room.msg.replace(/ ·.*$/, '');
          sync();
          await sleep(550 + Math.random() * 650);
          if (!alive()) return;
          a = E.decide(h, p, room.level);
        } else {
          a = await ask(p);
          if (!alive()) return;
        }
        try { E.act(h, a); } catch { E.act(h, autoAction(E.legal(h))); }
        const [label, sentence] = describeAction(h.last, seats[p].name);
        room.tags[p] = label;
        room.msg = sentence;
        sync();
      }
      if (!alive()) return;

      if (h.result.type === 'showdown') {
        h.result.names.forEach((n, p) => { if (n) room.tags[p] = n; });
      }
      h.result.winners.forEach((p) => { if (h.result.type === 'fold') room.tags[p] = 'Wins ' + h.result.pot; });
      room.result = resultText(h);
      const left = t.stacks.filter((s) => s > 0).length;
      if (left < 2) {
        const w = t.stacks.findIndex((s) => s > 0);
        room.phase = 'over';
        room.winner = w;
        room.over = seats[w].name + ' wins the table in ' + t.handNo + (t.handNo === 1 ? ' hand.' : ' hands.');
        sync();
        return;
      }
      sync();
      await pause(h.result.type === 'showdown' ? 9000 : 4500);
    }
  }

  // ---------- connecting ----------

  function loadPeer() {
    if (window.Peer) return Promise.resolve();
    if (!peerLoading) {
      peerLoading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = PEER_SRC;
        s.onload = () => resolve();
        s.onerror = () => { peerLoading = null; s.remove(); reject(Object.assign(new Error('offline'), { type: 'offline' })); };
        document.head.append(s);
      });
    }
    return peerLoading;
  }

  function openPeer(id) {
    return new Promise((resolve, reject) => {
      const p = id ? new window.Peer(id) : new window.Peer();
      let settled = false;
      const finish = (ok, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) resolve(p); else { p.destroy(); reject(value); }
      };
      const timer = setTimeout(() => finish(false, Object.assign(new Error('timeout'), { type: 'timeout' })), 15000);
      p.on('open', () => finish(true));
      p.on('error', (err) => finish(false, err));
    });
  }

  function explain(err) {
    const type = err && err.type;
    if (type === 'offline') return "Couldn't load the online part. Check your internet connection and try again.";
    if (type === 'peer-unavailable') return 'No table is using that code. Check it with your friend.';
    if (type === 'full') return 'That table is full (eight players).';
    if (type === 'started') return 'That game has already started. Ask the host to go back to the lobby so you can join.';
    if (type === 'removed') return 'The host removed you from the table.';
    if (type === 'old') return 'You and the host have different versions of the game. Both refresh the page, then try again.';
    if (type === 'browser-incompatible') return "This browser can't make the direct connection online play needs.";
    return "Couldn't connect. Some school and office networks block direct connections; try another network or a phone hotspot.";
  }

  const inviteUrl = (code) => location.origin + location.pathname + '?room=' + code;
  function copyLink(btn) {
    const code = view && view.code;
    if (!code || !navigator.clipboard || !navigator.clipboard.writeText) return;
    const label = btn.textContent;
    navigator.clipboard.writeText(inviteUrl(code)).then(() => {
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = label; }, 1600);
    }, () => { /* the link is on screen anyway */ });
  }

  let opening = false;
  async function openRoom() {
    if (role !== 'host' || room.code || opening) return;
    opening = true;
    paintInvite('Creating a room…');
    try {
      if (!navigator.onLine) throw Object.assign(new Error('offline'), { type: 'offline' });
      await loadPeer();
      let made = null;
      let code = '';
      for (let n = 0; n < 4 && !made; n++) {
        code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
        try { made = await openPeer(PREFIX + code); } catch (err) { if (!err || err.type !== 'unavailable-id') throw err; }
      }
      if (!made) throw new Error('no free code');
      if (role !== 'host') { made.destroy(); return; }
      peer = made;
      room.code = code;
      peer.on('connection', accept);
      // Losing the sign-up service doesn't break a running game, but anyone joining needs it back.
      peer.on('disconnected', () => { const p = peer; setTimeout(() => { if (peer === p && p && !p.destroyed) p.reconnect(); }, 1000); });
      peer.on('error', () => { /* a guest failing to reach us is theirs to report */ });
      try { history.replaceState(null, '', location.pathname); } catch { /* keeps the address */ }
    } catch (err) {
      opening = false;
      paintInvite(explain(err));
      return;
    }
    opening = false;
    sync();
  }

  function accept(c) {
    const refuse = (why) => {
      try { c.send({ t: 'no', why }); } catch { /* already gone */ }
      setTimeout(() => { try { c.close(); } catch { /* already closed */ } }, 400);
    };
    c.on('data', (msg) => {
      if (!msg || typeof msg !== 'object' || role !== 'host') return;
      if (msg.t === 'hello') {
        if (msg.v !== VERSION) { refuse('old'); return; }
        const tok = String(msg.token || '').slice(0, 40);
        const name = clean(msg.name) || 'Player';
        const known = room.seats.find((s) => s.kind === 'guest' && s.token === tok);
        if (known) {
          // The same person coming back (a refresh, or a dropped connection).
          const old = known.conn;
          known.conn = c;
          known.away = false;
          known.seen = Date.now();
          if (old && old !== c) { try { old.close(); } catch { /* already closed */ } }
        } else if (room.phase !== 'lobby') {
          refuse('started');
          return;
        } else {
          if (room.seats.length >= MAX) {
            // A person takes a computer's seat when the table is full.
            const b = room.seats.findIndex((s) => s.kind === 'bot');
            if (b < 0) { refuse('full'); return; }
            room.seats.splice(b, 1);
          }
          room.seats.push({ kind: 'guest', name: uniqueName(name), token: tok, conn: c, seen: Date.now() });
        }
        try { c.send({ t: 'hi' }); } catch { /* already gone */ }
        sync();
        return;
      }
      const i = room.seats.findIndex((s) => s.conn === c);
      if (i < 0) return;
      room.seats[i].seen = Date.now();
      if (room.seats[i].away) { room.seats[i].away = false; sync(); }
      if (msg.t === 'act') submit(i, msg.a);
      else if (msg.t === 'bye') drop(c);
    });
    c.on('close', () => drop(c));
    c.on('error', () => drop(c));
  }

  function drop(c) {
    const i = room.seats.findIndex((s) => s.conn === c);
    if (i < 0 || role !== 'host') return;
    const s = room.seats[i];
    s.conn = null;
    if (room.phase === 'lobby') {
      room.seats.splice(i, 1);
    } else {
      s.away = true;
      if (pending && pending.seat === i) { pending.done(autoAction(pending.L)); return; }
    }
    sync();
  }

  function closeNet() {
    if (guestConn) {
      const c = guestConn;
      guestConn = null;
      try { c.send({ t: 'bye' }); } catch { /* already gone */ }
      try { c.close(); } catch { /* already closed */ }
    }
    if (peer) { try { peer.destroy(); } catch { /* already gone */ } }
    peer = null;
  }

  // Back to a table of this device's own.
  function goLocal(note) {
    stopGame();
    closeNet();
    role = 'host';
    resetRoom();
    try { history.replaceState(null, '', location.pathname); } catch { /* keeps the address */ }
    joinNote.textContent = note || '';
    joinNote.hidden = !note;
    sync();
  }

  async function join(raw) {
    const code = String(raw || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    const say = (text) => { joinNote.textContent = text; joinNote.hidden = !text; };
    if (code.length !== 4) { say('A room code is four letters.'); return; }
    if (role === 'host' && room.code === code) { say('That is your own table.'); return; }
    say('Joining table ' + code + '…');
    joinBtn.disabled = true;
    let p = null;
    try {
      if (!navigator.onLine) throw Object.assign(new Error('offline'), { type: 'offline' });
      await loadPeer();
      p = await openPeer();
      const c = await connect(p, code);
      stopGame();
      closeNet();
      role = 'guest';
      peer = p;
      guestConn = c;
      store(localStorage, 'pokertable.v1.name', myName());
      try { history.replaceState(null, '', location.pathname + '?room=' + code); } catch { /* keeps the address */ }
      say('');
      if (c.firstState) apply(c.firstState);
    } catch (err) {
      if (p) { try { p.destroy(); } catch { /* already gone */ } }
      say(explain(err));
    } finally {
      joinBtn.disabled = false;
    }
  }

  function connect(p, code) {
    return new Promise((resolve, reject) => {
      const c = p.connect(PREFIX + code, { reliable: true });
      let settled = false;
      const finish = (ok, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) resolve(c); else { try { c.close(); } catch { /* already closed */ } reject(value); }
      };
      const timer = setTimeout(() => finish(false, Object.assign(new Error('timeout'), { type: 'timeout' })), 15000);
      p.on('error', (err) => { if (err && err.type === 'peer-unavailable') finish(false, err); });
      c.on('open', () => c.send({ t: 'hello', v: VERSION, name: myName(), token }));
      c.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'no') {
          const err = Object.assign(new Error(String(msg.why)), { type: String(msg.why) });
          if (!settled) finish(false, err);
          else if (c === guestConn) { guestConn = null; goLocal(explain(err)); }
          return;
        }
        if (msg.t === 'hi') { finish(true); return; }
        if (msg.t === 'state' && msg.s && typeof msg.s === 'object') {
          if (c === guestConn) apply(msg.s); else c.firstState = msg.s;
        }
      });
      const gone = () => {
        if (!settled) finish(false, Object.assign(new Error('closed'), { type: 'closed' }));
        else if (c === guestConn) { guestConn = null; goLocal('The host left the table, or the connection dropped. Join again with the same code to take your seat back.'); codeInput.value = code; }
      };
      c.on('close', gone);
      c.on('error', gone);
    });
  }

  // A closed tab or a dead phone often never says goodbye, so guests send a heartbeat and the
  // host treats anyone silent for a while as away (they check or fold until they are back).
  setInterval(() => {
    if (role === 'guest') {
      if (guestConn && guestConn.open) { try { guestConn.send({ t: 'ping' }); } catch { /* the link just dropped */ } }
      return;
    }
    if (room.phase === 'lobby') return;
    let changed = false;
    room.seats.forEach((s, i) => {
      if (s.kind !== 'guest' || s.away || Date.now() - (s.seen || 0) < SILENT_MS) return;
      s.away = true;
      changed = true;
      if (pending && pending.seat === i) pending.done(autoAction(pending.L));
    });
    if (changed) sync();
  }, 3000);

  window.addEventListener('pagehide', () => {
    if (guestConn) { try { guestConn.send({ t: 'bye' }); } catch { /* already gone */ } }
  });

  // ---------- drawing ----------

  function apply(s) {
    if (!s || !Array.isArray(s.seats) || !s.seats.length) return;
    view = s;
    deadline = s.left ? Date.now() + s.left * 1000 : 0;
    if (s.phase === 'over' && lastPhase === 'play') recordResult(s);
    lastPhase = s.phase;
    render();
  }

  function recordResult(s) {
    try {
      const all = JSON.parse(localStorage.getItem('duo.v1.stats')) || {};
      const st = all.pokertable || { played: 0, won: 0 };
      st.played += 1;
      all.pokertable = st;
      localStorage.setItem('duo.v1.stats', JSON.stringify(all));
    } catch { /* private mode */ }
  }

  function cardEl(c, faceUp) {
    if (!faceUp || !Number.isInteger(c) || c < 0 || c > 51) {
      const b = el('div', 'poker-card poker-back');
      b.setAttribute('aria-label', 'Face-down card');
      return b;
    }
    const suit = c & 3;
    const d = el('div', 'poker-card' + (suit === 1 || suit === 2 ? ' poker-red' : ''));
    d.setAttribute('role', 'img');
    d.setAttribute('aria-label', RANK_NAME[c >> 2] + ' of ' + SUIT_NAME[suit]);
    d.append(el('b', '', RANK_LABEL[c >> 2]), el('span', '', SUIT_GLYPH[suit]));
    return d;
  }

  function render() {
    const s = view;
    const lobby = s.phase === 'lobby';
    const host = role === 'host';
    lobbyEl.hidden = !lobby;
    tableWrap.hidden = lobby;
    leaveBtn.hidden = host && lobby;
    leaveBtn.textContent = host ? 'End game' : 'Leave table';
    bar.hidden = !s.code;
    if (s.code) {
      barText.textContent = '';
      const people = s.seats.filter((x) => x.kind !== 'bot').length;
      barText.append('Room ', el('b', '', s.code), ' · ' + people + (people === 1 ? ' person' : ' people') + ' here');
    }
    if (lobby) renderLobby(s, host); else renderTable(s, host);
    paintStatus();
  }

  function paintInvite(note) {
    inviteBox.textContent = '';
    inviteBox.append(el('h2', '', 'Play with friends'));
    const code = role === 'host' ? room.code : '';
    if (code) {
      const copyBtn = button('primary', 'Copy invite link', () => copyLink(copyBtn));
      inviteBox.append(
        el('p', '', 'Tell your friends this code or send them the link. Each person joins from their own phone or computer. Keep this page open.'),
        el('div', 'pt-code', code),
        el('p', 'pt-link', inviteUrl(code)),
        el('div', 'pt-row', null),
      );
      inviteBox.lastChild.append(copyBtn);
    } else {
      inviteBox.append(el('p', '', 'Up to eight people, each on their own phone or computer. You get a code to share; your friends join with it.'));
      const b = button('primary', 'Invite friends', () => openRoom());
      b.disabled = opening;
      const row = el('div', 'pt-row');
      row.append(b);
      inviteBox.append(row);
      if (note) inviteBox.append(el('p', 'pt-note', note));
    }
  }

  function renderLobby(s, host) {
    seatTitle.textContent = host ? 'Your table' : 'Table ' + s.code;
    nameField.hidden = !host;
    botRow.hidden = !host;
    startBtn.hidden = !host;
    waitNote.hidden = host;
    inviteBox.hidden = !host;
    joinBox.hidden = !host;
    list.textContent = '';
    s.seats.forEach((seat, i) => {
      const li = el('li');
      li.append(el('span', '', seat.name));
      li.append(el('small', '', i === s.you ? 'You' : seat.kind === 'bot' ? 'Computer' : seat.kind === 'host' ? 'Host' : 'Joined'));
      if (host && i > 0) li.append(button('ghost', 'Remove', () => { removeSeat(i); sync(); }));
      list.append(li);
    });
    if (host) {
      addBotBtn.disabled = s.seats.length >= MAX;
      startBtn.disabled = s.seats.length < 2;
      startBtn.textContent = s.seats.length < 2 ? 'Add a player to start' : 'Start game · ' + s.seats.length + ' players';
      if (!opening) paintInvite('');
    }
  }

  function seatEl(s, seat, p, mine) {
    const d = el('div', 'pt-seat' + (mine ? ' pt-me' : ''));
    if (p === s.toAct) d.classList.add('pt-turn');
    if (seat.win) d.classList.add('pt-win');
    if (seat.out) d.classList.add('pt-out');
    if (seat.folded) d.classList.add('pt-folded');
    const head = el('div', 'pt-head');
    head.append(el('span', 'pt-name', seat.name));
    if (p === s.btn) {
      const b = el('i', 'pt-d', 'D');
      b.title = 'Dealer button';
      head.append(b);
    }
    const stack = el('span', 'pt-stack', seat.out ? 'Out' : String(seat.stack));
    const cards = el('div', 'pt-cards');
    if (Array.isArray(seat.cards)) seat.cards.slice(0, 2).forEach((c) => cards.append(cardEl(c, true)));
    else if (seat.cards === 'back') cards.append(cardEl(0, false), cardEl(0, false));
    const tag = el('div', 'pt-tag', seat.out ? '' : seat.tag || (seat.away ? 'Away' : ''));
    if (mine) {
      const info = el('div', 'pt-info');
      info.append(head, stack, tag);
      d.append(cards, info);
    } else {
      d.append(head, stack, cards, tag);
    }
    return d;
  }

  function renderTable(s, host) {
    const n = s.seats.length;
    const you = clamp(s.you | 0, 0, n - 1);
    othersEl.textContent = '';
    for (let k = 1; k < n; k++) {
      const p = (you + k) % n;
      othersEl.append(seatEl(s, s.seats[p], p, false));
    }
    meSlot.textContent = '';
    meSlot.append(seatEl(s, s.seats[you], you, true));

    // Only add the new board cards so the ones already down do not re-animate.
    const key = s.handNo + '/' + s.phase;
    const board = Array.isArray(s.board) ? s.board.slice(0, 5) : [];
    if (key !== boardKey || board.length < boardShown) { boardKey = key; boardShown = 0; boardEl.textContent = ''; }
    if (!boardEl.children.length) for (let i = 0; i < 5; i++) boardEl.append(el('div', 'poker-card poker-slot'));
    for (; boardShown < board.length; boardShown++) {
      const c = cardEl(board[boardShown], true);
      c.classList.add('poker-dealt');
      boardEl.replaceChild(c, boardEl.children[boardShown]);
    }
    potEl.textContent = 'Pot ' + s.pot;

    const over = s.phase === 'over';
    const me = s.seats[you];
    controls.hidden = s.done || over || me.out;
    next.hidden = !(s.done || over);
    nextText.textContent = over ? s.result + ' ' + s.over : s.result;
    nextBtn.hidden = !host;
    nextBtn.textContent = over ? 'Back to lobby' : 'Next hand';

    const L = s.legal;
    const sk = L ? [s.handNo, s.street, L.minTo, L.maxTo, L.top, L.toCall].join('/') : '';
    if (sk !== sizerKey) {
      sizerKey = sk;
      if (L && L.canRaise) {
        slider.min = String(L.minTo);
        slider.max = String(L.maxTo);
        slider.step = '1';
        setRaise(L.minTo);
      }
    }
    paintButtons();
  }

  function paintStatus() {
    const s = view;
    if (!s) return;
    if (s.phase === 'lobby') {
      status.textContent = role === 'host' ? 'Set up your table, then start the game.' : 'You are at the table. The host starts the game.';
      return;
    }
    const lead = 'Hand ' + s.handNo + ' · Blinds ' + s.sb + '/' + s.bb + ' · ';
    if (s.phase === 'over') { status.textContent = s.over; return; }
    if (s.done) { status.textContent = lead + s.result; return; }
    let text = lead + (s.msg || '');
    if (s.legal) {
      const secs = deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0;
      text += ' · Your turn' + (deadline ? ' (' + secs + 's)' : '');
    } else if (s.toAct >= 0 && s.seats[s.toAct]) {
      text += ' · Waiting for ' + s.seats[s.toAct].name;
    }
    status.textContent = text;
  }
  setInterval(() => { if (deadline && view && view.legal) paintStatus(); }, 500);

  function quickSize(key) {
    const L = view.legal;
    if (key === 'min') return L.minTo;
    if (key === 'max') return L.maxTo;
    // A pot-sized raise is the call plus the pot as it would stand after calling.
    const to = L.top + (key === 'half' ? 0.5 : 1) * (L.pot + L.toCall);
    return clamp(Math.round(to / 10) * 10, L.minTo, L.maxTo);
  }

  function setRaise(v) {
    raiseAmount = v;
    slider.value = String(v);
    paintButtons();
  }

  function paintButtons() {
    const s = view;
    const L = s && s.phase === 'play' ? s.legal : null;
    const on = !!L;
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
    const me = s.seats[s.you];
    callBtn.textContent = L.toCall === 0 ? 'Check' : 'Call ' + L.toCall + (L.toCall >= me.stack ? ' (all-in)' : '');
    if (!canRaise) { raiseBtn.textContent = 'Raise'; return; }
    const allIn = raiseAmount >= me.bet + me.stack;
    raiseBtn.textContent = allIn ? 'All-in ' + raiseAmount : (L.top === 0 ? 'Bet ' : 'Raise to ') + raiseAmount;
  }

  function choose(kind) {
    const s = view;
    const L = s && s.phase === 'play' ? s.legal : null;
    if (!L) return;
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
    // One action per turn: the buttons come back with the next picture of the table.
    s.legal = null;
    deadline = 0;
    paintButtons();
    if (role === 'host') submit(0, a);
    else if (guestConn) { try { guestConn.send({ t: 'act', a }); } catch { /* the link just dropped */ } }
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
    if (e.code === 'KeyF') choose('fold');
    else if (e.code === 'KeyC') choose('call');
    else if (e.code === 'KeyR') choose('raise');
  });

  nameInput.addEventListener('change', () => {
    nameInput.value = clean(nameInput.value);
    store(localStorage, 'pokertable.v1.name', nameInput.value);
    if (role !== 'host') return;
    const me = room.seats[0];
    me.name = '';
    me.name = uniqueName(myName(), me);
    sync();
  });
  levelSel.addEventListener('change', () => {
    room.level = levelSel.value;
    store(localStorage, 'pokertable.v1.level', room.level);
  });

  // ---------- go ----------

  resetRoom();
  sync();
  // An invite link (?room=CODE) fills in the code; the player sets a name and joins.
  const invited = String(new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  if (invited.length === 4) {
    codeInput.value = invited;
    joinNote.textContent = 'You are invited to table ' + invited + '. Check your name above, then press Join.';
    joinNote.hidden = false;
    joinBox.scrollIntoView({ block: 'center' });
    if (!nameInput.value) nameInput.focus({ preventScroll: true });
  }
})();
