// Shared room for Detour's group games (Poker Table, Bluff Table, Last Card Table): 2 to 8 players,
// each on their own device, with computer players filling any empty seats.
// One device hosts. It runs the game and sends every player a picture of the table holding only
// what that player may see, so hidden cards never reach another device. Players send back their
// actions. Devices link directly through PeerJS; the room code is only used to find each other.
//
// A game calls Party.init({ id, title, prefix, help, hint, host(ctx), build(ui) }):
//   host(ctx)  -> { run(): async, view(seat): object }   runs on the hosting device only
//   build(ui)  -> { render(state), status(state, secs) } draws state.g (what view() returned)
(() => {
  'use strict';

  const MAX = 8;
  const VERSION = 2;
  const PEER_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const BOTS = ['Ada', 'Bruno', 'Cleo', 'Dmitri', 'Esme', 'Felix', 'Gia', 'Hugo'];
  const TURN_MS = 45000;
  const SILENT_MS = 14000;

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

  const Party = (window.Party = { el, button, clamp });

  Party.init = (game) => {
    const PREFIX = game.prefix;
    document.title = game.title + ' — Detour';

    // ---------- page ----------

    const top = el('header', 'top');
    const lead = el('div', 'lead');
    const back = el('a', 'hub-link');
    back.href = '../index.html';
    back.title = 'All games';
    back.setAttribute('aria-label', 'All games');
    back.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>';
    lead.append(back, el('h1', '', game.title));
    const actions = el('nav', 'actions');
    const leaveBtn = button('ghost', 'Leave table', () => {
      if (role === 'guest') goLocal('');
      else toLobby();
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
    helpBody.innerHTML = '<h2>How to play ' + game.title + '</h2>' + game.help +
      '<ul>' +
      '<li><b>With friends:</b> one person presses <b>Invite friends</b> and shares the room code or link. Everyone else opens the link (or types the code) on their own phone or computer, enters a name and joins. The host presses <b>Start game</b>.</li>' +
      '<li><b>On your own:</b> add as many computer players as you like and start.</li>' +
      '<li>With friends you have 45 seconds for a turn. If someone loses their connection the game plays on for them until they come back with the same link.</li>' +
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
    nameInput.value = clean(store(localStorage, 'party.v1.name') || store(localStorage, 'pokertable.v1.name')) || '';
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

    // ----- the game's own part of the page, and the line under it -----
    const playEl = el('div', 'stage pt-play');
    const gameEl = el('div', 'stage pt-game');
    const next = el('div', 'pt-next');
    const nextText = el('p');
    const nextBtn = button('primary', 'Next', () => {
      if (role !== 'host') return;
      if (room.phase === 'over') toLobby(); else if (nextSkip) nextSkip();
    });
    next.append(nextText, nextBtn);
    playEl.append(gameEl, next);
    stage.append(lobbyEl, playEl);

    // ---------- state ----------

    let role = 'host';     // this device runs a table ('host') or sits at someone else's ('guest')
    let view = null;       // the latest picture of the table, as this player may see it
    let peer = null;
    let guestConn = null;
    let peerLoading = null;
    // Host only.
    const room = { phase: 'lobby', code: '', seats: [], level: 'normal', inst: null, banner: '', skip: '', winner: -1 };
    let runId = 0;
    const pendings = new Map();   // seat -> the decision the table is waiting for from it
    let nextSkip = null;
    let deadline = 0;
    let lastPhase = 'lobby';

    let token = store(sessionStorage, 'party.v1.token');
    if (!token) {
      token = Array.from({ length: 16 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
      store(sessionStorage, 'party.v1.token', token);
    }
    const savedLevel = store(localStorage, game.id + '.v1.level');
    if (savedLevel === 'easy' || savedLevel === 'hard') room.level = savedLevel;
    levelSel.value = room.level;

    const myName = () => clean(nameInput.value) || 'Player';

    // What the game draws with and sends actions through.
    const ui = {
      root: gameEl, el, button, clamp,
      send(a) {
        if (view) { view.ask = null; view.left = 0; }
        deadline = 0;
        if (role === 'host') submit(0, a);
        else if (guestConn) { try { guestConn.send({ t: 'act', a }); } catch { /* the link just dropped */ } }
      },
    };
    const client = game.build(ui);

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
    function toLobby() {
      stopGame();
      room.phase = 'lobby';
      room.inst = null;
      room.banner = '';
      room.seats = room.seats.filter((s) => s.kind !== 'guest' || (s.conn && s.conn.open));
      room.seats.forEach((s) => { s.away = false; });
      sync();
    }

    function resetRoom() {
      room.phase = 'lobby';
      room.code = '';
      room.inst = null;
      room.banner = '';
      room.seats = [{ kind: 'host', name: myName() }];
      const bots = game.bots == null ? 3 : game.bots;
      for (let i = 0; i < bots; i++) addBot();
    }

    // ---------- host: what each player may see ----------

    function viewFor(i) {
      const mine = pendings.get(i);
      let g = null;
      if (room.phase !== 'lobby' && room.inst) {
        try { g = room.inst.view(i); } catch (err) { console.error(err); }
      }
      return {
        phase: room.phase,
        code: room.code,
        you: i,
        seats: room.seats.map((s) => ({ name: s.name, kind: s.kind, away: !!s.away })),
        g,
        ask: mine ? mine.info : null,
        left: mine && mine.deadline ? Math.max(1, Math.ceil((mine.deadline - Date.now()) / 1000)) : 0,
        banner: room.banner,
        skip: i === 0 ? room.skip : '',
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

    // ---------- host: running a game ----------

    function stopGame() {
      runId += 1;
      pendings.forEach((p) => clearTimeout(p.timer));
      pendings.clear();
      if (nextSkip) { const go = nextSkip; nextSkip = null; go(); }
    }

    const humans = () => room.seats.filter((s) => s.kind !== 'bot').length;

    // Waits for seat p to decide. o.info is what that player is shown (their options); o.auto()
    // is what happens if they run out of time or are away; o.ms overrides the usual clock.
    function ask(p, o) {
      return new Promise((resolve) => {
        const seat = room.seats[p];
        const ms = seat.away ? 1500 : o.ms != null ? o.ms : humans() > 1 ? TURN_MS : 0;
        const me = { seat: p, info: o.info, auto: o.auto, deadline: ms && !seat.away ? Date.now() + ms : 0, timer: 0 };
        me.done = (a) => {
          if (pendings.get(p) !== me) return;
          clearTimeout(me.timer);
          pendings.delete(p);
          resolve(a);
        };
        if (ms) me.timer = setTimeout(() => me.done(o.auto()), ms);
        const old = pendings.get(p);
        pendings.set(p, me);
        if (old) { clearTimeout(old.timer); }
        if (!o.quiet) sync();
      });
    }

    function submit(i, a) {
      const p = pendings.get(i);
      if (!p || !a || typeof a !== 'object') return;
      p.done(a);
    }

    function pause(ms, text, label) {
      return new Promise((res) => {
        room.banner = text || '';
        room.skip = label || '';
        const timer = setTimeout(() => go(), ms);
        function go() {
          clearTimeout(timer);
          if (nextSkip === go) nextSkip = null;
          room.banner = '';
          room.skip = '';
          res();
        }
        nextSkip = go;
        sync();
      });
    }

    async function startGame() {
      if (role !== 'host' || room.phase !== 'lobby' || room.seats.length < 2) return;
      stopGame();
      const id = runId;
      room.phase = 'play';
      room.banner = '';
      room.skip = '';
      room.winner = -1;
      const ctx = {
        seats: room.seats,
        n: room.seats.length,
        level: room.level,
        alive: () => id === runId,
        sleep,
        sync,
        ask,
        pause,
        humans,
        isBot: (i) => room.seats[i].kind === 'bot',
        name: (i) => room.seats[i].name,
        // Withdraws questions that no longer matter (they resolve with null).
        cancel() { Array.from(pendings.values()).forEach((p) => p.done(null)); },
        finish(winner, text) {
          if (id !== runId) return;
          room.phase = 'over';
          room.winner = winner == null ? -1 : winner;
          room.banner = text || '';
          room.skip = '';
          sync();
        },
      };
      room.inst = game.host(ctx);
      try { await room.inst.run(); } catch (err) { console.error(err); if (id === runId) ctx.finish(null, 'Something went wrong with this game. Go back to the lobby and start again.'); }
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
      if (type === 'peer-unavailable') return 'No table is using that code. Check it with your friend, and make sure you are both in the same game.';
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
        if (role !== 'host') { made.destroy(); opening = false; return; }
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

    function markAway(i) {
      const p = pendings.get(i);
      if (p) p.done(p.auto());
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
        markAway(i);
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
        store(localStorage, 'party.v1.name', myName());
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
    // host treats anyone silent for a while as away (the game plays on for them until they are back).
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
        markAway(i);
      });
      if (changed) sync();
    }, 3000);

    window.addEventListener('pagehide', () => {
      if (guestConn) { try { guestConn.send({ t: 'bye' }); } catch { /* already gone */ } }
    });

    // ---------- drawing ----------

    function apply(s) {
      if (!s || !Array.isArray(s.seats) || !s.seats.length) return;
      s.you = clamp(s.you | 0, 0, s.seats.length - 1);
      view = s;
      deadline = s.left ? Date.now() + s.left * 1000 : 0;
      if (s.phase === 'over' && lastPhase === 'play') recordResult();
      lastPhase = s.phase;
      render();
    }

    function recordResult() {
      try {
        const all = JSON.parse(localStorage.getItem('duo.v1.stats')) || {};
        const st = all[game.id] || { played: 0, won: 0 };
        st.played += 1;
        all[game.id] = st;
        localStorage.setItem('duo.v1.stats', JSON.stringify(all));
      } catch { /* private mode */ }
    }

    function render() {
      const s = view;
      const lobby = s.phase === 'lobby' || !s.g;
      const host = role === 'host';
      lobbyEl.hidden = !lobby;
      playEl.hidden = lobby;
      leaveBtn.hidden = host && lobby;
      leaveBtn.textContent = host ? 'End game' : 'Leave table';
      bar.hidden = !s.code;
      if (s.code) {
        barText.textContent = '';
        const people = s.seats.filter((x) => x.kind !== 'bot').length;
        barText.append('Room ', el('b', '', String(s.code)), ' · ' + people + (people === 1 ? ' person' : ' people') + ' here');
      }
      if (lobby) renderLobby(s, host);
      else {
        const over = s.phase === 'over';
        next.hidden = !s.banner && !over;
        nextText.textContent = String(s.banner || '');
        nextBtn.hidden = !host || (!over && !s.skip);
        nextBtn.textContent = over ? 'Back to lobby' : String(s.skip || 'Next');
        try { client.render(s); } catch (err) { console.error(err); }
      }
      paintStatus();
    }

    function paintInvite(note) {
      inviteBox.textContent = '';
      inviteBox.append(el('h2', '', 'Play with friends'));
      const code = role === 'host' ? room.code : '';
      if (code) {
        const copyBtn = button('primary', 'Copy invite link', () => copyLink(copyBtn));
        const row = el('div', 'pt-row');
        row.append(copyBtn);
        inviteBox.append(
          el('p', '', 'Tell your friends this code or send them the link. Each person joins from their own phone or computer. Keep this page open.'),
          el('div', 'pt-code', code),
          el('p', 'pt-link', inviteUrl(code)),
          row,
        );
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

    function paintStatus() {
      const s = view;
      if (!s) return;
      if (s.phase === 'lobby' || !s.g) {
        status.textContent = role === 'host' ? (game.hint || 'Set up your table, then start the game.') : 'You are at the table. The host starts the game.';
        return;
      }
      const secs = deadline && s.ask ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0;
      let text = '';
      try { text = client.status(s, secs) || ''; } catch (err) { console.error(err); }
      status.textContent = text;
    }
    setInterval(() => { if (deadline && view && view.ask) paintStatus(); }, 500);

    nameInput.addEventListener('change', () => {
      nameInput.value = clean(nameInput.value);
      store(localStorage, 'party.v1.name', nameInput.value);
      if (role !== 'host') return;
      const me = room.seats[0];
      me.name = '';
      me.name = uniqueName(myName(), me);
      sync();
    });
    levelSel.addEventListener('change', () => {
      room.level = levelSel.value;
      store(localStorage, game.id + '.v1.level', room.level);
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
  };
})();
