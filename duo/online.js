// Playing a head-to-head game across two devices.
// The host runs an ordinary two-player game. Its <main> (chips, status, board, result) is mirrored
// to the guest: the HTML as text over a data channel, any canvases as live video. Whatever the
// guest does on the mirror (taps, drags, keys, form input) is sent back and replayed on the host's
// page as if a second person were sitting at it. Games therefore need no network code of their own.
// Devices link directly through PeerJS; the room code is only used to find each other.
(() => {
  'use strict';

  const PEER_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const VERSION = 1;
  // In the action games player 1 uses WASD + Space and player 2 the arrows + Enter. Online, each
  // person may use either set on their own keyboard; their keys are turned into their seat's set.
  const TO_P2 = { KeyW: 'ArrowUp', KeyA: 'ArrowLeft', KeyS: 'ArrowDown', KeyD: 'ArrowRight', Space: 'Enter', KeyF: 'Enter' };
  const TO_P1 = { ArrowUp: 'KeyW', ArrowLeft: 'KeyA', ArrowDown: 'KeyS', ArrowRight: 'KeyD', Enter: 'Space' };
  const KEY_OF = { ArrowUp: 'ArrowUp', ArrowLeft: 'ArrowLeft', ArrowDown: 'ArrowDown', ArrowRight: 'ArrowRight', Enter: 'Enter', KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', Space: ' ' };

  // Replayed pointers have made-up ids, which the browser refuses to capture; games needn't care.
  ['setPointerCapture', 'releasePointerCapture'].forEach((name) => {
    const real = Element.prototype[name];
    Element.prototype[name] = function (id) { try { return real.call(this, id); } catch { return undefined; } };
  });

  let peerLoading = null;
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
    if (type === 'peer-unavailable') return 'No room is using that code. Check it with your friend.';
    if (type === 'full') return 'That room already has two players.';
    if (type === 'old') return 'You and your friend have different versions of the game. Both refresh the page, then try again.';
    if (type === 'browser-incompatible') return "This browser can't make the direct connection online play needs.";
    return "Couldn't connect. Some school and office networks block direct connections; try another network or a phone hotspot.";
  }

  function attach(api) {
    const { el, main, box } = api;
    const prefix = 'detour-duo-' + api.id + '-';
    let role = null;       // 'host' | 'guest'
    let code = '';
    let peer = null;
    let conn = null;       // the data link to the other device
    let call = null;       // host: the outgoing video of the canvases
    let viewer = null;     // host: whose eyes the screen is for (0, 1 or null for both)
    let observer = null;
    let snapTimer = 0;
    let pulse = 0;
    let lastHtml = '';
    let filmed = [];       // host: the canvases currently being sent
    let mirror = null;     // guest: the copy of the host's <main>
    let tracks = [];       // guest: incoming video, one per canvas
    let undo = [];         // listeners to remove on leaving

    // ---------- the room dialog ----------

    const dlg = el('dialog', 'help online');
    const dBody = el('div', 'help-body');
    dlg.append(dBody);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);

    const button = (cls, label, fn) => {
      const b = el('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', fn);
      return b;
    };

    function showChoice(note) {
      dBody.textContent = '';
      const input = el('input', 'room-code');
      input.type = 'text';
      input.placeholder = 'CODE';
      input.maxLength = 4;
      input.autocapitalize = 'characters';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('aria-label', 'Room code');
      const form = el('form', 'room-join');
      const go = el('button', 'primary', 'Join');
      go.type = 'submit';
      form.append(input, go);
      form.addEventListener('submit', (e) => { e.preventDefault(); join(input.value); });
      dBody.append(
        el('h2', '', 'Play online'),
        el('p', '', 'Two devices, one game. One of you creates a room and shares the code; the other joins with it.'),
        button('primary', 'Create a room', () => host()),
        el('p', 'room-or', 'or join a friend\'s room:'),
        form,
      );
      if (note) dBody.append(el('p', 'room-note', note));
      dBody.append(button('ghost', 'Close', () => dlg.close()));
      if (!dlg.open) dlg.showModal();
    }

    function showBusy(text) {
      dBody.textContent = '';
      dBody.append(el('h2', '', 'Play online'), el('p', '', text));
      if (!dlg.open) dlg.showModal();
    }

    const inviteUrl = () => location.origin + location.pathname + '?room=' + code;
    function copy(text, btn) {
      const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy invite link'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { /* shown on screen anyway */ });
    }

    function showRoom() {
      dBody.textContent = '';
      const link = el('p', 'room-link', inviteUrl());
      const copyBtn = button('primary', 'Copy invite link', () => copy(inviteUrl(), copyBtn));
      dBody.append(
        el('h2', '', 'Room ' + code),
        el('p', '', 'Tell your friend this code, or send them the link. The game starts when they join. Keep this page open.'),
        el('div', 'room-big', code),
        link,
        copyBtn,
        button('ghost', 'Close', () => dlg.close()),
      );
      if (!dlg.open) dlg.showModal();
    }

    // ---------- shared ----------

    const send = (msg) => { if (conn && conn.open) { try { conn.send(msg); } catch { /* the link just dropped */ } } };

    function setBar(text) {
      api.setNet({ role, code, coarse: role === 'host' ? guestCoarse : false, text });
    }
    let guestCoarse = false;

    function shut() {
      undo.forEach((fn) => { try { fn(); } catch { /* already gone */ } });
      undo = [];
      if (observer) observer.disconnect();
      observer = null;
      clearTimeout(snapTimer);
      clearInterval(pulse);
      if (call) { try { call.close(); } catch { /* already closed */ } }
      call = null;
      filmed = [];
      if (conn) { try { conn.close(); } catch { /* already closed */ } }
      conn = null;
      if (peer) { try { peer.destroy(); } catch { /* already gone */ } }
      peer = null;
      if (mirror) mirror.remove();
      mirror = null;
      tracks = [];
      main.inert = false;
      viewer = null;
      lastHtml = '';
    }

    function leave(note) {
      const was = role;
      shut();
      role = null;
      code = '';
      try { history.replaceState(null, '', location.pathname); } catch { /* keeps the address as it is */ }
      if (was) api.setNet(null);
      if (note) showChoice(note);
    }

    const listen = (target, type, fn, options) => {
      target.addEventListener(type, fn, options);
      undo.push(() => target.removeEventListener(type, fn, options));
    };

    // ---------- host ----------

    async function host() {
      shut();
      showBusy('Creating a room…');
      try {
        if (!navigator.onLine) throw Object.assign(new Error('offline'), { type: 'offline' });
        await loadPeer();
        let made = null;
        for (let n = 0; n < 4 && !made; n++) {
          const tryCode = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
          try { made = await openPeer(prefix + tryCode); code = tryCode; }
          catch (err) { if (!err || err.type !== 'unavailable-id') throw err; }
        }
        if (!made) throw new Error('no free code');
        peer = made;
      } catch (err) { shut(); showChoice(explain(err)); return; }
      role = 'host';
      guestCoarse = false;
      peer.on('connection', accept);
      // Losing the sign-up service doesn't break a running game, but a friend rejoining needs it back.
      peer.on('disconnected', () => { const p = peer; setTimeout(() => { if (peer === p && p && !p.destroyed) p.reconnect(); }, 1000); });
      peer.on('error', () => { /* a guest failing to reach us is theirs to report */ });
      setBar('Room ' + code + ' · waiting for your friend to join');
      showRoom();
    }

    function accept(c) {
      c.on('open', () => {
        if (conn && conn.open) { c.send({ t: 'full' }); setTimeout(() => c.close(), 400); }
      });
      c.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'hello') {
          if (conn && conn.open && conn !== c) return;
          if (msg.v !== VERSION) { c.send({ t: 'old' }); return; }
          conn = c;
          guestCoarse = !!msg.coarse;
          c.send({ t: 'hi', v: VERSION });
          setBar('Online · room ' + code + ' · you are ' + api.names()[0]);
          if (dlg.open) dlg.close();
          api.begin();
          setBar('Online · room ' + code + ' · you are ' + api.names()[0]);
          startCapture();
          return;
        }
        if (c !== conn) return;
        if (msg.t === 'ev') { if (viewer !== 0) replay(msg); }
        else if (msg.t === 'new') api.begin();
      });
      const gone = () => {
        if (c !== conn) return;
        conn = null;
        stopCapture();
        api.wait(null);
        main.inert = false;
        setBar('Room ' + code + ' · your friend left. They can rejoin with the same code.');
      };
      c.on('close', gone);
      c.on('error', gone);
    }

    function startCapture() {
      stopCapture();
      lastHtml = '';
      observer = new MutationObserver(schedule);
      observer.observe(main, { subtree: true, childList: true, attributes: true, characterData: true });
      // Sliders and text boxes change without touching the document, so look again now and then.
      pulse = setInterval(schedule, 400);
      if (api.game.keys) {
        // The host is player 1 whichever keys they prefer.
        const remap = (e) => {
          if (!e.isTrusted || !conn || !TO_P1[e.code]) return;
          if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLButtonElement) return;
          e.stopImmediatePropagation();
          e.preventDefault();
          key(e.type, TO_P1[e.code], e.repeat, document.body);
        };
        listen(window, 'keydown', remap, true);
        listen(window, 'keyup', remap, true);
      }
      schedule();
    }

    function stopCapture() {
      if (observer) observer.disconnect();
      observer = null;
      clearTimeout(snapTimer);
      snapTimer = 0;
      clearInterval(pulse);
      if (call) { try { call.close(); } catch { /* already closed */ } }
      call = null;
      filmed = [];
      undo.forEach((fn) => { try { fn(); } catch { /* already gone */ } });
      undo = [];
    }

    function schedule() {
      if (snapTimer) return;
      snapTimer = setTimeout(() => { snapTimer = 0; snapshot(); }, 50);
    }

    function snapshot() {
      if (!conn || !conn.open) return;
      // What a form control holds lives outside its HTML; note it down so the copy can show it.
      main.querySelectorAll('input, select, textarea').forEach((f) => {
        const v = f.type === 'checkbox' || f.type === 'radio' ? String(f.checked) : f.value;
        if (f.getAttribute('data-v') !== v) f.setAttribute('data-v', v);
      });
      const canvases = Array.from(main.querySelectorAll('canvas'));
      if (canvases.length !== filmed.length || canvases.some((c, i) => c !== filmed[i])) film(canvases);
      if (viewer === 0) return; // the screen is the host's alone just now
      const html = main.innerHTML;
      if (html === lastHtml) return;
      lastHtml = html;
      send({ t: 'dom', html });
    }

    function film(canvases) {
      if (call) { try { call.close(); } catch { /* already closed */ } }
      call = null;
      filmed = canvases;
      if (!canvases.length || !conn) return;
      try {
        const stream = new MediaStream();
        canvases.forEach((c) => c.captureStream(30).getVideoTracks().forEach((t) => {
          t.contentHint = 'detail'; // boards and text should stay sharp rather than smooth
          stream.addTrack(t);
        }));
        call = peer.call(conn.peer, stream);
      } catch { /* the guest still gets everything that isn't a canvas */ }
    }

    // Whose turn it is to look. 1 hides the host's own screen; 0 stops the copy and covers the guest's.
    function view(i, text) {
      if (role !== 'host') return;
      const names = api.names();
      viewer = i === 0 || i === 1 ? i : null;
      if (viewer === 1) api.wait(names[1] + "'s turn", text || 'This part is for their eyes only.');
      else api.wait(null);
      // A covered player must not reach the buttons underneath by keyboard either.
      main.inert = viewer === 1;
      send({ t: 'view', who: viewer, name: names[0], text: text || '' });
      if (viewer !== 0) { lastHtml = ''; schedule(); }
    }

    function key(type, code, repeat, target) {
      target.dispatchEvent(new KeyboardEvent(type, { key: KEY_OF[code] || code, code, repeat: !!repeat, bubbles: true, cancelable: true }));
    }

    // Does on the host's page what the guest did on their copy of it.
    function replay(m) {
      let node = main;
      for (const i of Array.isArray(m.p) ? m.p : []) {
        node = node.children[i];
        if (!node) return;
      }
      if (m.k === 'key') {
        const typing = m.p && (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement);
        const code = !typing && api.game.keys && TO_P2[m.code] ? TO_P2[m.code] : String(m.code || '');
        if (typing) node.dispatchEvent(new KeyboardEvent(m.type, { key: String(m.key || ''), code, bubbles: true, cancelable: true }));
        else if (TO_P2[m.code] && api.game.keys) key(m.type, code, m.r, document.body);
        else document.body.dispatchEvent(new KeyboardEvent(m.type, { key: String(m.key || ''), code, repeat: !!m.r, bubbles: true, cancelable: true }));
        return;
      }
      if (m.k === 'form') {
        if (node instanceof HTMLInputElement && (node.type === 'checkbox' || node.type === 'radio')) node.checked = m.v === 'true';
        else if ('value' in node) node.value = String(m.v);
        node.dispatchEvent(new Event(m.type === 'change' ? 'change' : 'input', { bubbles: true }));
        return;
      }
      const r = node.getBoundingClientRect();
      const init = {
        bubbles: true, cancelable: true, composed: true, view: window,
        clientX: r.left + m.x * r.width, clientY: r.top + m.y * r.height,
        button: m.b || 0, buttons: m.bs || 0,
      };
      if (m.k === 'pointer') {
        node.dispatchEvent(new PointerEvent(m.type, Object.assign(init, {
          pointerId: 1000 + (Number(m.id) % 1000 || 0), pointerType: m.pt || 'mouse', isPrimary: true, pressure: m.bs ? 0.5 : 0,
        })));
      } else if (m.k === 'wheel') {
        node.dispatchEvent(new WheelEvent('wheel', Object.assign(init, { deltaX: m.dx || 0, deltaY: m.dy || 0, ctrlKey: !!m.c })));
      } else if (m.k === 'mouse') {
        node.dispatchEvent(new MouseEvent(m.type, init));
      }
    }

    // ---------- guest ----------

    async function join(raw) {
      const want = String(raw || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      if (want.length !== 4) { showChoice('A room code is four letters.'); return; }
      shut();
      showBusy('Joining room ' + want + '…');
      try {
        if (!navigator.onLine) throw Object.assign(new Error('offline'), { type: 'offline' });
        await loadPeer();
        peer = await openPeer();
        code = want;
        await connect();
      } catch (err) { shut(); role = null; showChoice(explain(err)); return; }
      role = 'guest';
      mirror = el('main', 'wrap mirror');
      box.append(mirror);
      setBar('Online · room ' + code + ' · connected');
      try { history.replaceState(null, '', location.pathname + '?room=' + code); } catch { /* keeps the address as it is */ }
      if (dlg.open) dlg.close();
      watchMirror();
      if (pendingHtml != null) { paint(pendingHtml); pendingHtml = null; }
    }

    let pendingHtml = null;

    function connect() {
      return new Promise((resolve, reject) => {
        const c = peer.connect(prefix + code, { reliable: true });
        let settled = false;
        const finish = (ok, value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (ok) resolve(); else { try { c.close(); } catch { /* already closed */ } reject(value); }
        };
        const timer = setTimeout(() => finish(false, Object.assign(new Error('timeout'), { type: 'timeout' })), 15000);
        peer.on('error', (err) => { if (err && err.type === 'peer-unavailable') finish(false, err); });
        peer.on('call', (incoming) => {
          incoming.answer();
          incoming.on('stream', (stream) => { tracks = stream.getVideoTracks(); screen(); });
        });
        c.on('open', () => c.send({ t: 'hello', v: VERSION, coarse: matchMedia('(pointer: coarse)').matches }));
        c.on('data', (msg) => {
          if (!msg || typeof msg !== 'object') return;
          if (!settled) {
            if (msg.t === 'full' || msg.t === 'old') { finish(false, Object.assign(new Error(msg.t), { type: msg.t })); return; }
            if (msg.t !== 'hi') return;
            conn = c;
            finish(true);
            return;
          }
          if (c !== conn) return;
          if (msg.t === 'dom') { if (mirror) paint(String(msg.html)); else pendingHtml = String(msg.html); }
          else if (msg.t === 'view') {
            if (msg.who === 0) api.wait(String(msg.name || 'Your friend') + "'s turn", String(msg.text || '') || 'This part is for their eyes only.');
            else api.wait(null);
            if (mirror) mirror.inert = msg.who === 0;
          }
        });
        const gone = () => {
          if (!settled) finish(false, Object.assign(new Error('closed'), { type: 'closed' }));
          else if (c === conn) leave('The host left the room, or the connection dropped.');
        };
        c.on('close', gone);
        c.on('error', gone);
      });
    }

    // Makes the copy match the host's HTML, changing only what differs so nothing flickers.
    function paint(html) {
      const t = document.createElement('template');
      t.innerHTML = html;
      sync(mirror, t.content);
      const second = mirror.querySelector('.chip.p1 .name');
      if (second && second.textContent) setBar('Online · room ' + code + ' · you are ' + second.textContent);
      screen();
    }

    const isCanvas = (n) => n.nodeType === 1 && n.tagName === 'CANVAS';
    const alike = (have, want) => have.nodeType === want.nodeType
      && (have.nodeType !== 1 || (isCanvas(want) ? have.tagName === 'VIDEO' : have.tagName === want.tagName && have.namespaceURI === want.namespaceURI));

    function make(want) {
      if (want.nodeType !== 1) return document.importNode(want, false);
      let node;
      if (isCanvas(want)) {
        node = document.createElement('video');
        node.muted = true;
        node.autoplay = true;
        node.playsInline = true;
        node.disablePictureInPicture = true;
      } else {
        node = document.importNode(want, false);
      }
      fit(node, want);
      return node;
    }

    function fit(have, want) {
      if (want.nodeType !== 1) {
        if (have.nodeValue !== want.nodeValue) have.nodeValue = want.nodeValue;
        return;
      }
      const video = have.tagName === 'VIDEO';
      for (const a of Array.from(have.attributes)) {
        if (!want.hasAttribute(a.name) && !(video && /^(autoplay|muted|playsinline|disablepictureinpicture)$/.test(a.name))) have.removeAttribute(a.name);
      }
      for (const a of Array.from(want.attributes)) {
        if (video && (a.name === 'width' || a.name === 'height')) continue;
        if (have.getAttribute(a.name) !== a.value) have.setAttribute(a.name, a.value);
      }
      if (want.hasAttribute('data-v') && have !== document.activeElement) {
        const v = want.getAttribute('data-v');
        if (have.type === 'checkbox' || have.type === 'radio') have.checked = v === 'true';
        else if ('value' in have && have.value !== v) have.value = v;
      }
      if (!video) sync(have, want);
      // A <select> only takes its value once its options exist.
      if (have.tagName === 'SELECT' && want.hasAttribute('data-v') && have !== document.activeElement) have.value = want.getAttribute('data-v');
    }

    function sync(have, want) {
      let h = have.firstChild;
      for (let w = want.firstChild; w; w = w.nextSibling) {
        if (h && alike(h, w)) { fit(h, w); h = h.nextSibling; }
        else have.insertBefore(make(w), h);
      }
      while (h) { const next = h.nextSibling; h.remove(); h = next; }
    }

    // Puts each incoming video on the stand-in for its canvas.
    function screen() {
      if (!mirror) return;
      mirror.querySelectorAll('video').forEach((v, i) => {
        const t = tracks[i];
        if (!t || v.duoTrack === t) return;
        v.duoTrack = t;
        v.srcObject = new MediaStream([t]);
        const p = v.play();
        if (p && p.catch) p.catch(() => { /* starts on the first tap instead */ });
      });
    }

    function watchMirror() {
      const pathOf = (target) => {
        const p = [];
        for (let n = target; n !== mirror; n = n.parentElement) {
          if (!n || !n.parentElement) return null;
          p.unshift(Array.prototype.indexOf.call(n.parentElement.children, n));
        }
        return p;
      };
      const place = (e, target) => {
        const r = target.getBoundingClientRect();
        return { x: (e.clientX - r.left) / (r.width || 1), y: (e.clientY - r.top) / (r.height || 1) };
      };
      const emit = (k, e, target, extra) => {
        const p = pathOf(target);
        if (!p) return;
        send(Object.assign({ t: 'ev', k, type: e.type, p, b: e.button || 0, bs: e.buttons || 0 }, place(e, target), extra));
      };
      // A drag belongs to the thing it started on, wherever the finger wanders.
      const held = new Map();
      let lastHover = 0;
      const pointer = (e) => {
        if (e.type === 'pointerdown') {
          held.set(e.pointerId, e.target);
          try { e.target.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
        }
        const target = held.get(e.pointerId) || e.target;
        if (e.type === 'pointermove' && !held.has(e.pointerId)) {
          const now = performance.now();
          if (now - lastHover < 50) return;
          lastHover = now;
        }
        if (e.type === 'pointerup' || e.type === 'pointercancel') held.delete(e.pointerId);
        if (mirror.contains(target)) emit('pointer', e, target, { id: e.pointerId, pt: e.pointerType });
        mirror.querySelectorAll('video').forEach((v) => { if (v.paused && v.srcObject) v.play().catch(() => { /* still waiting */ }); });
      };
      ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((type) => listen(mirror, type, pointer, true));

      let mouseOn = null;
      const mouse = (e) => {
        if (e.type === 'mousedown') mouseOn = e.target;
        if (e.type === 'mousemove' && !mouseOn) return;
        const target = e.type === 'click' || e.type === 'dblclick' ? e.target : mouseOn || e.target;
        if (e.type === 'mouseup') mouseOn = null;
        if (target && mirror.contains(target)) emit('mouse', e, target);
      };
      ['mousedown', 'click', 'dblclick'].forEach((type) => listen(mirror, type, mouse, true));
      ['mousemove', 'mouseup'].forEach((type) => listen(window, type, mouse, true));

      listen(mirror, 'wheel', (e) => {
        if (!e.target.closest || !e.target.closest('svg, video')) return;
        e.preventDefault();
        emit('wheel', e, e.target, { dx: e.deltaX, dy: e.deltaY, c: e.ctrlKey });
      }, { capture: true, passive: false });

      const form = (e) => {
        const f = e.target;
        const p = pathOf(f);
        if (!p) return;
        const v = f.type === 'checkbox' || f.type === 'radio' ? String(f.checked) : f.value;
        send({ t: 'ev', k: 'form', type: e.type, p, v });
      };
      listen(mirror, 'input', form, true);
      listen(mirror, 'change', form, true);
      listen(mirror, 'submit', (e) => e.preventDefault(), true);
      listen(mirror, 'contextmenu', (e) => { if (e.target.closest && e.target.closest('video')) e.preventDefault(); }, true);

      const keys = (e) => {
        if (dlg.open || document.querySelector('dialog[open]')) return;
        const inMirror = mirror.contains(e.target);
        if (!inMirror && (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) return;
        const typing = inMirror && (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement);
        if (!typing && api.game.keys && /^(Arrow|Space|Key[WASD]$)/.test(e.code)) e.preventDefault();
        send({ t: 'ev', k: 'key', type: e.type, code: e.code, key: e.key, r: e.repeat, p: typing ? pathOf(e.target) : null });
      };
      listen(window, 'keydown', keys);
      listen(window, 'keyup', keys);
    }

    return {
      open() { if (role === 'host' && !conn) showRoom(); else showChoice(); },
      join,
      leave: () => leave(),
      view,
      request(what) { if (role === 'guest' && what === 'new') send({ t: 'new' }); },
    };
  }

  window.DuoOnline = { attach };
})();
