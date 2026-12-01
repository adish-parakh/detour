(() => {
  'use strict';

  const EPOCH = Date.UTC(2026, 10, 30); // Daily page No. 1
  const STORE = 'phrasebook.v1.';
  const TRIES = 6;
  const CLUES = PHRASEBOOK_CLUES;

  // ---------- languages ----------

  const LANGS = PHRASEBOOK_LANGS.map((r, id) => ({
    id,
    name: r[0],
    aliases: r[1] ? r[1].split(',').map((s) => s.trim()) : [],
    family: r[2], branch: r[3], group: r[4],
    lat: r[5], lon: r[6], home: r[7],
    entries: r.length > 8 ? r.slice(8, 14) : null,
    romanised: !!r[14],
    // Its own script for each entry, where the row is romanised. The last entry already
    // carries both, written as "script (latin)".
    script: (typeof PHRASEBOOK_SCRIPT !== 'undefined' && PHRASEBOOK_SCRIPT[r[0]]) || null,
  }));

  // Splits an entry into what to show large and the Latin letters to show beneath it.
  function entryParts(lang, i) {
    const text = lang.entries[i];
    if (lang.script && i < lang.script.length) return { main: lang.script[i], latin: text };
    const both = lang.romanised && /^(.*\S)\s*\((.+)\)$/.exec(text);
    return both ? { main: both[1], latin: both[2] } : { main: text, latin: '' };
  }
  const TARGETS = LANGS.filter((l) => l.entries).map((l) => l.id);
  const byName = new Map(LANGS.map((l) => [l.name, l]));

  function norm(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  const INDEX = LANGS.map((l) => ({ id: l.id, name: l.name, keys: [l.name, ...l.aliases].map(norm) }));

  // 0 unrelated · 1 same family · 2 same branch · 3 same group · 4 the same language
  function kinship(a, b) {
    if (a.id === b.id) return 4;
    if (a.family !== b.family) return 0;
    if (!a.branch || a.branch !== b.branch) return 1;
    if (!a.group || a.group !== b.group) return 2;
    return 3;
  }
  const KIN_LABEL = ['Unrelated', 'Same family', 'Same branch', 'Same group', 'Correct'];
  const sharedNode = (level, lang) => [null, lang.family, lang.branch, lang.group][level] || '';

  const rad = (d) => d * Math.PI / 180;

  function distanceKm(a, b) {
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // Constant compass bearing, which is the direction you would draw on a flat map.
  function bearing(a, b) {
    let dLon = rad(b.lon - a.lon);
    if (dLon > Math.PI) dLon -= 2 * Math.PI;
    if (dLon < -Math.PI) dLon += 2 * Math.PI;
    const stretch = (lat) => Math.log(Math.tan(Math.PI / 4 + rad(lat) / 2));
    return (Math.atan2(dLon, stretch(b.lat) - stretch(a.lat)) * 180 / Math.PI + 360) % 360;
  }
  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const compass = (deg) => COMPASS[Math.round(deg / 45) % 8];
  const roundKm = (km) => (km < 100 ? Math.round(km / 10) * 10 : km < 1000 ? Math.round(km / 50) * 50 : Math.round(km / 100) * 100);

  // ---------- helpers ----------

  const $ = (s) => document.querySelector(s);

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid);
    return node;
  }

  function svg(pathData, rotate) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    if (rotate != null) s.style.transform = `rotate(${rotate}deg)`;
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', pathData);
    s.append(p);
    return s;
  }

  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(STORE + key);
        return v == null ? fallback : JSON.parse(v);
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(STORE + key, JSON.stringify(value)); } catch { /* storage unavailable */ }
    },
  };

  function mulberry32(a) {
    return () => {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function shuffled(list, rnd) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  function entryCell(lang, i) {
    const { main, latin } = entryParts(lang, i);
    return el('dd', { lang: 'und' }, el('span', { class: 'native', text: main }), latin ? el('span', { class: 'latin', text: latin }) : null);
  }

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------- game state ----------

  const games = { daily: null, free: null };
  let game = null; // { mode, day, target, guesses: [id], over, won, fresh }

  function today() {
    const now = new Date();
    return Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH) / 864e5) + 1;
  }

  // Every language comes up once before any repeats, in an order fixed by the date.
  function dailyTarget(day) {
    const n = TARGETS.length;
    const cycle = Math.floor((day - 1) / n);
    const order = shuffled(TARGETS, mulberry32(Math.imul(cycle + 101, 0x9E3779B1) >>> 0));
    return order[((day - 1) % n + n) % n];
  }

  function freeTarget() {
    let recent = store.get('recent', []);
    let pool = TARGETS.filter((id) => !recent.includes(LANGS[id].name));
    if (!pool.length) { recent = []; pool = TARGETS.slice(); }
    const id = pool[Math.floor(Math.random() * pool.length)];
    recent.push(LANGS[id].name);
    store.set('recent', recent.slice(-Math.floor(TARGETS.length * 0.75)));
    return id;
  }

  function blank(mode, target, day = 0) {
    return { mode, day, target, guesses: [], over: false, won: false, fresh: -1 };
  }

  function applyGuess(g, id) {
    g.guesses.push(id);
    if (id === g.target) { g.over = true; g.won = true; }
    else if (g.guesses.length >= TRIES) g.over = true;
  }

  function loadDaily() {
    const day = today();
    const g = blank('daily', dailyTarget(day), day);
    const saved = store.get('daily.' + day, null);
    if (saved && Array.isArray(saved.g)) {
      for (const name of saved.g) {
        const lang = byName.get(name);
        if (lang && !g.over && !g.guesses.includes(lang.id)) applyGuess(g, lang.id);
      }
    }
    return g;
  }

  function saveDaily(g) {
    if (g.mode !== 'daily') return;
    const prev = store.get('daily.' + g.day, {});
    store.set('daily.' + g.day, { g: g.guesses.map((id) => LANGS[id].name), counted: !!prev.counted });
  }

  const blankStats = () => ({ played: 0, won: 0, streak: 0, best: 0, lastWin: 0, dist: {} });

  function recordDaily(g) {
    const rec = store.get('daily.' + g.day, {});
    if (rec.counted) return;
    rec.counted = true;
    store.set('daily.' + g.day, rec);
    const s = { ...blankStats(), ...store.get('stats', {}) };
    s.played++;
    if (g.won) {
      s.won++;
      s.streak = s.lastWin === g.day - 1 ? s.streak + 1 : 1;
      s.best = Math.max(s.best, s.streak);
      s.lastWin = g.day;
      s.dist[g.guesses.length] = (s.dist[g.guesses.length] || 0) + 1;
    } else {
      s.streak = 0;
      s.dist.x = (s.dist.x || 0) + 1;
    }
    store.set('stats', s);
  }

  // ---------- rendering ----------

  const UP = 'M12 20V5M6 11l6-6 6 6';
  const CHECK = 'M5 12.5l4.5 4.5L19 7';

  function render() {
    const g = game;
    const target = LANGS[g.target];
    document.body.dataset.mode = g.mode;
    document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === g.mode)));

    const dateLabel = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    $('#pageTitle').textContent = g.mode === 'daily' ? `Daily page · No. ${g.day} · ${dateLabel}` : 'Free play';
    $('#pageCount').textContent = g.over ? '' : `Guess ${g.guesses.length + 1} of ${TRIES}`;

    const shown = g.over ? CLUES.length : Math.min(CLUES.length, g.guesses.length + 1);
    $('#entries').replaceChildren(...CLUES.map((label, i) => {
      if (i < shown) {
        return el('div', { class: 'entry' + (i === g.fresh ? ' fresh' : '') },
          el('dt', { text: label }), entryCell(target, i));
      }
      const after = i; // entry i appears once i guesses have missed
      return el('div', { class: 'entry locked' },
        el('dt', { text: label }), el('dd', { text: `after ${plural(after, 'miss', 'misses')}` }));
    }));
    $('#romNote').hidden = !target.romanised;

    const list = $('#guessList');
    if (!g.guesses.length) {
      list.replaceChildren(el('li', { class: 'empty', text: 'Each guess shows how closely related your language is, and which way to look.' }));
    } else {
      list.replaceChildren(...g.guesses.map((id, i) => {
        const lang = LANGS[id];
        const level = kinship(lang, target);
        const node = sharedNode(level, lang);
        const kin = el('span', { class: 'kinship' }, el('b', { text: KIN_LABEL[level] }), node ? ` · ${node}` : '');
        let where;
        if (level === 4) {
          where = el('span', { class: 'where' }, el('span', { class: 'arrow' }, svg(CHECK)));
        } else {
          const km = distanceKm(lang, target);
          const deg = bearing(lang, target);
          where = el('span', { class: 'where', title: `From ${lang.home}` },
            el('span', null, `${roundKm(km).toLocaleString()} km`, el('small', { text: compass(deg) })),
            el('span', { class: 'arrow' }, svg(UP, deg)));
        }
        return el('li', { class: 'k' + level },
          el('span', { class: 'n', text: String(i + 1) }),
          el('span', { class: 'name', text: lang.name }),
          where, kin);
      }).reverse());
    }

    $('#guess').disabled = g.over;
    $('#goBtn').disabled = g.over;
    $('#guessForm').hidden = g.over;
    renderResult(g, target);
    g.fresh = -1;
  }

  function renderResult(g, target) {
    const box = $('#result');
    if (!g.over) { box.hidden = true; box.replaceChildren(); return; }
    const tree = [target.family, target.branch, target.group].filter(Boolean).join(' › ');
    const next = g.mode === 'daily'
      ? el('button', { type: 'button', class: 'ghost', text: 'Play a free page', onclick: () => setMode('free') })
      : el('button', { type: 'button', class: 'ghost', text: 'New page', onclick: newFree });
    box.hidden = false;
    box.className = 'result' + (g.won ? '' : ' lost');
    box.replaceChildren(...[
      el('div', { class: 'eyebrow', text: g.won ? `Solved in ${plural(g.guesses.length, 'guess', 'guesses')}` : 'Out of guesses. It was' }),
      el('h3', { text: target.name }),
      el('p', { class: 'tree', text: tree }),
      el('p', { text: `Homeland: ${target.home}.` }),
      g.mode === 'daily' ? el('p', { text: 'A new daily page appears at midnight.' }) : null,
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'primary', text: 'Copy result', onclick: () => share(g) }),
        next),
    ].filter(Boolean));
  }

  function share(g) {
    const target = LANGS[g.target];
    const marks = ['○', '◔', '◑', '◕', '●'];
    const text = [
      g.mode === 'daily' ? `Phrasebook · Daily No. ${g.day}` : 'Phrasebook · Free play',
      `${g.guesses.map((id) => marks[kinship(LANGS[id], target)]).join('')} ${g.won ? g.guesses.length : 'X'}/${TRIES}`,
    ].join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Result copied'), () => toast(text));
    } else {
      toast(text);
    }
  }

  function showStats() {
    const s = { ...blankStats(), ...store.get('stats', {}) };
    $('#statGrid').replaceChildren(
      ...[[s.played, 'Played'], [s.played ? Math.round(100 * s.won / s.played) + '%' : '—', 'Solved'], [s.streak, 'Streak'], [s.best, 'Best streak']]
        .map(([v, k]) => el('div', null, el('b', { text: String(v) }), el('span', { text: k }))));
    const rows = [...Array.from({ length: TRIES }, (_, i) => [String(i + 1), String(i + 1)]), ['x', 'Lost']];
    const max = Math.max(1, ...rows.map(([k]) => s.dist[k] || 0));
    $('#statDist').replaceChildren(...rows.map(([k, label]) => {
      const n = s.dist[k] || 0;
      const bar = el('i', { text: String(n) });
      bar.style.width = Math.max(8, 100 * n / max) + '%';
      return el('div', { class: 'bar' + (k === 'x' ? ' lost' : '') }, el('span', { text: label }), el('div', null, bar));
    }));
    $('#statsDlg').showModal();
  }

  // ---------- guess input ----------

  const input = $('#guess');
  const suggest = $('#suggest');
  let options = [];
  let active = -1;

  function search(q) {
    const nq = norm(q);
    if (!nq) return [];
    const out = [];
    for (const e of INDEX) {
      let score = 9;
      for (const k of e.keys) {
        if (k === nq) score = 0;
        else if (k.startsWith(nq)) score = Math.min(score, 1);
        else if (k.includes(nq)) score = Math.min(score, 2);
      }
      if (score < 9) out.push({ e, score });
    }
    out.sort((x, y) => x.score - y.score || x.e.name.localeCompare(y.e.name));
    return out.slice(0, 8).map((x) => x.e);
  }

  function closeSuggest() {
    options = [];
    active = -1;
    suggest.hidden = true;
    suggest.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function renderSuggest() {
    options = game && !game.over ? search(input.value) : [];
    if (!options.length) { closeSuggest(); return; }
    active = 0;
    suggest.replaceChildren(...options.map((o, i) => el('li', {
      id: 'opt-' + i, role: 'option', 'aria-selected': String(i === active),
      onmousedown: (e) => { e.preventDefault(); submit(o.id); },
    }, el('span', { text: o.name }), game.guesses.includes(o.id) ? el('small', { text: 'tried' }) : null)));
    suggest.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-activedescendant', 'opt-0');
  }

  function moveActive(step) {
    if (!options.length) return;
    active = (active + step + options.length) % options.length;
    [...suggest.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    input.setAttribute('aria-activedescendant', 'opt-' + active);
    suggest.children[active].scrollIntoView({ block: 'nearest' });
  }

  input.addEventListener('input', renderSuggest);
  input.addEventListener('focus', renderSuggest);
  input.addEventListener('blur', closeSuggest);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Escape') closeSuggest();
  });

  $('#guessForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    if (!options.length) options = search(input.value);
    const pick = options[Math.max(active, 0)];
    if (!pick) { toast("That language isn't in this phrasebook."); return; }
    submit(pick.id);
  });

  // ---------- flow ----------

  function submit(id) {
    const g = game;
    if (!g || g.over) return;
    if (g.guesses.includes(id)) { toast(`You already tried ${LANGS[id].name}.`); return; }
    applyGuess(g, id);
    g.fresh = g.over ? -1 : g.guesses.length; // the entry this miss just unlocked
    saveDaily(g);
    if (g.over && g.mode === 'daily') recordDaily(g);
    input.value = '';
    closeSuggest();
    render();
    if (!g.over) input.focus({ preventScroll: true });
  }

  function newFree() {
    games.free = blank('free', freeTarget());
    game = games.free;
    render();
  }

  function setMode(mode) {
    if (mode === 'daily') {
      if (!games.daily || games.daily.day !== today()) games.daily = loadDaily();
      game = games.daily;
      render();
    } else if (games.free) {
      game = games.free;
      render();
    } else {
      newFree();
    }
    store.set('mode', mode);
  }

  document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#newBtn').addEventListener('click', newFree);
  $('#helpBtn').addEventListener('click', () => $('#helpDlg').showModal());
  $('#statsBtn').addEventListener('click', showStats);
  document.querySelectorAll('dialog').forEach((dlg) => dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }));

  setMode(store.get('mode', 'daily') === 'free' ? 'free' : 'daily');
  if (!store.get('seenHelp', false)) {
    store.set('seenHelp', true);
    $('#helpDlg').showModal();
  }

  window.phrasebook = { LANGS, TARGETS, kinship, distanceKm, bearing, dailyTarget, get game() { return game; } };
})();
