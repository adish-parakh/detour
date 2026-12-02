(() => {
  'use strict';

  const E = BywayEngine;
  const TIERS = E.TIERS;
  const PROMPTS = BYWAY_PROMPTS.map(E.compile);
  for (const p of PROMPTS) p.base = p.answers.length;
  const STOPS = 6;
  const SECONDS = 20;
  const STORE = 'byway.v1.';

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

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  const tierClass = (tier) => (tier == null ? 'tx' : 't' + tier);

  // ---------- live questions and judging ----------
  // A small relay (worker/byway-ai.js) writes fresh questions for each trip and judges answers
  // that aren't on a list. Without it, Byway plays from the built-in bank alone.

  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const AI_URL = String((LOCAL && store.get('aiUrl', '')) || window.BYWAY_AI_URL || '').replace(/\/+$/, '');

  async function post(path, body, ms) {
    const r = await fetch(AI_URL + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms),
    });
    if (!r.ok) throw new Error('relay ' + r.status);
    return r.json();
  }

  // A written question in the bank's own format, so it can also be passed to other players.
  function fromRaw(raw) {
    const p = E.compile(raw);
    p.raw = { q: raw.q, a: raw.a, note: raw.note || '', names: !!raw.names };
    p.ai = true;
    p.open = true;
    p.base = p.answers.length;
    return p;
  }

  async function writeTrip() {
    const out = await post('/trip', { n: STOPS, avoid: store.get('aiSeen', []) }, 45000);
    const list = [];
    for (const x of Array.isArray(out.questions) ? out.questions : []) {
      try {
        const p = fromRaw({ q: x.q, a: x.tiers.map((t) => t.join(',')).join(';'), note: x.note, names: x.people });
        if (p.answers.length >= 12 && !list.some((o) => o.id === p.id)) list.push(p);
      } catch { /* a malformed question is simply left out */ }
    }
    return list;
  }

  // A trip is written ahead on the home and result screens, so starting usually doesn't wait.
  let nextTrip = null;
  function prepareTrip() {
    if (AI_URL && !nextTrip) nextTrip = writeTrip().catch(() => []);
  }

  // n prompts for a trip: freshly written where possible, topped up from the bank.
  // `alive` says whether the caller still wants them once they arrive.
  async function takeTrip(n, alive) {
    let fresh = [];
    if (AI_URL) {
      prepareTrip();
      const waiting = nextTrip;
      fresh = (await waiting).slice(0, n);
      if (alive && !alive()) return null;
      if (nextTrip === waiting) nextTrip = null;
    }
    if (fresh.length) store.set('aiSeen', fresh.map((p) => p.q).concat(store.get('aiSeen', [])).slice(0, 40));
    return { prompts: fresh.concat(fresh.length < n ? drawPrompts(n - fresh.length) : []), fresh: fresh.length };
  }

  // Asks the judge about an answer that isn't listed. Gives { name, tier, typed } when it counts,
  // null when it doesn't, and undefined when the judge can't be reached.
  async function judge(p, text) {
    if (!AI_URL) return undefined;
    const key = E.tokens(text, p.drop).join('');
    if (!key) return null;
    if (!p.judged) p.judged = new Map();
    if (p.judged.has(key)) return p.judged.get(key);
    let verdict = null;
    try {
      const examples = TIERS.map((_, i) => p.answers.filter((a) => a.tier === i).slice(0, 10).map((a) => a.name));
      const out = await post('/judge', { q: p.q, note: p.note, answer: text, examples }, 8000);
      if (out.valid) verdict = { name: String(out.name || text), tier: Math.min(4, Math.max(0, Math.round(out.tier) - 1)), typed: text };
      if (verdict && out.listed && E.match(p, out.listed)) verdict.name = E.match(p, out.listed).name;
    } catch { return undefined; }
    p.judged.set(key, verdict);
    return verdict;
  }

  // Puts a judged answer on the question's list, or finds it there under another name.
  function admit(p, v, always) {
    const hit = always ? null : E.match(p, v.name);
    if (hit) return hit;
    const forms = [v.name, v.typed].filter(Boolean);
    const formTokens = forms.map((f) => E.tokens(f, p.drop));
    const keys = [...new Set(formTokens.map((t) => t.join('')))].filter((k) => k && !p.answers.some((a) => a.keys.includes(k)));
    const answer = { name: String(v.name).slice(0, 60), tier: Math.min(4, Math.max(0, v.tier | 0)), keys, formTokens, judged: true };
    p.answers.push(answer);
    return answer;
  }

  // ---------- state ----------

  const stage = $('#stage');
  let timed = store.get('timed', true);
  let trip = null;       // { prompts, results: [{ answer, points, how }], i }
  let ticker = 0;
  let guard = null;      // set while a convoy is running: asks before leaving it

  const blankStats = () => ({ trips: 0, best: 0, total: 0, roads: [0, 0, 0, 0, 0], missed: 0 });
  const getStats = () => ({ ...blankStats(), ...store.get('stats', {}) });

  // Questions don't repeat until the whole bank has been seen.
  function drawPrompts(n) {
    let seen = new Set(store.get('seen', []));
    let pool = PROMPTS.filter((p) => !seen.has(p.id));
    if (pool.length < n) { seen = new Set(); pool = PROMPTS.slice(); }
    const picked = shuffle(pool).slice(0, n);
    for (const p of picked) seen.add(p.id);
    store.set('seen', [...seen]);
    return picked;
  }

  const tripScore = () => trip.results.reduce((sum, r) => sum + r.points, 0);

  // The most a trip could score: some questions have no answer rare enough for the top roads.
  const possible = (t) => t.prompts.reduce((sum, p) => sum + TIERS[Math.max(...p.answers.map((a) => a.tier))].points, 0);

  // ---------- shared pieces ----------

  function ladder() {
    return TIERS.map((t, i) => el('li', { class: 't' + i },
      el('span', { class: 'pts', text: String(t.points) }),
      el('span', { class: 'nm', text: t.name }),
      el('span', { class: 'bl', text: t.blurb })));
  }

  function strip() {
    const road = el('div', { class: 'road', 'aria-hidden': 'true' });
    for (let i = 0; i < STOPS; i++) {
      if (i) road.append(el('span', { class: 'seg' }));
      const r = trip.results[i];
      road.append(el('span', { class: 'dot' + (r ? ' done ' + tierClass(r.answer ? r.answer.tier : null) : i === trip.i ? ' now' : '') }));
    }
    return el('div', { class: 'strip' }, road,
      el('div', { class: 'score' }, String(tripScore()), el('small', { text: 'pts' })));
  }

  // The full answer list for a stop. Lists run to hundreds, so each road shows its first
  // few answers (plus any that were picked) and unfolds on request.
  const SHOWN = 14;
  function board(p, mineIdx, pickedIdx) {
    const picked = pickedIdx || new Set();
    return el('div', { class: 'board' },
      el('p', { class: 'board-head', text: AI_URL
        ? `${p.answers.length} listed answers. Other correct answers are checked by the judge.`
        : `${p.answers.length} accepted answers` + (p.open ? ' (a long list, but this category has no fixed end)' : '') }),
      TIERS.map((t, i) => {
        const rows = p.answers.map((a, n) => ({ a, n })).filter((x) => x.a.tier === i);
        const chip = (x) => el('span', { class: 'chip' + (x.n === mineIdx ? ' mine' : picked.has(x.n) ? ' picked' : ''), text: x.a.name });
        const chips = el('div', { class: 'chips' });
        if (!rows.length) chips.append(el('span', { class: 'chip none', text: 'none' }));
        else if (rows.length <= SHOWN + 3) chips.append(...rows.map(chip));
        else {
          const chosen = rows.filter((x) => x.n === mineIdx || picked.has(x.n));
          const first = rows.filter((x) => !chosen.includes(x)).slice(0, Math.max(0, SHOWN - chosen.length));
          const rest = rows.filter((x) => !chosen.includes(x) && !first.includes(x));
          const more = el('button', { type: 'button', class: 'chip more', text: `+${rest.length} more` });
          more.addEventListener('click', () => { more.replaceWith(...rest.map(chip)); });
          chips.append(...chosen.map(chip), ...first.map(chip), more);
        }
        return el('div', { class: 'row t' + i },
          el('div', { class: 'lab' }, t.name, el('span', { text: `${t.points} pts · ${rows.length}` })),
          chips);
      }));
  }

  function show(cls, ...kids) {
    clearInterval(ticker);
    stage.className = 'stage ' + cls;
    stage.replaceChildren(...kids.flat().filter(Boolean));
    window.scrollTo({ top: 0 });
  }

  // ---------- views ----------

  function home() {
    trip = null;
    starting++;
    prepareTrip();
    const s = getStats();
    show('home',
      el('div', { class: 'eyebrow', text: 'Unlimited trivia trips' }),
      el('h2', { text: 'Take the answer less travelled.' }),
      el('p', { class: 'lede', text: 'Every stop is a broad question with dozens or hundreds of right answers. Anyone can say the obvious one. The rarer yours is, the more it scores. ' + (AI_URL
        ? 'Fresh questions are written for every trip, and a live judge checks any answer that is not on the list.'
        : `${PROMPTS.length} questions, ${PROMPTS.reduce((n, p) => n + p.answers.length, 0).toLocaleString()} answers.`) }),
      el('ul', { class: 'ladder' }, ladder()),
      el('div', { class: 'cta' },
        el('button', { type: 'button', class: 'primary', id: 'startBtn', text: 'Start a trip', onclick: startTrip }),
        el('button', { type: 'button', class: 'ghost big', id: 'convoyBtn', text: 'Play with friends', onclick: () => { if (window.BywayConvoy) BywayConvoy.open(); } })),
      el('p', { class: 'meta', text: `${STOPS} stops · ${timed ? SECONDS + ' seconds each' : 'no clock'}` + (s.trips ? ` · best ${s.best}` : '') }),
    );
    $('#startBtn').focus({ preventScroll: true });
  }

  let starting = 0;   // goes up whenever a pending start should be dropped

  function begin(prompts) {
    starting++;
    trip = { prompts, results: [], i: 0 };
    ask();
  }

  async function startTrip() {
    if (!AI_URL) { begin(drawPrompts(STOPS)); return; }
    const turn = ++starting;
    trip = null;
    show('home loading',
      el('div', { class: 'eyebrow', text: 'Getting ready' }),
      el('h2', { text: 'Writing fresh questions…' }),
      el('p', { class: 'lede', text: 'A new set is written for every trip. This can take a few seconds.' }),
      el('div', { class: 'under' },
        el('button', { type: 'button', class: 'linkish', text: 'Play the built-in questions instead', onclick: () => begin(drawPrompts(STOPS)) })));
    const got = await takeTrip(STOPS, () => turn === starting);
    if (!got) return;
    if (!got.fresh) toast('The question writer is busy. Playing the built-in questions.');
    begin(got.prompts);
  }

  function ask() {
    const p = trip.prompts[trip.i];
    const tried = [];
    const input = el('input', {
      type: 'text', id: 'answer', placeholder: 'Type an answer…', autocomplete: 'off',
      autocapitalize: 'off', spellcheck: 'false', 'aria-label': p.q, enterkeyhint: 'go',
    });
    const say = el('p', { class: 'say', role: 'status' });
    const form = el('form', { class: 'answer' }, input, el('button', { type: 'submit', class: 'primary', text: 'Lock in' }));
    const fill = el('div', { class: 'fill' });
    const secs = el('span', { class: 'secs', text: String(SECONDS) });
    const clock = timed ? el('div', { class: 'clock' }, el('div', { class: 'track' }, fill), secs) : null;

    let checking = false, expired = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (checking) return;
      const text = input.value.trim();
      if (!text) return;
      let answer = E.match(p, text);
      let refused = false;
      if (!answer && AI_URL) {
        const t = trip, i = trip.i;
        checking = true;
        input.disabled = true;
        form.classList.add('checking');
        say.replaceChildren('Checking ', el('b', { text: `“${text}”` }), ' with the judge…');
        const verdict = await judge(p, text);
        if (trip !== t || t.i !== i || t.results[i]) return;   // the stop ended while we waited
        checking = false;
        input.disabled = false;
        form.classList.remove('checking');
        if (verdict) answer = admit(p, verdict);
        refused = verdict === null;
        if (!answer && expired) { settle({ answer: null, points: 0, how: 'timeout' }); return; }
        input.focus({ preventScroll: true });
      }
      if (answer) { settle({ answer, points: TIERS[answer.tier].points, how: 'answered' }); return; }
      tried.push(text);
      say.replaceChildren(el('b', { text: `“${text}”` }), refused ? " didn't get past the judge. Try another." : " isn't on the list. Try another.");
      input.value = '';
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
    });

    show('ask',
      strip(),
      el('div', { class: 'eyebrow', text: `Stop ${trip.i + 1} of ${STOPS}` }),
      el('h2', { text: p.q }),
      clock,
      form,
      say,
      el('div', { class: 'under' },
        el('button', { type: 'button', class: 'linkish', text: 'Quit trip', onclick: home }),
        el('button', { type: 'button', class: 'linkish', text: 'Skip this stop', onclick: () => settle({ answer: null, points: 0, how: 'skipped' }) })),
    );
    input.focus({ preventScroll: true });

    if (timed) {
      const limit = SECONDS * 1000;
      const end = performance.now() + limit;
      ticker = setInterval(() => {
        const left = end - performance.now();
        if (left <= 0) {
          // An answer with the judge when the clock runs out still gets its verdict.
          if (checking) { expired = true; fill.style.transform = 'scaleX(0)'; secs.textContent = '0'; return; }
          settle({ answer: null, points: 0, how: 'timeout' });
          return;
        }
        fill.style.transform = `scaleX(${left / limit})`;
        secs.textContent = String(Math.ceil(left / 1000));
        clock.classList.toggle('low', left < 5000);
      }, 100);
    }
  }

  function settle(result) {
    clearInterval(ticker);
    trip.results[trip.i] = result;
    reveal();
  }

  function reveal() {
    const p = trip.prompts[trip.i];
    const r = trip.results[trip.i];
    const last = trip.i === STOPS - 1;
    let verdict;
    if (r.answer) {
      const tier = TIERS[r.answer.tier];
      const commoner = E.commonerCount(p, r.answer);
      const others = p.answers.length - 1;
      verdict = el('div', { class: 'verdict ' + tierClass(r.answer.tier) },
        el('div', { class: 'big', text: '+' + r.points }),
        el('div', { class: 'what' },
          el('div', { class: 'road-name', text: tier.name }),
          el('div', { class: 'yours', text: r.answer.name }),
          el('div', { class: 'why', text: !commoner ? tier.blurb + '.' : commoner === others ? 'Rarer than every other accepted answer.' : `Rarer than ${commoner} of the ${others} other accepted answers.` })));
    } else {
      verdict = el('div', { class: 'verdict tx' },
        el('div', { class: 'big', text: '0' }),
        el('div', { class: 'what' },
          el('div', { class: 'road-name', text: 'No answer' }),
          el('div', { class: 'yours', text: r.how === 'timeout' ? 'Out of time' : 'Skipped' }),
          el('div', { class: 'why', text: 'Here is what would have counted.' })));
    }


    const nextBtn = el('button', {
      type: 'button', class: 'primary', id: 'nextBtn', text: last ? 'See the trip' : 'Next stop',
      onclick: () => { if (last) summary(); else { trip.i++; ask(); } },
    });

    show('reveal',
      strip(),
      el('div', { class: 'eyebrow', text: `Stop ${trip.i + 1} of ${STOPS}` }),
      el('p', { class: 'q', text: p.q }),
      verdict,
      board(p, r.answer ? p.answers.indexOf(r.answer) : -1),
      p.note ? el('p', { class: 'note', text: p.note }) : null,
      el('div', { class: 'next' }, nextBtn),
    );
    nextBtn.focus({ preventScroll: true });
  }

  function rank(score, outOf) {
    const share = score / outOf;
    if (share >= 0.9) return 'Off the map';
    if (share >= 0.7) return 'Pathfinder';
    if (share >= 0.5) return 'Scenic router';
    if (share >= 0.25) return 'Day tripper';
    return 'Sunday driver';
  }

  function summary() {
    const score = tripScore();
    const outOf = possible(trip);
    const s = getStats();
    const isBest = score > s.best && score > 0;
    s.trips++;
    s.total += score;
    s.best = Math.max(s.best, score);
    for (const r of trip.results) { if (r.answer) s.roads[r.answer.tier]++; else s.missed++; }
    store.set('stats', s);

    prepareTrip();   // the next trip is written while this one's result is read
    const finished = trip;
    trip = { ...trip, i: STOPS };
    show('summary',
      strip(),
      el('div', { class: 'eyebrow', text: 'Trip complete' }),
      el('div', { class: 'total' }, el('b', { text: String(score) }), el('span', { text: `of a possible ${outOf}` })),
      el('div', { class: 'title' }, rank(score, outOf), isBest && s.trips > 1 ? el('span', { class: 'badge', text: 'New best' }) : null),
      el('ol', { class: 'legs' }, finished.prompts.map((p, i) => {
        const r = finished.results[i];
        return el('li', { class: tierClass(r.answer ? r.answer.tier : null) },
          el('span', { class: 'lq', text: p.q }),
          el('span', { class: 'la', text: r.answer ? `${r.answer.name} · ${TIERS[r.answer.tier].name}` : r.how === 'timeout' ? 'Out of time' : 'Skipped' }),
          el('span', { class: 'lp', text: String(r.points) }));
      })),
      el('div', { class: 'cta' },
        el('button', { type: 'button', class: 'primary', id: 'againBtn', text: 'New trip', onclick: startTrip }),
        el('button', { type: 'button', class: 'ghost', text: 'Copy result', onclick: () => share(finished, score, outOf) })),
    );
    trip = null;
    $('#againBtn').focus({ preventScroll: true });
  }

  function share(t, score, outOf) {
    const marks = ['▁', '▂', '▄', '▆', '█'];
    const text = `Byway · ${score}/${outOf} · ${rank(score, outOf)}\n` + t.results.map((r) => (r.answer ? marks[r.answer.tier] : '·')).join(' ');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Result copied'), () => toast(text));
    } else {
      toast(text);
    }
  }

  // ---------- header controls ----------

  function paintClock() {
    const b = $('#clockBtn');
    b.textContent = timed ? `Clock: ${SECONDS}s` : 'Clock: off';
    b.setAttribute('aria-pressed', String(timed));
    b.title = timed ? 'Switch to a relaxed game with no clock' : `Switch to ${SECONDS} seconds per stop`;
  }

  $('#clockBtn').addEventListener('click', () => {
    timed = !timed;
    store.set('timed', timed);
    paintClock();
    if (guard) return;
    if (!trip) home();
    else toast(timed ? 'Clock on from the next stop' : 'Clock off from the next stop');
  });

  $('#homeBtn').addEventListener('click', () => { if (guard && !guard()) return; home(); });
  $('#helpBtn').addEventListener('click', () => $('#helpDlg').showModal());

  function showStats() {
    const s = getStats();
    $('#statGrid').replaceChildren(
      ...[[s.trips, 'Trips'], [s.best, 'Best trip'], [s.trips ? Math.round(s.total / s.trips) : '—', 'Average'], [s.roads[4], 'Uncharted finds']]
        .map(([v, k]) => el('div', null, el('b', { text: String(v) }), el('span', { text: k }))));
    const rows = [...TIERS.map((t, i) => [t.name, s.roads[i], 't' + i]), ['No answer', s.missed, 'tx']];
    const max = Math.max(1, ...rows.map((r) => r[1]));
    $('#statDist').replaceChildren(...rows.map(([label, n, cls]) => {
      const bar = el('i', { text: String(n) });
      bar.style.width = Math.max(8, 100 * n / max) + '%';
      return el('div', { class: 'bar ' + cls }, el('span', { text: label }), el('div', null, bar));
    }));
    $('#statsDlg').showModal();
  }

  $('#statsBtn').addEventListener('click', showStats);
  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('Clear your Byway stats and seen-question history?')) return;
    store.set('stats', blankStats());
    store.set('seen', []);
    $('#statsDlg').close();
    if (!trip && !guard) home();
    toast('Stats cleared');
  });

  document.querySelectorAll('dialog').forEach((dlg) => dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }));

  // What the convoy (multiplayer) script needs from this one.
  window.BywayKit = {
    el, show, toast, store, PROMPTS, TIERS, STOPS, tierClass, drawPrompts, home, board,
    live: !!AI_URL, takeTrip, fromRaw, judge, admit,
    setGuard(fn) { guard = fn; },
  };

  // ---------- boot ----------

  $('#helpLadder').replaceChildren(...ladder());
  paintClock();
  home();
  if (!store.get('seenHelp', false)) {
    store.set('seenHelp', true);
    $('#helpDlg').showModal();
  }
})();
