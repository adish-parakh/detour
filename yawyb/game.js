// Yawyb: Byway in reverse. Byway gives the category and asks for an answer; Yawyb shows answers,
// rarest first, and asks for the category. It plays from Byway's question banks and uses
// Byway's engine (../byway/engine.js) to read them.

// ---------- rules ----------
// No DOM in this part, so it can be tested on its own.

var YawybRules = (() => {
  'use strict';

  const E = BywayEngine;

  const POINTS = [100, 85, 70, 55, 40, 30, 20, 10];   // a correct pick after 1, 2, 3… clues
  const MAX_CLUES = POINTS.length;
  const OPTIONS = 8;                                  // the true category and seven decoys

  // What a correct pick is worth once `shown` clues are on the table.
  const worth = (shown) => (shown >= 1 && shown <= MAX_CLUES ? POINTS[shown - 1] : 0);

  function shuffle(list, rnd) {
    const random = rnd || Math.random;
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // "Name a chemical element" -> "Chemical element": how a question reads as a category.
  function category(q) {
    const text = String(q).replace(/^Name\s+(?:an?|the|any|one of the)\s+/i, '');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  // The clues for a question, in the order they are shown: up to eight answers running from
  // the rarest road down to the most obvious. Where a road has too few answers the gap is
  // filled from the rarest answers left over.
  const PLAN = [4, 4, 3, 3, 2, 2, 1, 0];
  function pickClues(p, rnd) {
    const roads = [0, 1, 2, 3, 4].map((tier) => shuffle(p.answers.filter((a) => a.tier === tier), rnd));
    const out = [];
    for (const tier of PLAN) if (roads[tier].length) out.push(roads[tier].pop());
    for (let tier = 4; tier >= 0 && out.length < MAX_CLUES; tier--) {
      while (roads[tier].length && out.length < MAX_CLUES) out.push(roads[tier].pop());
    }
    return out.map((a, i) => ({ a, i })).sort((x, y) => y.a.tier - x.a.tier || x.i - y.i).map((x) => x.a);
  }

  // Whether an answer to one question would also be accepted for question `p`, as far as the
  // bank can tell: under any of its spellings, by the engine's own (forgiving) matching.
  function fits(p, clue) {
    return p.answers.some((a) => a.keys.some((k) => clue.keys.includes(k))) || !!E.match(p, clue.name) ||
      clue.formTokens.some((form) => !!E.match(p, form.join(' ')));
  }

  // The words that say what a question is about.
  const FILLER = ['name', 'that', 'has', 'have', 'had', 'who', 'with', 'and', 'for', 'the', 'its', 'any', 'other', 'between', 'been', 'was', 'were', 'from', 'this', 'one', 'own'];
  const topic = (q) => new Set(E.tokens(q).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !FILLER.includes(w)).map((w) => w.replace(/(?:es|s)$/, '')));
  const within = (a, b) => [...a].every((w) => b.has(w));

  // Seven wrong categories to sit beside the right one. A decoy is never a question that any of
  // the round's clues would also answer, nor one that is just a wider or narrower wording of
  // the target ("a city in Europe" beside "a capital city in Europe"): its list may simply be
  // missing the clue. Among the rest, the most plausible are preferred: the same part of the
  // bank, similar wording, the same kind of answer (people or not).
  function decoys(target, clues, pool, n, rnd) {
    const random = rnd || Math.random;
    const want = n == null ? OPTIONS - 1 : n;
    const about = topic(target.q);
    const scored = [];
    for (const p of pool) {
      if (p === target || p.id === target.id) continue;
      const theirs = topic(p.q);
      if (theirs.size && about.size && (within(theirs, about) || within(about, theirs))) continue;
      const shared = [...theirs].filter((w) => about.has(w)).length;
      scored.push({ p, score: (p.section === target.section ? 3 : 0) + Math.min(3, shared) * 1.5 + (p.names === target.names ? 1 : 0) + random() * 2 });
    }
    scored.sort((x, y) => y.score - x.score);
    // Checking the clues against a question's whole answer list is the slow part, so it is
    // done down the ranking and only until there are enough decoys.
    const out = [];
    const labels = new Set([category(target.q).toLowerCase()]);
    for (const { p } of scored) {
      if (out.length >= want) break;
      const label = category(p.q).toLowerCase();
      if (labels.has(label)) continue;   // two options must never read the same
      if (clues.some((c) => fits(p, c))) continue;
      labels.add(label);
      out.push(p);
    }
    return out;
  }

  // Everything a round needs: the question, its clues and the shuffled options.
  // `avoid` are questions that shouldn't turn up as decoys (the game's other rounds).
  function deal(target, pool, avoid, rnd) {
    const clues = pickClues(target, rnd);
    const others = decoys(target, clues, pool.filter((p) => !(avoid || []).includes(p)), OPTIONS - 1, rnd);
    return { p: target, clues, options: shuffle(others.concat(target), rnd) };
  }

  // A typed guess checked on this device: 'right' when it names every topic word of the category
  // and little else, 'close' when it shares some, otherwise 'wrong'. The AI judge, when it can be
  // reached, has the final say; this is the fallback and the quick path for exact answers.
  function localGuess(target, text) {
    const want = topic(target.q), got = topic(text);
    if (!want.size || !got.size) return 'wrong';
    const hit = [...want].filter((w) => got.has(w)).length;
    if (hit === want.size && got.size === want.size) return 'right';
    return hit ? 'close' : 'wrong';
  }

  return { POINTS, MAX_CLUES, OPTIONS, worth, shuffle, category, pickClues, fits, decoys, deal, topic, localGuess };
})();

// ---------- the game ----------

(() => {
  'use strict';
  if (typeof document === 'undefined') return;

  const E = BywayEngine;
  const R = YawybRules;
  const TIERS = E.TIERS;
  const ROUNDS = 6;           // a solo game; with two players it is 3 or 6 each
  // How long a clue stands before the next one turns over by itself; typing takes longer than picking.
  const CLUE_SECONDS = { type: 15, pick: 10 };
  const STORE = 'yawyb.v1.';
  const NAMES = ['Player 1', 'Player 2'];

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

  // ---------- the questions ----------
  // Byway's three general banks and its football bank. The page notes where each general bank
  // ends (YAWYB_MARKS), so a question knows which part of the bank it came from: decoys from
  // the same part are the plausible ones.

  const marks = Array.isArray(window.YAWYB_MARKS) ? window.YAWYB_MARKS : [];
  function compile(raw, section) {
    const p = E.compile(raw);
    p.section = section;
    return p;
  }
  const unique = (list) => list.filter((p, i) => p.answers.length >= 4 && list.findIndex((o) => o.id === p.id) === i);
  const GENERAL = unique((typeof BYWAY_PROMPTS === 'undefined' ? [] : BYWAY_PROMPTS).map((raw, i) => compile(raw, marks.filter((m) => i >= m).length)));
  const FOOTBALL = unique((Array.isArray(window.BYWAY_FOOTBALL) ? window.BYWAY_FOOTBALL : []).map((raw) => compile(raw, 'football')))
    .filter((p) => !GENERAL.some((o) => o.id === p.id));
  const BANK = GENERAL.concat(FOOTBALL);

  // Questions don't come round again until the whole of their bank has been played.
  function draw(bank, key, n) {
    let seen = new Set(store.get(key, []));
    let pool = bank.filter((p) => !seen.has(p.id));
    if (pool.length < n) { seen = new Set(); pool = bank.slice(); }
    const picked = R.shuffle(pool).slice(0, n);
    for (const p of picked) seen.add(p.id);
    store.set(key, [...seen]);
    return picked;
  }

  // Fresh questions from Byway's question writer (worker/byway-ai.js), when it is set up and
  // answers in time. They are asked for ahead of the game and never waited for: a game that
  // starts before they arrive is played from the bank alone.
  const AI_URL = String(window.BYWAY_AI_URL || '').replace(/\/+$/, '');
  let fresh = [];
  let writing = false;

  async function writeQuestions() {
    const r = await fetch(AI_URL + '/trip', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ n: ROUNDS, avoid: store.get('aiSeen', []) }), signal: AbortSignal.timeout(45000),
    });
    if (!r.ok) throw new Error('relay ' + r.status);
    const out = await r.json();
    const list = [];
    for (const x of Array.isArray(out.questions) ? out.questions : []) {
      try {
        const p = compile({ q: x.q, a: x.tiers.map((t) => t.join(',')).join(';'), names: x.people }, 'fresh');
        if (p.answers.length >= 12 && !BANK.concat(list).some((o) => o.id === p.id)) list.push(p);
      } catch { /* a malformed question is simply left out */ }
    }
    return list;
  }

  function prepare() {
    if (!AI_URL || writing || fresh.length) return;
    writing = true;
    writeQuestions().then((list) => { fresh = list; }, () => { /* the bank is enough */ }).then(() => { writing = false; });
  }

  // The questions for a game of n rounds. Up to half are fresh ones when they are ready. Football
  // is one subject among many, so it gets about one round in six, however big its bank is.
  function questions(n) {
    const written = fresh.splice(0, Math.floor(n / 2));
    fresh = [];
    if (written.length) store.set('aiSeen', written.map((p) => p.q).concat(store.get('aiSeen', [])).slice(0, 40));
    const left = n - written.length;
    const football = FOOTBALL.length ? Math.min(Math.round(n / 6), left, FOOTBALL.length) : 0;
    const general = Math.min(left - football, GENERAL.length);
    const picked = draw(GENERAL, 'seen', general).concat(draw(FOOTBALL, 'seenFootball', left - general), written);
    return { list: R.shuffle(picked), extra: written };
  }

  // ---------- state ----------

  const stage = $('#stage');
  let auto = store.get('auto', true);                       // clues turn over by themselves
  let players = store.get('players', 1) === 2 ? 2 : 1;
  let each = store.get('each', 3) === 6 ? 6 : 3;            // rounds each in a two-player game
  let mode = store.get('mode', 'type') === 'pick' ? 'pick' : 'type';   // type the category, or pick from eight
  const secs = () => CLUE_SECONDS[mode];
  let game = null;       // { players, rounds: [{ p, clues, options, turn, shown, out, done, points, how }], i, scores }
  let ticker = 0;
  let onKey = null;      // the round on screen listens for 1–8 and N through this

  const blankStats = () => ({ plays: 0, best: 0 });
  function getStats() {
    const s = store.get('stats', {});
    return { ...blankStats(), ...(s && typeof s === 'object' ? s : {}) };
  }

  function show(cls, ...kids) {
    clearInterval(ticker);
    onKey = null;
    stage.className = 'stage ' + cls;
    stage.replaceChildren(...kids.flat().filter(Boolean));
    window.scrollTo({ top: 0 });
  }

  // ---------- shared pieces ----------

  function scale() {
    return el('ol', { class: 'scale', 'aria-label': 'Points for a correct pick, by clues shown' },
      R.POINTS.map((pts, i) => el('li', null, el('b', { text: String(pts) }), el('span', { text: i ? String(i + 1) : '1 clue' }))));
  }

  function strip() {
    const road = el('div', { class: 'road', 'aria-hidden': 'true' });
    game.rounds.forEach((r, i) => {
      road.append(el('span', { class: 'dot' + (r.done ? (r.points ? ' won' : ' lost') : i === game.i ? ' now' : '') + (game.players === 2 ? ' p' + r.turn : '') }));
    });
    const scores = game.players === 2
      ? el('div', { class: 'duel' }, NAMES.map((name, n) => el('div', { class: 'who p' + n + (!game.over && game.rounds[game.i] && game.rounds[game.i].turn === n ? ' up' : '') },
        el('span', { text: name }), el('b', { text: String(game.scores[n]) }))))
      : el('div', { class: 'score' }, String(game.scores[0]), el('small', { text: 'pts' }));
    return el('div', { class: 'strip' }, road, scores);
  }

  function seg(label, choices, current, onPick) {
    const buttons = choices.map(([value, text]) => el('button', {
      type: 'button', 'aria-pressed': String(value === current), text,
      onclick: () => { buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(choices[i][0] === value))); onPick(value); },
    }));
    return el('div', { class: 'seg', role: 'group', 'aria-label': label }, buttons);
  }

  // ---------- views ----------

  function home() {
    game = null;
    prepare();
    const s = getStats();
    const eachRow = el('div', { class: 'setting', hidden: players !== 2 },
      el('span', { text: 'Rounds' }),
      seg('Rounds each', [[3, '3 each'], [6, '6 each']], each, (v) => { each = v; store.set('each', v); paintMeta(); }));
    const meta = el('p', { class: 'meta' });
    function paintMeta() {
      meta.textContent = (players === 2 ? `${each * 2} rounds, taking turns on this device` : `${ROUNDS} rounds`) +
        ` · up to ${R.MAX_CLUES} clues a round, a new one every ${secs()}s` + (mode === 'type' && AI_URL ? ' · guesses checked by AI' : '') + (s.plays ? ` · best ${s.best}` : '');
    }
    paintMeta();
    show('home',
      el('div', { class: 'eyebrow', text: 'Byway in reverse' }),
      el('h2', { text: 'Here are the answers. What was the question?' }),
      el('p', { class: 'lede', text: 'Each round hides a category. Its answers turn over one at a time, the most obscure first and the giveaway last. Type what you think the category is (or pick it from eight). The fewer clues you needed, the more you score.' }),
      scale(),
      el('div', { class: 'settings' },
        el('div', { class: 'setting' },
          el('span', { text: 'Players' }),
          seg('Players', [[1, '1 player'], [2, '2 players']], players, (v) => { players = v; store.set('players', v); eachRow.hidden = v !== 2; paintMeta(); })),
        el('div', { class: 'setting' },
          el('span', { text: 'Answer' }),
          seg('How to answer', [['type', 'Type it'], ['pick', 'Pick from 8']], mode, (v) => { mode = v; store.set('mode', v); paintPace(); paintMeta(); })),
        eachRow),
      el('div', { class: 'cta' },
        el('button', { type: 'button', class: 'primary', id: 'startBtn', text: 'Start', onclick: start })),
      meta,
    );
    $('#startBtn').focus({ preventScroll: true });
  }

  function start() {
    const total = players === 2 ? each * 2 : ROUNDS;
    const { list, extra } = questions(total);
    if (list.length < total) { toast('The question bank could not be loaded.'); return; }
    // Decoys come from the whole bank (and any fresh questions), but never from this game's own rounds.
    const pool = BANK.concat(extra);
    game = {
      players, i: 0, scores: [0, 0], over: false,
      rounds: list.map((p, i) => ({ ...R.deal(p, pool, list), mode, turn: players === 2 ? i % 2 : 0, shown: 0, out: new Set(), tried: new Set(), judging: false, said: '', done: false, points: 0, how: '' })),
    };
    prepare();   // the next game's fresh questions are written while this one is played
    if (game.players === 2) handover(); else round();
  }

  // Two players share one device, so each round waits for the right player to be holding it.
  function handover() {
    const r = game.rounds[game.i];
    show('handover',
      strip(),
      el('div', { class: 'eyebrow', text: `Round ${game.i + 1} of ${game.rounds.length}` }),
      el('h2', { text: `${NAMES[r.turn]}, you're up.` }),
      el('p', { class: 'lede', text: 'The first clue turns over as soon as you start.' }),
      el('div', { class: 'cta' }, el('button', { type: 'button', class: 'primary', id: 'goBtn', text: 'Show the first clue', onclick: round })),
      el('div', { class: 'under' }, el('button', { type: 'button', class: 'linkish', text: 'Quit game', onclick: home })));
    $('#goBtn').focus({ preventScroll: true });
  }

  function round() {
    const r = game.rounds[game.i];
    const clues = el('ol', { class: 'clues', 'aria-live': 'polite', 'aria-label': 'Clues so far' });
    const worthNow = el('b');
    const count = el('span');
    const say = el('p', { class: 'say', role: 'status' });
    const fill = el('div', { class: 'fill' });
    const clock = el('div', { class: 'clock', 'aria-hidden': 'true' }, el('div', { class: 'track' }, fill));
    const nextBtn = el('button', { type: 'button', class: 'ghost big', id: 'clueBtn', onclick: () => { if (turn()) say.textContent = ''; } },
      'Next clue', el('kbd', { text: 'N' }));
    const typing = r.mode === 'type';
    const options = typing ? [] : r.options.map((p, n) => el('button', { type: 'button', class: 'opt', onclick: () => pick(n) },
      el('span', { class: 'key', 'aria-hidden': 'true', text: String(n + 1) }),
      el('span', { class: 'lab', text: R.category(p.q) })));
    const input = el('input', { type: 'text', class: 'guess-in', placeholder: 'Type the category, e.g. “flightless birds”', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '80', 'aria-label': 'Your guess at the category' });
    const guessBtn = el('button', { type: 'submit', class: 'primary', text: 'Guess' });
    const form = el('form', { class: 'guess', onsubmit: (e) => { e.preventDefault(); guess(); } }, input, guessBtn);
    let paused = 0;      // ms left on the clock while a guess is being judged
    let end = 0;

    function paint() {
      const last = r.shown >= r.clues.length;
      worthNow.textContent = String(R.worth(r.shown));
      count.textContent = `Clue ${r.shown} of ${r.clues.length}`;
      nextBtn.disabled = last || r.judging;
      clock.hidden = !auto || last;
    }

    // Turns over the next clue. Gives false when there are none left.
    function turn() {
      if (r.done || r.shown >= r.clues.length) return false;
      const c = r.clues[r.shown++];
      clues.append(el('li', { class: 't' + c.tier, title: TIERS[c.tier].name }, el('span', { text: c.name })));
      paint();
      wind();
      return true;
    }

    // The clock that turns clues over. It starts again with every clue and stops after the last.
    // `left` resumes a clock that was paused part-way.
    function wind(left) {
      clearInterval(ticker);
      if (!auto || r.shown >= r.clues.length) { fill.style.transform = 'scaleX(1)'; return; }
      const limit = secs() * 1000;
      end = performance.now() + (left || limit);
      fill.style.transform = `scaleX(${(left || limit) / limit})`;
      ticker = setInterval(() => {
        // The clue waits while the help is open or a guess is being judged.
        if (document.querySelector('dialog[open]')) { end += 100; return; }
        const left = end - performance.now();
        if (left <= 0) { turn(); return; }
        fill.style.transform = `scaleX(${left / limit})`;
      }, 100);
    }

    function pick(n) {
      const p = r.options[n];
      if (r.done || r.out.has(p.id)) return;
      if (p.id === r.p.id) { finish(R.worth(r.shown), 'solved'); return; }
      // A wrong pick is struck out and costs a clue: the next one turns over, so the round is worth less.
      r.out.add(p.id);
      options[n].disabled = true;
      options[n].classList.add('out');
      if (!turn()) { finish(0, 'wrong'); return; }
      say.replaceChildren(el('b', { text: R.category(p.q) }), ` is not it. That cost a clue: the round is now worth ${R.worth(r.shown)}.`);
      const open = options.find((b) => !b.disabled);
      if (open) open.focus({ preventScroll: true });
    }

    // A typed guess: an exact match is settled here, anything else goes to the AI judge with the
    // clock stopped. A wrong guess costs a clue like a wrong pick; a close one costs nothing.
    async function guess() {
      const text = input.value.trim();
      if (r.done || r.judging || !text) return;
      if (r.tried.has(text.toLowerCase())) { say.textContent = 'You already tried that.'; return; }
      r.tried.add(text.toLowerCase());
      let verdict = R.localGuess(r.p, text);
      if (verdict !== 'right' && AI_URL) {
        r.judging = true;
        paused = Math.max(0, end - performance.now());
        clearInterval(ticker);
        input.disabled = guessBtn.disabled = true;
        paint();
        say.replaceChildren('Checking “', el('b', { text }), '”…');
        try {
          const res = await fetch(AI_URL + '/guess', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(12000),
            body: JSON.stringify({ q: r.p.q, note: r.p.note, clues: r.clues.slice(0, r.shown).map((c) => c.name), guess: text }),
          });
          if (!res.ok) throw new Error('judge ' + res.status);
          const out = await res.json();
          if (['right', 'close', 'wrong'].includes(out.verdict)) verdict = out.verdict;
        } catch { /* the check on this device stands */ }
        r.judging = false;
        if (!game || game.rounds[game.i] !== r) return;   // the player left the round meanwhile
        input.disabled = guessBtn.disabled = false;
      }
      if (r.done) return;
      if (verdict === 'right') { r.said = text; finish(R.worth(r.shown), 'solved'); return; }
      input.value = '';
      input.focus({ preventScroll: true });
      if (verdict === 'close') {
        paint();
        wind(paused);
        say.replaceChildren(el('b', { text: '“' + text + '”' }), ' is close, but not quite: try a little broader or narrower. No clue lost.');
        return;
      }
      if (!turn()) { finish(0, 'wrong'); return; }
      say.replaceChildren(el('b', { text: '“' + text + '”' }), ` is not it. That cost a clue: the round is now worth ${R.worth(r.shown)}.`);
    }

    function finish(points, how) {
      clearInterval(ticker);
      r.done = true;
      r.points = points;
      r.how = how;
      game.scores[r.turn] += points;
      reveal();
    }

    show('round',
      strip(),
      el('div', { class: 'eyebrow', text: `Round ${game.i + 1} of ${game.rounds.length}` + (game.players === 2 ? ` · ${NAMES[r.turn]}` : '') }),
      el('h2', { text: 'What is the category?' }),
      el('div', { class: 'worth' }, el('div', null, 'Worth ', worthNow), count),
      clues,
      el('div', { class: 'pace' }, nextBtn, clock),
      typing ? form : null,
      say,
      typing ? null : el('div', { class: 'opts', role: 'group', 'aria-label': 'Categories to choose from' }, options),
      el('div', { class: 'under' },
        el('button', { type: 'button', class: 'linkish', text: 'Quit game', onclick: home }),
        el('button', { type: 'button', class: 'linkish', text: 'Give up this round', onclick: () => finish(0, 'gave up') })),
    );
    onKey = (key) => {
      if (r.judging) return false;
      if (key === 'n') { if (turn()) say.textContent = ''; return true; }
      const n = '12345678'.indexOf(key);
      if (n >= 0 && n < options.length) { pick(n); return true; }
      return false;
    };
    turn();
    (typing ? input : nextBtn).focus({ preventScroll: true });
    // Kept on the round so the header's clue switch can act on the round in play.
    r.repace = () => { paint(); if (!r.judging) wind(); };
  }

  function reveal() {
    const r = game.rounds[game.i];
    const last = game.i === game.rounds.length - 1;
    const solved = r.how === 'solved';
    const nextBtn = el('button', {
      type: 'button', class: 'primary', id: 'nextBtn', text: last ? 'See the result' : 'Next round',
      onclick: () => { if (last) result(); else { game.i++; if (game.players === 2) handover(); else round(); } },
    });
    show('reveal',
      strip(),
      el('div', { class: 'eyebrow', text: `Round ${game.i + 1} of ${game.rounds.length}` + (game.players === 2 ? ` · ${NAMES[r.turn]}` : '') }),
      el('div', { class: 'verdict ' + (solved ? 'good' : 'bad') },
        el('div', { class: 'big', text: solved ? '+' + r.points : '0' }),
        el('div', { class: 'what' },
          el('div', { class: 'how', text: solved ? (r.shown === 1 ? 'Got it from the first clue' : `Got it in ${r.shown} clues`) : r.how === 'gave up' ? 'Given up' : 'Out of clues' }),
          el('div', { class: 'cat', text: R.category(r.p.q) }),
          el('div', { class: 'why', text: (r.said && r.said.toLowerCase() !== R.category(r.p.q).toLowerCase() ? `You said “${r.said}”. ` : '') + `The question was “${r.p.q}”, and it has ${r.p.answers.length} answers on Byway's list.` }))),
      el('h3', { class: 'sub', text: 'The clues, rarest first' }),
      el('ol', { class: 'clues all' }, r.clues.map((c, i) => el('li', { class: 't' + c.tier + (i < r.shown ? '' : ' unseen'), title: TIERS[c.tier].name },
        el('span', { text: c.name }), el('small', { text: TIERS[c.tier].name })))),
      el('div', { class: 'next' }, nextBtn),
    );
    nextBtn.focus({ preventScroll: true });
  }

  function rank(score, outOf) {
    const share = score / outOf;
    if (share >= 0.85) return 'Mind reader';
    if (share >= 0.65) return 'Quick study';
    if (share >= 0.45) return 'Getting warm';
    if (share >= 0.2) return 'Slow burner';
    return 'Needed every clue';
  }

  function result() {
    const finished = game;
    finished.over = true;
    const s = getStats();
    const solo = finished.players === 1;
    const score = finished.scores[0];
    const outOf = finished.rounds.length * R.POINTS[0];
    // The best-score record is for the solo game; a two-player game still counts as a play.
    const isBest = solo && score > s.best;
    s.plays++;
    if (solo) s.best = Math.max(s.best, score);
    store.set('stats', s);

    const [a, b] = finished.scores;
    const head = solo
      ? [el('div', { class: 'total' }, el('b', { text: String(score) }), el('span', { text: `of a possible ${outOf}` })),
        el('div', { class: 'title' }, rank(score, outOf), isBest && s.plays > 1 ? el('span', { class: 'badge', text: 'New best' }) : null)]
      : [el('h2', { class: 'headline', text: a === b ? 'A draw.' : `${NAMES[a > b ? 0 : 1]} wins.` }),
        el('div', { class: 'versus' }, NAMES.map((name, n) => el('div', { class: 'side p' + n + ((n ? b > a : a > b) ? ' first' : '') },
          el('span', { text: name }), el('b', { text: String(finished.scores[n]) }))))];

    show('result',
      strip(),
      el('div', { class: 'eyebrow', text: 'Game over' }),
      head,
      el('ol', { class: 'legs' }, finished.rounds.map((r) => el('li', { class: (r.points ? 'won' : 'lost') + (solo ? '' : ' p' + r.turn) },
        el('span', { class: 'lq', text: (solo ? '' : NAMES[r.turn] + ' · ') + (r.how === 'solved' ? (r.shown === 1 ? '1 clue' : `${r.shown} clues`) : r.how === 'gave up' ? 'given up' : 'not found') }),
        el('span', { class: 'la', text: R.category(r.p.q) }),
        el('span', { class: 'lp', text: String(r.points) })))),
      el('div', { class: 'cta' },
        el('button', { type: 'button', class: 'primary', id: 'againBtn', text: 'Play again', onclick: start }),
        el('button', { type: 'button', class: 'ghost big', text: 'Copy result', onclick: () => share(finished, outOf) })),
      el('p', { class: 'meta', text: `Best solo score ${s.best} · ${s.plays} ${s.plays === 1 ? 'game' : 'games'} played` }),
    );
    game = null;
    $('#againBtn').focus({ preventScroll: true });
  }

  function share(g, outOf) {
    const marks = g.rounds.map((r) => (r.how === 'solved' ? String(r.shown) : '·')).join(' ');
    const text = (g.players === 2 ? `Yawyb · ${NAMES[0]} ${g.scores[0]} – ${g.scores[1]} ${NAMES[1]}` : `Yawyb · ${g.scores[0]}/${outOf}`) + `\nClues needed: ${marks}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Result copied'), () => toast(text));
    } else {
      toast(text);
    }
  }

  // ---------- header controls ----------

  function paintPace() {
    const b = $('#paceBtn');
    b.textContent = auto ? `Clues: every ${secs()}s` : 'Clues: on tap';
    b.setAttribute('aria-pressed', String(auto));
    b.title = auto ? 'Switch to turning clues over yourself' : `Switch to a new clue every ${secs()} seconds`;
  }

  $('#paceBtn').addEventListener('click', () => {
    auto = !auto;
    store.set('auto', auto);
    paintPace();
    const r = game && game.rounds[game.i];
    if (r && !r.done && r.shown && r.repace) r.repace();
  });

  $('#homeBtn').addEventListener('click', () => {
    if (game && !confirm('Leave this game?')) return;
    home();
  });
  $('#helpBtn').addEventListener('click', () => $('#helpDlg').showModal());

  document.addEventListener('keydown', (e) => {
    if (!onKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
    if (e.target.closest && e.target.closest('input, textarea')) return;   // typing a guess
    if (onKey(e.key.toLowerCase())) e.preventDefault();
  });

  document.querySelectorAll('dialog').forEach((dlg) => dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }));

  // ---------- boot ----------

  $('#helpScale').replaceWith(scale());
  paintPace();
  home();
  if (!store.get('seenHelp', false)) {
    store.set('seenHelp', true);
    $('#helpDlg').showModal();
  }
})();
