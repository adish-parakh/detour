// Shared shell for Detour's head-to-head games.
// A game calls Duo.init({...}) once; the shell draws the header, the two player chips,
// the mode switch (two players / against the computer), options, help and the result banner,
// then calls game.start(ctx) for every new game. Everything a game registers through ctx
// (timers, frame loops, listeners) is cleaned up automatically when the next game starts.
(() => {
  'use strict';

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const read = (key, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch { return fallback; }
  };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };

  // Games that can't be played across two devices yet (Pinpoint's map is too heavy to mirror).
  const NO_ONLINE = ['pinpoint'];

  const Duo = (window.Duo = { el });

  Duo.init = (game) => {
    const id = game.id;
    const prefs = read('duo.v1.prefs.' + id, {});
    const hasCpu = game.cpu !== false;
    const hasTwo = game.twoPlayer !== false;
    let prefMode = hasCpu && hasTwo ? (prefs.mode === '2p' ? '2p' : 'cpu') : hasCpu ? 'cpu' : '2p';
    // Turn-based games against the computer can let the computer move first (ctx.first).
    if (hasCpu && game.firstMove) {
      game.options = (game.options || []).concat({ id: 'first', label: 'First move', value: 'alt', cpuOnly: true,
        choices: [['alt', 'Take turns'], ['me', 'You'], ['cpu', 'Computer']] });
    }
    let games = 0;   // games begun against the computer, for taking turns at the first move
    const opt = {};
    (game.options || []).forEach((o) => {
      const saved = prefs.opt && prefs.opt[o.id];
      opt[o.id] = o.choices.some((c) => c[0] === saved) ? saved : o.value;
    });
    const tally = [0, 0];
    let cleanups = [];
    let ctx = null;
    // Playing across two devices (see online.js): null, or { role: 'host' | 'guest', code, coarse, text }.
    let net = null;
    let netApi = null;
    const canOnline = hasTwo && game.online !== false && !NO_ONLINE.includes(id);

    document.title = game.title + ' — Detour';
    const root = document.documentElement;
    if (game.accent) root.style.setProperty('--accent-light', game.accent);
    if (game.accentDark) root.style.setProperty('--accent-dark', game.accentDark);

    // ---------- page ----------
    const body = document.body;
    const top = el('header', 'top');
    const lead = el('div', 'lead');
    const back = el('a', 'hub-link');
    back.href = '../index.html';
    back.title = 'All games';
    back.setAttribute('aria-label', 'All games');
    back.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>';
    lead.append(back, el('h1', '', game.title));
    const actions = el('nav', 'actions');
    const seg = el('div', 'seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Opponent');
    const modeBtns = {};
    const modes = [];
    if (hasCpu) modes.push(['cpu', 'vs Computer']);
    if (hasTwo) modes.push(['2p', '2 players']);
    if (modes.length > 1 || canOnline) {
      modes.forEach(([m, label]) => {
        const b = el('button', '', label);
        b.type = 'button';
        b.addEventListener('click', () => {
          if (net) { prefMode = m; save(); netApi.leave(); return; }
          if (prefMode !== m) { prefMode = m; tally[0] = tally[1] = 0; save(); begin(); }
        });
        modeBtns[m] = b;
        seg.append(b);
      });
      if (canOnline) {
        const b = el('button', '', 'Online');
        b.type = 'button';
        b.addEventListener('click', () => loadOnline().then((api) => api.open(), () => { /* stays offline */ }));
        modeBtns.online = b;
        seg.append(b);
      }
      actions.append(seg);
    }
    const newBtn = el('button', 'ghost', 'New game');
    newBtn.type = 'button';
    newBtn.addEventListener('click', () => { if (net && net.role === 'guest') netApi.request('new'); else begin(); });
    const helpBtn = el('button', 'ghost', 'How to play');
    helpBtn.type = 'button';
    actions.append(newBtn, helpBtn);
    top.append(lead, actions);

    const main = el('main', 'wrap');
    const optBar = el('div', 'optbar');
    (game.options || []).forEach((o) => {
      const label = el('label', 'opt');
      label.append(el('span', '', o.label));
      if (o.type === 'range') {
        // A slider over the same list of choices; the game restarts when the thumb is let go.
        const at = () => Math.max(0, o.choices.findIndex((c) => c[0] === opt[o.id]));
        const range = el('input');
        range.type = 'range';
        range.min = '0';
        range.max = String(o.choices.length - 1);
        range.step = '1';
        range.value = String(at());
        const out = el('output', 'opt-value');
        const show = () => {
          const i = Number(range.value);
          out.textContent = o.choices[i][1];
          range.setAttribute('aria-valuetext', o.choices[i][1]);
          label.dataset.step = String(i);
          range.style.setProperty('--fill', (o.choices.length > 1 ? (100 * i) / (o.choices.length - 1) : 0) + '%');
        };
        range.addEventListener('input', show);
        range.addEventListener('change', () => {
          const value = o.choices[Number(range.value)][0];
          if (value === opt[o.id]) return;
          opt[o.id] = value;
          save();
          begin();
        });
        show();
        label.classList.add('opt-range');
        label.append(range, out);
        optBar.append(label);
        return;
      }
      const sel = el('select');
      o.choices.forEach(([value, text]) => {
        const op = el('option', '', text);
        op.value = value;
        sel.append(op);
      });
      sel.value = opt[o.id];
      sel.addEventListener('change', () => { opt[o.id] = sel.value; save(); begin(); });
      label.append(sel);
      if (o.cpuOnly) label.dataset.cpuOnly = '';
      optBar.append(label);
    });
    if (!optBar.children.length) optBar.hidden = true;

    const chips = el('div', 'players');
    const chip = [0, 1].map((i) => {
      const c = el('div', 'chip p' + i);
      const name = el('span', 'name');
      const score = el('span', 'score');
      const wins = el('span', 'wins');
      c.append(el('i', 'dot'), name, score, wins);
      chips.append(c);
      return { c, name, score, wins };
    });
    const status = el('p', 'status');
    status.setAttribute('aria-live', 'polite');
    const stage = el('section', 'stage');
    const banner = el('div', 'banner');
    banner.hidden = true;
    const bannerText = el('strong');
    const again = el('button', 'primary', 'Play again');
    again.type = 'button';
    again.addEventListener('click', () => begin());
    banner.append(bannerText, again);
    main.append(optBar, chips, status, stage, banner);

    // Online play: a line saying which room this is, and a cover for the moments when the
    // screen belongs to the other player (hidden hands). Both sit outside <main>, which is
    // the part mirrored to the other device.
    const netbar = el('div', 'netbar');
    netbar.hidden = true;
    const netText = el('span');
    const leave = el('button', 'ghost', 'Leave');
    leave.type = 'button';
    leave.addEventListener('click', () => netApi && netApi.leave());
    netbar.append(netText, leave);
    const box = el('div', 'mainbox');
    const wait = el('div', 'waiting');
    wait.hidden = true;
    box.append(netbar, main, wait);

    const help = el('dialog', 'help');
    const helpBody = el('div', 'help-body');
    helpBody.innerHTML = '<h2>How to play ' + game.title + '</h2>' + (game.help || '');
    const close = el('button', 'primary', 'Got it');
    close.type = 'button';
    close.addEventListener('click', () => help.close());
    help.append(helpBody, close);
    help.addEventListener('click', (e) => { if (e.target === help) help.close(); });
    helpBtn.addEventListener('click', () => help.showModal());

    const cover = el('div', 'handoff');
    cover.hidden = true;

    body.prepend(top, box, help, cover);

    // ---------- keyboard state shared by the action games ----------
    const keys = new Set();
    const GAME_KEYS = /^(Arrow|Space|Key[WASD]$)/;
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      keys.add(e.code);
      if (game.keys && GAME_KEYS.test(e.code) && !help.open) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    window.addEventListener('blur', () => keys.clear());

    function save() { write('duo.v1.prefs.' + id, { mode: prefMode, opt }); }

    function paintModes() {
      Object.entries(modeBtns).forEach(([m, b]) => b.setAttribute('aria-pressed', String(net ? m === 'online' : m === prefMode)));
    }

    let onlineLoading = null;
    function loadOnline() {
      if (netApi) return Promise.resolve(netApi);
      if (!onlineLoading) {
        onlineLoading = new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'online.js';
          s.onload = () => {
            netApi = window.DuoOnline.attach({
              id, game, main, box, el,
              begin: () => begin(),
              names: () => (ctx ? ctx.names : game.players || ['Player 1', 'Player 2']),
              // text: the line shown above the game; null leaves online play altogether.
              setNet(next) {
                const was = net;
                net = next;
                netbar.hidden = !net;
                netText.textContent = net ? net.text || '' : '';
                main.hidden = !!net && net.role === 'guest';
                wait.hidden = true;
                paintModes();
                if (!net && was) { tally[0] = tally[1] = 0; begin(); }
                if (net && net.role === 'guest') stopGame();
              },
              wait(title, text) {
                wait.textContent = '';
                wait.hidden = !title;
                if (title) wait.append(el('h2', '', title), el('p', '', text || ''));
              },
            });
            resolve(netApi);
          };
          s.onerror = () => { onlineLoading = null; s.remove(); reject(new Error('offline')); };
          document.head.append(s);
        });
      }
      return onlineLoading;
    }

    function stopGame() {
      cleanups.forEach((fn) => { try { fn(); } catch { /* already gone */ } });
      cleanups = [];
      if (ctx) ctx.alive = false;
    }

    function paintChips() {
      chip.forEach((c, i) => {
        c.name.textContent = ctx.names[i];
        c.wins.textContent = tally[i] ? (tally[i] === 1 ? '1 win' : tally[i] + ' wins') : '';
      });
    }

    function begin() {
      if (net && net.role === 'guest') return; // a guest only watches the host's game
      stopGame();
      stage.textContent = '';
      banner.hidden = true;
      cover.hidden = true;
      status.textContent = '';
      paintModes();
      // The host of an online game runs an ordinary two-player game; the guest's device is its second seat.
      const online = !!net && net.role === 'host';
      const mode = online ? '2p' : prefMode;
      const defaults = game.players || ['Player 1', 'Player 2'];
      const names = mode === 'cpu' ? [game.soloName || 'You', 'Computer'] : defaults.slice();
      optBar.querySelectorAll('[data-cpu-only]').forEach((l) => { l.hidden = mode !== 'cpu'; });
      optBar.hidden = ![...optBar.children].some((l) => !l.hidden);
      const first = mode !== 'cpu' || !game.firstMove ? 0 : opt.first === 'cpu' ? 1 : opt.first === 'me' ? 0 : games++ % 2;
      const me = { alive: true, over: false };
      if (online) netApi.view(null);
      ctx = Object.assign(me, {
        stage, mode, opt: Object.assign({}, opt), names, keys, el, online,
        cpu: mode === 'cpu', // when true, player index 1 is the computer
        isCpu: (i) => mode === 'cpu' && i === 1,
        first, // who moves first: 0 = player one (you), 1 = player two (the computer)
        coarse: matchMedia('(pointer: coarse)').matches || (online && !!net.coarse),
        setTurn(i) { chip.forEach((c, k) => c.c.classList.toggle('turn', k === i)); },
        setScore(i, value) { chip[i].score.textContent = value == null ? '' : String(value); },
        setStatus(text) { status.textContent = text || ''; },
        setNames(a, b) { names[0] = a; names[1] = b; paintChips(); },
        // Timers, frame loops and listeners that stop by themselves when the game is replaced.
        after(ms, fn) {
          const t = setTimeout(() => { if (me.alive) fn(); }, ms);
          cleanups.push(() => clearTimeout(t));
          return t;
        },
        wait(ms) { return new Promise((res) => me.after(ms, res)); },
        onFrame(fn) {
          let last = performance.now();
          let raf = requestAnimationFrame(function tick(now) {
            if (!me.alive) return;
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            fn(dt, now);
            raf = requestAnimationFrame(tick);
          });
          cleanups.push(() => cancelAnimationFrame(raf));
        },
        on(target, type, fn, options) {
          target.addEventListener(type, fn, options);
          cleanups.push(() => target.removeEventListener(type, fn, options));
        },
        cleanup(fn) { cleanups.push(fn); },
        // A canvas with a fixed logical size (w x h) that scales to the stage width and stays sharp.
        canvas(w, h) {
          const c = el('canvas', 'board-canvas');
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          c.width = Math.round(w * dpr);
          c.height = Math.round(h * dpr);
          c.style.aspectRatio = w + ' / ' + h;
          const g = c.getContext('2d');
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          // Pointer position in logical canvas units.
          const point = (e) => {
            const r = c.getBoundingClientRect();
            return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
          };
          stage.append(c);
          return { canvas: c, g, w, h, point };
        },
        // On-screen thumb stick; read .x and .y (each -1..1) every frame.
        stick(parent, label) {
          const base = el('div', 'stick');
          const knob = el('i');
          base.append(knob);
          if (label) base.setAttribute('aria-label', label);
          const s = { x: 0, y: 0, el: base };
          let pid = null;
          const move = (e) => {
            const r = base.getBoundingClientRect();
            let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
            let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
            const m = Math.hypot(dx, dy);
            if (m > 1) { dx /= m; dy /= m; }
            s.x = dx; s.y = dy;
            knob.style.transform = `translate(${dx * 32}%, ${dy * 32}%)`;
          };
          const up = (e) => {
            if (e.pointerId !== pid) return;
            pid = null; s.x = s.y = 0; knob.style.transform = '';
          };
          base.addEventListener('pointerdown', (e) => { pid = e.pointerId; base.setPointerCapture(pid); move(e); e.preventDefault(); });
          base.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e); });
          base.addEventListener('pointerup', up);
          base.addEventListener('pointercancel', up);
          (parent || stage).append(base);
          return s;
        },
        // On-screen hold button; read .down every frame. onPress fires once per press.
        pad(parent, label, onPress) {
          const b = el('button', 'padbtn', label);
          b.type = 'button';
          const s = { down: false, el: b };
          const set = (v) => (e) => { s.down = v; if (v && onPress) onPress(); e.preventDefault(); };
          b.addEventListener('pointerdown', set(true));
          b.addEventListener('pointerup', set(false));
          b.addEventListener('pointercancel', set(false));
          b.addEventListener('pointerleave', set(false));
          b.addEventListener('contextmenu', (e) => e.preventDefault());
          (parent || stage).append(b);
          return s;
        },
        // Hides the table and asks for the device to be passed to player i. Resolves on tap.
        // In vs-Computer mode there is nobody to pass to, so it resolves straight away.
        // Online there is no device to pass: the screen simply becomes player i's until share().
        handoff(i, text) {
          if (mode === 'cpu') return Promise.resolve();
          if (online) { netApi.view(i, text); return Promise.resolve(); }
          return new Promise((res) => {
            cover.textContent = '';
            const b = el('button', 'primary', "I'm " + names[i] + ' — show me');
            b.type = 'button';
            b.addEventListener('click', () => { cover.hidden = true; if (me.alive) res(); });
            cover.append(el('h2', '', 'Pass to ' + names[i]), el('p', '', text || 'No peeking, ' + names[1 - i] + '.'), b);
            cover.hidden = false;
            b.focus();
          });
        },
        // Hidden-information games call these so online play knows who may look at the screen:
        // seat(i) = only player i (no effect on one shared device), share() = both again.
        seat(i, text) { if (online) netApi.view(i, text); },
        share() { if (online) netApi.view(null); },
        // Finish the game. winner: 0, 1 or null for a draw.
        end({ winner = null, text } = {}) {
          if (me.over || !me.alive) return;
          me.over = true;
          chip.forEach((c) => c.c.classList.remove('turn'));
          if (winner === 0 || winner === 1) tally[winner] += 1;
          const all = read('duo.v1.stats', {});
          const s = all[id] || { played: 0, won: 0 };
          s.played += 1;
          if (mode === 'cpu' && winner === 0) s.won = (s.won || 0) + 1;
          all[id] = s;
          write('duo.v1.stats', all);
          paintChips();
          bannerText.textContent = text || (winner == null ? "It's a draw." : names[winner] + (names[winner] === 'You' ? ' win!' : ' wins!'));
          banner.dataset.winner = winner == null ? 'draw' : String(winner);
          banner.hidden = false;
          if (!game.keys) again.focus({ preventScroll: true });
        },
      });
      chip.forEach((c) => { c.score.textContent = ''; c.c.classList.remove('turn'); });
      paintChips();
      game.start(ctx);
    }

    begin();
    // An invite link (?room=CODE) joins straight away.
    const invited = canOnline && new URLSearchParams(location.search).get('room');
    if (invited) loadOnline().then((api) => api.join(invited), () => { /* stays offline */ });
  };
})();
