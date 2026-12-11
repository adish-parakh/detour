// Matchday: eleven-a-side football with a scrolling pitch, a cup and a league season.
// The simulation lives in matchday-sim.js and the clubs in matchday-teams.js; this file is the
// page: menus, competitions (kept in localStorage), drawing, input, commentary and sound.
(() => {
  'use strict';
  if (typeof Duo === 'undefined') return;

  const Sim = window.MatchdaySim, Teams = window.MatchdayTeams;
  const { PL, PW, CX, CY, GH, GD, BOX_D, BOX_H, SIX_D, SIX_H, SPOT, CIRCLE, PR, BR, STEP } = Sim;
  const CLUBS = Teams.CLUBS;
  const STORE = 'matchday.v1.';
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(STORE + k)); return v == null ? d : v; } catch { return d; } };
  const save = (k, v) => { try { if (v == null) localStorage.removeItem(STORE + k); else localStorage.setItem(STORE + k, JSON.stringify(v)); } catch { /* private mode */ } };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pad2 = (n) => (n < 10 ? '0' : '') + n;
  const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

  const LEVELS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['vhard', 'Very hard']];
  const HALVES = [['2', '2 min halves'], ['3', '3 min halves'], ['4', '4 min halves'], ['5', '5 min halves'], ['6', '6 min halves'], ['8', '8 min halves']];
  const MENTALITY = ['Defensive', 'Balanced', 'Attacking'];
  const PRESS = ['Low press', 'Medium press', 'High press'];
  const PERIOD = ['1st', '2nd', 'ET 1', 'ET 2', 'Pens'];
  const CUP_ROUNDS = ['Round of 16', 'Quarter-finals', 'Semi-finals', 'Final'];
  const HEADS = ['#2b2622', '#4a3526', '#6b4a2f', '#c9a36b', '#1d1a18', '#8a5a34'];

  // Keys. Player one: WASD + G F R T; player two: arrows + K L I O. Against the computer both sets steer you.
  const KEYMAP = [
    { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', KeyG: 'pass', KeyF: 'shoot', Space: 'shoot', KeyR: 'through', KeyT: 'lob', ShiftLeft: 'sprint', KeyV: 'sprint' },
    { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyK: 'pass', KeyL: 'shoot', Enter: 'shoot', KeyI: 'through', KeyO: 'lob', ShiftRight: 'sprint', KeyJ: 'sprint' },
  ];
  const ANYKEY = Object.assign({}, KEYMAP[0], KEYMAP[1]);

  // ---------- sound: everything is synthesised, nothing is loaded ----------
  function makeAudio(prefs) {
    let ac = null, master = null, crowd = null, noise = null;
    const BASE = 0.035;
    function ensure() {
      if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => { /* needs a tap */ }); return true; }
      if (prefs.mute) return false;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.7;
        master.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource();
        src.buffer = noise; src.loop = true;
        const bp = ac.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.45;
        crowd = ac.createGain();
        crowd.gain.value = 0;
        src.connect(bp); bp.connect(crowd); crowd.connect(master);
        src.start();
      } catch { ac = null; return false; }
      return true;
    }
    const ok = () => !prefs.mute && ac && ac.state === 'running';
    return {
      ensure,
      ambience(on) { if (ac && crowd) crowd.gain.setTargetAtTime(on && !prefs.mute ? BASE : 0, ac.currentTime, 0.4); },
      swell(peak, hold) {
        if (!ok()) return;
        const t = ac.currentTime;
        crowd.gain.cancelScheduledValues(t);
        crowd.gain.setTargetAtTime(peak, t, 0.09);
        crowd.gain.setTargetAtTime(BASE, t + hold, 0.9);
      },
      whistle(len, twice) {
        if (!ok()) return;
        const go = (at, dur) => {
          const g = ac.createGain();
          g.gain.setValueAtTime(0, at);
          g.gain.linearRampToValueAtTime(0.11, at + 0.015);
          g.gain.setValueAtTime(0.11, at + dur - 0.04);
          g.gain.linearRampToValueAtTime(0, at + dur);
          const lfo = ac.createOscillator(), lg = ac.createGain();
          lfo.frequency.value = 38; lg.gain.value = 60;
          lfo.connect(lg);
          for (const f of [2250, 2330]) {
            const o = ac.createOscillator();
            o.type = 'square'; o.frequency.value = f;
            lg.connect(o.frequency);
            o.connect(g);
            o.start(at); o.stop(at + dur);
          }
          lfo.start(at); lfo.stop(at + dur);
          const lp = ac.createBiquadFilter();
          lp.type = 'lowpass'; lp.frequency.value = 3800;
          g.connect(lp); lp.connect(master);
        };
        const t = ac.currentTime;
        go(t, len);
        if (twice) go(t + len + 0.12, len * 1.6);
      },
      kick(power) {
        if (!ok()) return;
        const t = ac.currentTime, v = clamp(power / 450, 0.25, 1);
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(50, t + 0.09);
        g.gain.setValueAtTime(0.35 * v, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + 0.12);
        const n = ac.createBufferSource(), ng = ac.createGain(), lp = ac.createBiquadFilter();
        n.buffer = noise;
        lp.type = 'lowpass'; lp.frequency.value = 1400;
        ng.gain.setValueAtTime(0.16 * v, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        n.connect(lp); lp.connect(ng); ng.connect(master);
        n.start(t, Math.random()); n.stop(t + 0.06);
      },
      ting() {
        if (!ok()) return;
        const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
        o.type = 'triangle'; o.frequency.value = 1750;
        g.gain.setValueAtTime(0.2, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + 0.32);
      },
      muted(m) { if (m && crowd && ac) crowd.gain.setTargetAtTime(0, ac.currentTime, 0.05); if (!m) ensure(); },
      stop() { if (ac) { try { ac.close(); } catch { /* already closed */ } ac = null; } },
    };
  }

  // ---------- competitions ----------
  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function newLeague(clubId, twice, level, half) {
    const seed = Math.floor(Math.random() * 1e9) + 1;
    const club = CLUBS[clubId];
    const arr = shuffle(CLUBS.filter((c) => c.division === club.division).map((c) => c.id), Teams.rng(seed));
    const n = arr.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) {
        const a = arr[i], b = arr[n - 1 - i];
        pairs.push((i === 0 ? r % 2 : i % 2) ? [b, a] : [a, b]);
      }
      rounds.push(pairs);
      arr.splice(1, 0, arr.pop());
    }
    if (twice) for (let r = 0; r < n - 1; r++) rounds.push(rounds[r].map(([a, b]) => [b, a]));
    return { club: clubId, division: club.division, rounds, results: [], level, half, seed };
  }

  function leagueTable(L) {
    const rows = {};
    L.rounds[0].forEach((pair) => pair.forEach((id) => { rows[id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; }));
    L.results.forEach((res, r) => res.forEach(([hg, ag], i) => {
      const [h, a] = L.rounds[r][i];
      const H = rows[h], A = rows[a];
      H.p++; A.p++; H.gf += hg; H.ga += ag; A.gf += ag; A.ga += hg;
      if (hg > ag) { H.w++; A.l++; H.pts += 3; } else if (hg < ag) { A.w++; H.l++; A.pts += 3; } else { H.d++; A.d++; H.pts++; A.pts++; }
    }));
    return Object.values(rows).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || CLUBS[x.id].name.localeCompare(CLUBS[y.id].name));
  }

  function newCup(clubId, level, half) {
    const seed = Math.floor(Math.random() * 1e9) + 1;
    const rand = Teams.rng(seed);
    const others = shuffle(CLUBS.filter((c) => c.id !== clubId).map((c) => c.id), rand).slice(0, 15);
    return { club: clubId, level, half, seed, rounds: [shuffle(others.concat(clubId), rand)], results: [], champion: null, out: false };
  }

  // A tie between two computer sides: a scoreline, and penalties if it is level.
  function simTie(rand, a, b) {
    const [sa, sb] = Teams.simScore(rand, CLUBS[a], CLUBS[b]);
    let pens = null, w = sa > sb ? a : b;
    if (sa === sb) {
      const x = 3 + Math.floor(rand() * 3);
      const aWins = rand() < 0.5 + (CLUBS[a].strength - CLUBS[b].strength) / 120;
      pens = aWins ? [x + 1, x] : [x, x + 1];
      w = aWins ? a : b;
    }
    return { a, b, sa, sb, pens, w };
  }

  // ---------- the page ----------
  Duo.init({
    id: 'matchday',
    title: 'Matchday',
    accent: '#23884a',
    accentDark: '#43c070',
    players: ['Home', 'Away'],
    soloName: 'You',
    keys: true,
    help: '<p>Eleven-a-side football on a full pitch. You steer the player with the ring; your team-mates and keeper look after themselves. Play a quick match, a knockout cup or a league season (cup and league are saved on this device).</p>'
      + '<ul><li><b>Player 1</b>: move <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>, pass <kbd>G</kbd>, shoot <kbd>F</kbd> or <kbd>Space</kbd>, through ball <kbd>R</kbd>, lob or cross <kbd>T</kbd>, sprint <kbd>Shift</kbd> or <kbd>V</kbd>.</li>'
      + '<li><b>Player 2</b>: move with the arrow keys, pass <kbd>K</kbd>, shoot <kbd>L</kbd> or <kbd>Enter</kbd>, through ball <kbd>I</kbd>, lob or cross <kbd>O</kbd>, sprint <kbd>J</kbd> or right <kbd>Shift</kbd>. Against the computer either set works.</li>'
      + '<li><b>Hold</b> shoot or lob to add power and let go to kick. Passes go to the best-placed team-mate in the direction you are pushing.</li>'
      + '<li><b>Without the ball</b> the same buttons defend: pass switches player, shoot is a standing tackle, lob is a slide tackle (risky: fouls and cards), and holding through ball calls a second team-mate to press.</li>'
      + '<li>Sprinting drains stamina. <kbd>Esc</kbd> or <b>Team</b> pauses for substitutions, formation and tactics.</li>'
      + '<li>All the usual laws apply: throw-ins, corners, goal kicks, free kicks, penalties, offside and cards. Any kick button takes a set piece; aim with the stick first.</li></ul>',
    start(ctx) {
      const prefs = load('prefs', {});
      const savePrefs = () => save('prefs', prefs);
      const audio = makeAudio(prefs);
      const el = ctx.el;
      const rootStyle = document.documentElement.style;
      const root = el('div', 'md');
      ctx.stage.append(root);
      let match = null;
      const twoHumans = !ctx.cpu;

      const keys = [new Set(), new Set()];
      const seatOf = (e) => {
        if (!twoHumans) return ANYKEY[e.code] ? 0 : -1;
        if (ctx.online) {
          // The host's own keyboard is player one whichever keys they use; everything replayed
          // from the guest is player two (online.js has already turned the guest's WASD into arrows).
          if (!ANYKEY[e.code]) return -1;
          if (e.isTrusted) return 0;
          return /^(Key[WASD]|Space)$/.test(e.code) ? 0 : 1;
        }
        return KEYMAP[0][e.code] ? 0 : KEYMAP[1][e.code] ? 1 : -1;
      };
      ctx.on(window, 'keydown', (e) => {
        if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
        if (document.querySelector('dialog[open]')) return;
        if (match && !match.done && (e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { match.togglePause(); e.preventDefault(); return; }
        const seat = seatOf(e);
        if (seat < 0 || !match || match.paused || match.done) return;
        keys[seat].add(ANYKEY[e.code]);
        audio.ensure();
        e.preventDefault(); // Enter and Space must not press whichever button has focus
      });
      ctx.on(window, 'keyup', (e) => {
        const a = ANYKEY[e.code];
        if (!a) return;
        const seat = seatOf(e);
        if (seat >= 0) keys[seat].delete(a); else { keys[0].delete(a); keys[1].delete(a); }
      });
      ctx.on(window, 'blur', () => { keys[0].clear(); keys[1].clear(); });
      ctx.onFrame((dt) => { if (match) match.frame(dt); });
      ctx.cleanup(() => { audio.stop(); rootStyle.removeProperty('--p0'); rootStyle.removeProperty('--p1'); });

      // ---------- small DOM helpers ----------
      const button = (cls, label, fn) => {
        const b = el('button', cls, label);
        b.type = 'button';
        if (fn) b.addEventListener('click', fn);
        return b;
      };
      const select = (label, choices, value, onChange, cls) => {
        const wrap = el('div', cls || 'md-field');
        const l = el('label', '', label);
        const s = el('select');
        choices.forEach((c) => {
          if (c.group) {
            const og = document.createElement('optgroup');
            og.label = c.group;
            c.items.forEach(([v, t]) => { const o = el('option', '', t); o.value = v; og.append(o); });
            s.append(og);
          } else { const o = el('option', '', c[1]); o.value = c[0]; s.append(o); }
        });
        s.value = String(value);
        s.setAttribute('aria-label', label);
        s.addEventListener('change', () => onChange(s.value));
        wrap.append(l, s);
        wrap.select = s;
        return wrap;
      };
      const clubChoices = () => Teams.DIVISIONS.map((name, d) => ({ group: name, items: CLUBS.filter((c) => c.division === d).map((c) => [String(c.id), c.name]) }));
      const clubLine = (club) => {
        const line = el('div', 'md-club');
        const kit = el('i', 'md-kit');
        kit.style.background = club.home.shirt;
        kit.style.borderColor = club.home.trim;
        const text = el('div');
        text.append(el('b', '', club.name), el('small', '', 'ATT ' + club.att + ' · MID ' + club.mid + ' · DEF ' + club.def + ' · ' + club.formation));
        line.append(kit, text);
        return line;
      };
      const clubPicker = (label, value, onChange) => {
        const wrap = select(label, clubChoices(), value, (v) => { show(CLUBS[Number(v)]); onChange(Number(v)); }, 'md-pick');
        const holder = el('div');
        const show = (club) => { holder.textContent = ''; holder.append(clubLine(club)); };
        show(CLUBS[value]);
        wrap.append(holder);
        return wrap;
      };
      const screen = (title, note) => {
        match = null;
        root.textContent = '';
        ctx.setStatus('');
        if (title) root.append(el('h2', '', title));
        if (note) root.append(el('p', 'md-note', note));
      };
      const side = (club, human, level) => {
        const tac = (human && prefs.tactics && prefs.tactics[club.id]) || {};
        return {
          name: club.name, code: club.code, squad: club.squad, human, level,
          formation: Sim.FORMATIONS[tac.formation] ? tac.formation : club.formation,
          mentality: tac.mentality == null ? club.mentality : tac.mentality,
          press: tac.press == null ? club.press : tac.press,
        };
      };

      // ---------- main menu ----------
      function showMenu() {
        screen();
        const menu = el('div', 'md-menu');
        const card = (title, text, extra, fn, off) => {
          const b = button('md-card', '', fn);
          b.append(el('strong', '', title), el('span', '', text));
          if (extra) b.append(el('em', '', extra));
          b.disabled = !!off;
          menu.append(b);
        };
        card('Quick match', twoHumans ? 'Each pick a club and play it out.' : 'Pick two clubs, a length and a difficulty.', '', showQuick);
        const cup = load('cup', null), lg = load('league', null);
        const solo = twoHumans ? 'Single-player: switch to "vs Computer".' : '';
        card(Teams.CUP, 'Sixteen clubs, four knockout rounds, extra time and penalties.',
          solo || (cup && !cup.champion ? 'Continue: ' + CLUBS[cup.club].short + ', ' + CUP_ROUNDS[cup.results.length] : ''), showCup, twoHumans);
        card(Teams.LEAGUE, 'A season in one of two divisions of twelve, with a table and fixtures.',
          solo || (lg && lg.results.length < lg.rounds.length ? 'Continue: ' + CLUBS[lg.club].short + ', round ' + (lg.results.length + 1) + ' of ' + lg.rounds.length : ''), showLeague, twoHumans);
        root.append(menu);
        const row = el('div', 'md-row');
        const snd = button('ghost', '', () => { prefs.mute = !prefs.mute; savePrefs(); audio.muted(prefs.mute); paint(); });
        const paint = () => { snd.textContent = prefs.mute ? 'Sound: off' : 'Sound: on'; };
        paint();
        row.append(snd);
        root.append(row);
      }

      function showQuick() {
        screen('Quick match');
        let a = prefs.home == null ? 0 : clamp(prefs.home | 0, 0, CLUBS.length - 1);
        let b = prefs.away == null ? 1 : clamp(prefs.away | 0, 0, CLUBS.length - 1);
        if (a === b) b = (a + 1) % CLUBS.length;
        const panel = el('div', 'md-panel');
        const grid = el('div', 'md-grid2');
        grid.append(
          clubPicker(twoHumans ? 'Player 1' : 'Your club', a, (v) => { a = v; }),
          clubPicker(twoHumans ? 'Player 2' : 'Opponent', b, (v) => { b = v; }),
        );
        const row = el('div', 'md-row');
        row.append(select('Length', HALVES, prefs.half || '3', (v) => { prefs.half = v; }));
        if (!twoHumans) row.append(select('Difficulty', LEVELS, prefs.level || 'normal', (v) => { prefs.level = v; }));
        row.append(select('If it ends level', [['', 'A draw is a draw'], ['et', 'Extra time, then penalties'], ['pens', 'Straight to penalties']], prefs.win || '', (v) => { prefs.win = v; }));
        const go = button('primary', 'Kick off', () => {
          if (a === b) { note.textContent = 'Pick two different clubs.'; return; }
          prefs.home = a; prefs.away = b;
          savePrefs();
          audio.ensure();
          runMatch({
            clubs: [CLUBS[a], CLUBS[b]], humans: [true, twoHumans], level: prefs.level || 'normal',
            halfLen: Number(prefs.half || 3) * 60, needWinner: prefs.win || null, title: 'Quick match',
            onDone(res) {
              const A = CLUBS[a].short, B = CLUBS[b].short;
              const sc = res.score[0] + '–' + res.score[1] + (res.pens ? ' (' + res.pens[0] + '–' + res.pens[1] + ' on penalties)' : '');
              ctx.end({ winner: res.winner, text: res.winner == null ? 'Full time: ' + A + ' ' + sc + ' ' + B + '.' : (res.winner ? B : A) + ' win ' + sc + '.' });
            },
          });
        });
        const note = el('p', 'md-note', '');
        const foot = el('div', 'md-row md-spread');
        foot.append(button('ghost', 'Back', showMenu), go);
        panel.append(grid, row, note, foot);
        root.append(panel);
      }

      // Shared "start a competition" form.
      function setupForm(title, text, extra, begin) {
        screen(title, text);
        let club = prefs.club == null ? 0 : clamp(prefs.club | 0, 0, CLUBS.length - 1);
        const panel = el('div', 'md-panel');
        const row = el('div', 'md-row');
        row.append(select('Length', HALVES, prefs.half || '3', (v) => { prefs.half = v; }), select('Difficulty', LEVELS, prefs.level || 'normal', (v) => { prefs.level = v; }));
        if (extra) row.append(extra);
        const foot = el('div', 'md-row md-spread');
        foot.append(button('ghost', 'Back', showMenu), button('primary', 'Start', () => {
          prefs.club = club;
          savePrefs();
          begin(club, prefs.level || 'normal', Number(prefs.half || 3));
        }));
        panel.append(clubPicker('Your club', club, (v) => { club = v; }), row, foot);
        root.append(panel);
      }

      const fixtureRow = (h, a, text, mine) => {
        const r = el('div', 'md-fixt' + (mine ? ' me' : ''));
        r.append(el('span', '', CLUBS[h].short), el('b', '', text), el('span', '', CLUBS[a].short));
        return r;
      };
      const finished = (key, comp, text, won) => {
        // A competition has run its course: hand the result to the shell, once.
        if (comp.reported) return;
        comp.reported = true;
        save(key, comp);
        if (!ctx.over) ctx.end({ winner: won ? 0 : 1, text });
      };

      // ---------- cup ----------
      function showCup() {
        const C = load('cup', null);
        if (!C) {
          setupForm(Teams.CUP, 'Sixteen clubs are drawn at random. Lose once and you are out; level ties go to extra time and penalties.', null, (club, level, half) => {
            save('cup', newCup(club, level, half));
            showCup();
          });
          return;
        }
        screen(Teams.CUP, CLUBS[C.club].name + ' · ' + LEVELS.find((l) => l[0] === C.level)[1] + ' · ' + C.half + ' min halves');
        const r = C.results.length;
        const panel = el('div', 'md-panel');
        const alive = !C.out && !C.champion;
        if (alive) {
          const entrants = C.rounds[r];
          const i = entrants.indexOf(C.club), opp = entrants[i ^ 1];
          panel.append(el('h3', '', CUP_ROUNDS[r]), clubLine(CLUBS[opp]));
          const foot = el('div', 'md-row md-spread');
          foot.append(button('ghost', 'Menu', showMenu), button('primary', 'Play ' + CLUBS[opp].short, () => {
            audio.ensure();
            runMatch({
              clubs: [CLUBS[C.club], CLUBS[opp]], humans: [true, false], level: C.level, halfLen: C.half * 60, needWinner: 'et',
              title: Teams.CUP + ' · ' + CUP_ROUNDS[r],
              onDone(res) { cupAdvance(C, opp, res); showCup(); },
            });
          }));
          panel.append(foot);
        } else {
          const won = C.champion === C.club;
          panel.append(el('h3', '', 'Winners'), clubLine(CLUBS[C.champion]),
            el('p', '', won ? 'You lifted the ' + Teams.CUP + '.' : 'You went out in the ' + CUP_ROUNDS[C.outRound].toLowerCase() + '.'));
          const foot = el('div', 'md-row md-spread');
          foot.append(button('ghost', 'Menu', showMenu), button('primary', 'New cup', () => { save('cup', null); showCup(); }));
          panel.append(foot);
          finished('cup', C, won ? CLUBS[C.club].name + ' win the ' + Teams.CUP + '!' : CLUBS[C.champion].name + ' win the ' + Teams.CUP + '.', won);
        }
        root.append(panel);
        const rounds = el('div', 'md-rounds');
        C.results.forEach((ties, k) => {
          const box = el('div', 'md-panel');
          box.append(el('h3', '', CUP_ROUNDS[k]));
          ties.forEach((t) => box.append(fixtureRow(t.a, t.b, t.sa + '–' + t.sb + (t.pens ? ' (' + t.pens[0] + '–' + t.pens[1] + 'p)' : ''), t.a === C.club || t.b === C.club)));
          rounds.prepend(box);
        });
        if (alive) {
          const box = el('div', 'md-panel');
          box.append(el('h3', '', CUP_ROUNDS[r] + ' draw'));
          for (let i = 0; i < C.rounds[r].length; i += 2) box.append(fixtureRow(C.rounds[r][i], C.rounds[r][i + 1], 'v', C.rounds[r][i] === C.club || C.rounds[r][i + 1] === C.club));
          rounds.prepend(box);
          const quit = button('ghost', 'Abandon this cup', () => { save('cup', null); showMenu(); });
          root.append(rounds, quit);
        } else root.append(rounds);
      }

      function cupPlayRound(C, mine) {
        const r = C.results.length, entrants = C.rounds[r];
        const rand = Teams.rng(C.seed + r * 977);
        const ties = [];
        for (let i = 0; i < entrants.length; i += 2) {
          const a = entrants[i], b = entrants[i + 1];
          ties.push(mine && (a === C.club || b === C.club) ? mine(a, b) : simTie(rand, a, b));
        }
        C.results.push(ties);
        if (ties.length === 1) C.champion = ties[0].w; else C.rounds.push(ties.map((t) => t.w));
      }

      function cupAdvance(C, opp, res) {
        const r = C.results.length;
        cupPlayRound(C, (a, b) => {
          // Stored in draw order; the match itself always had the player's club first.
          const flip = a !== C.club;
          const sa = res.score[flip ? 1 : 0], sb = res.score[flip ? 0 : 1];
          const pens = res.pens ? [res.pens[flip ? 1 : 0], res.pens[flip ? 0 : 1]] : null;
          return { a, b, sa, sb, pens, w: res.winner === 0 ? C.club : opp };
        });
        if (res.winner !== 0) {
          C.out = true; C.outRound = r;
          while (!C.champion) cupPlayRound(C, null);
        }
        save('cup', C);
      }

      // ---------- league ----------
      function showLeague() {
        const L = load('league', null);
        if (!L) {
          let twice = prefs.twice ? '1' : '';
          const extra = select('Season', [['', 'Short: play everyone once (11)'], ['1', 'Full: home and away (22)']], twice, (v) => { twice = v; prefs.twice = !!v; });
          setupForm(Teams.LEAGUE, 'Twelve clubs in each division. Three points for a win, one for a draw; the rest of each round is played out for you.', extra, (club, level, half) => {
            save('league', newLeague(club, !!twice, level, half));
            showLeague();
          });
          return;
        }
        const r = L.results.length, total = L.rounds.length, over = r >= total;
        screen(Teams.LEAGUE + ' · ' + Teams.DIVISIONS[L.division], CLUBS[L.club].name + ' · ' + LEVELS.find((l) => l[0] === L.level)[1] + ' · ' + L.half + ' min halves');
        const table = leagueTable(L);
        const panel = el('div', 'md-panel');
        if (!over) {
          const fx = L.rounds[r].find((p) => p.includes(L.club));
          const opp = fx[0] === L.club ? fx[1] : fx[0];
          panel.append(el('h3', '', 'Round ' + (r + 1) + ' of ' + total + ' · ' + (fx[0] === L.club ? 'home' : 'away')), clubLine(CLUBS[opp]));
          const foot = el('div', 'md-row md-spread');
          foot.append(button('ghost', 'Menu', showMenu), button('primary', 'Play ' + CLUBS[opp].short, () => {
            audio.ensure();
            runMatch({
              clubs: [CLUBS[L.club], CLUBS[opp]], humans: [true, false], level: L.level, halfLen: L.half * 60, needWinner: null,
              title: Teams.DIVISIONS[L.division] + ' · round ' + (r + 1),
              onDone(res) {
                const rand = Teams.rng(L.seed + r * 613);
                L.results.push(L.rounds[r].map(([h, a]) => {
                  if (h === L.club) return [res.score[0], res.score[1]];
                  if (a === L.club) return [res.score[1], res.score[0]];
                  return Teams.simScore(rand, CLUBS[h], CLUBS[a]);
                }));
                save('league', L);
                showLeague();
              },
            });
          }));
          panel.append(foot);
        } else {
          const pos = table.findIndex((t) => t.id === L.club) + 1;
          const won = pos === 1;
          const ord = pos + (pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th');
          panel.append(el('h3', '', 'Season over'), clubLine(CLUBS[table[0].id]), el('p', '', won ? 'Champions! You won the ' + Teams.DIVISIONS[L.division] + '.' : 'You finished ' + ord + '. ' + CLUBS[table[0].id].name + ' are champions.'));
          const foot = el('div', 'md-row md-spread');
          foot.append(button('ghost', 'Menu', showMenu), button('primary', 'New season', () => { save('league', null); showLeague(); }));
          panel.append(foot);
          finished('league', L, won ? CLUBS[L.club].name + ' are champions!' : CLUBS[L.club].name + ' finish ' + ord + '.', won);
        }
        root.append(panel);

        const tp = el('div', 'md-panel');
        const scroll = el('div', 'md-scroll');
        const tb = el('table', 'md-table');
        const head = el('tr');
        [['#', ''], ['Club', 'l'], ['P', ''], ['W', 'md-hide-s'], ['D', 'md-hide-s'], ['L', 'md-hide-s'], ['GF', 'md-hide-s'], ['GA', 'md-hide-s'], ['GD', ''], ['Pts', '']].forEach(([t, c]) => head.append(el('th', c, t)));
        tb.append(head);
        table.forEach((t, i) => {
          const tr = el('tr', t.id === L.club ? 'me' : '');
          const gd = t.gf - t.ga;
          [[i + 1, ''], [CLUBS[t.id].name, 'l'], [t.p, ''], [t.w, 'md-hide-s'], [t.d, 'md-hide-s'], [t.l, 'md-hide-s'], [t.gf, 'md-hide-s'], [t.ga, 'md-hide-s'], [(gd > 0 ? '+' : '') + gd, ''], [t.pts, '']]
            .forEach(([v, c]) => tr.append(el('td', c, String(v))));
          tb.append(tr);
        });
        scroll.append(tb);
        tp.append(el('h3', '', 'Table'), scroll);
        root.append(tp);

        const fx = el('div', 'md-rounds');
        if (r > 0) {
          const box = el('div', 'md-panel');
          box.append(el('h3', '', 'Round ' + r + ' results'));
          L.rounds[r - 1].forEach(([h, a], i) => box.append(fixtureRow(h, a, L.results[r - 1][i].join('–'), h === L.club || a === L.club)));
          fx.append(box);
        }
        if (!over) {
          const box = el('div', 'md-panel');
          box.append(el('h3', '', 'Round ' + (r + 1) + ' fixtures'));
          L.rounds[r].forEach(([h, a]) => box.append(fixtureRow(h, a, 'v', h === L.club || a === L.club)));
          fx.append(box);
          const mine = el('div', 'md-panel');
          mine.append(el('h3', '', 'Your fixtures'));
          L.rounds.forEach((round, k) => {
            const p = round.find((q) => q.includes(L.club));
            const i = round.indexOf(p);
            mine.append(fixtureRow(p[0], p[1], k < r ? L.results[k][i].join('–') : 'v', k === r));
          });
          fx.append(mine);
        }
        root.append(fx);
        if (!over) root.append(button('ghost', 'Abandon this season', () => { save('league', null); showMenu(); }));
      }

      // ---------- a match ----------
      function runMatch(cfg) {
        screen();
        const [A, B] = cfg.clubs;
        const kits = Teams.kits(A, B);
        const s = Sim.createState({
          seed: Math.floor(Math.random() * 0x7fffffff) + 1, halfLen: cfg.halfLen, needWinner: cfg.needWinner,
          teams: [side(A, cfg.humans[0], cfg.level), side(B, cfg.humans[1], cfg.level)],
        });
        rootStyle.setProperty('--p0', kits[0].shirt);
        rootStyle.setProperty('--p1', kits[1].shirt);
        ctx.setNames(A.short, B.short);
        ctx.setScore(0, 0);
        ctx.setScore(1, 0);
        ctx.setTurn(null);

        const box = el('div', 'md-match');
        const canvas = el('canvas', 'board-canvas md-canvas');
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'Football pitch: ' + A.name + ' against ' + B.name);
        const g = canvas.getContext('2d');
        box.append(canvas);
        const panel = el('div', 'md-panel');
        panel.hidden = true;
        root.append(box, panel);

        // Touch controls: a stick and five buttons per person.
        const touch = [null, null];
        if (ctx.coarse) {
          [0, 1].forEach((seat) => {
            if (!cfg.humans[seat]) return;
            if (twoHumans) box.append(el('p', 'md-seat', (seat ? B.short : A.short) + ' controls'));
            const bar = el('div', 'touchbar md-bar');
            const left = el('div', 'side'), pads = el('div', 'md-pads');
            bar.append(left, pads);
            box.append(bar);
            const mk = (label, sub, big) => {
              const p = ctx.pad(pads, label, () => audio.ensure());
              if (sub) p.el.append(el('small', '', sub));
              if (big) p.el.classList.add('big');
              return p;
            };
            const t = { stick: ctx.stick(left, 'Move ' + (seat ? B.short : A.short)) };
            t.sprint = mk('Sprint'); t.through = mk('Through', 'press'); t.lob = mk('Lob', 'slide');
            pads.append(el('span'));
            t.pass = mk('Pass', 'switch', true); t.shoot = mk('Shoot', 'tackle', true);
            touch[seat] = t;
          });
        }
        const tools = el('div', 'md-tools');
        const hint = el('span', 'md-keys');
        if (!ctx.coarse) hint.innerHTML = twoHumans
          ? '<kbd>WASD</kbd> + <kbd>G</kbd> <kbd>F</kbd> <kbd>R</kbd> <kbd>T</kbd> <kbd>Shift</kbd> · arrows + <kbd>K</kbd> <kbd>L</kbd> <kbd>I</kbd> <kbd>O</kbd> <kbd>J</kbd>'
          : '<kbd>WASD</kbd> move · <kbd>K</kbd> pass · <kbd>L</kbd> shoot · <kbd>I</kbd> through · <kbd>O</kbd> lob · <kbd>J</kbd> sprint';
        const teamBtn = button('ghost', 'Team', () => m.togglePause());
        const sndBtn = button('ghost', '', () => { prefs.mute = !prefs.mute; savePrefs(); audio.muted(prefs.mute); audio.ambience(!m.paused); paintSound(); });
        const paintSound = () => { sndBtn.textContent = prefs.mute ? 'Sound: off' : 'Sound: on'; };
        paintSound();
        const btns = el('div', 'md-row');
        btns.append(teamBtn, sndBtn);
        tools.append(hint, btns);
        box.append(tools);

        // ---------- input ----------
        const inp = [{}, {}];
        function seatInput(seat) {
          const k = keys[seat], t = touch[seat], o = inp[seat];
          o.x = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0) + (t ? t.stick.x : 0);
          o.y = (k.has('down') ? 1 : 0) - (k.has('up') ? 1 : 0) + (t ? t.stick.y : 0);
          for (const a of ['pass', 'shoot', 'through', 'lob', 'sprint']) o[a] = k.has(a) || !!(t && t[a].down);
          return o;
        }
        const inputs = [null, null];

        // ---------- view ----------
        const V = { w: 0, h: 0, dpr: 1, viewW: 600, viewH: 375, scale: 1 };
        const cam = { x: CX, y: CY };
        function resize() {
          const cw = canvas.clientWidth, ch = canvas.clientHeight;
          if (!cw || !ch) return false;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
          if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
          V.w = cw; V.h = ch; V.dpr = dpr;
          V.viewW = cw < 480 ? 390 : Math.min(640, 390 + (cw - 480));
          V.scale = cw / V.viewW;
          V.viewH = ch / V.scale;
          return true;
        }
        function moveCam(dt, snap) {
          const b = s.ball;
          let tx = b.x + clamp(b.vx * 0.3, -70, 70), ty = b.y + clamp(b.vy * 0.3, -50, 50);
          const hw = V.viewW / 2, hh = V.viewH / 2;
          const x0 = hw - 46, x1 = PL - hw + 46, y0 = hh - 34, y1 = PW - hh + 34;
          tx = x0 > x1 ? CX : clamp(tx, x0, x1);
          ty = y0 > y1 ? CY : clamp(ty, y0, y1);
          const k = snap ? 1 : Math.min(1, 4.5 * dt);
          cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
        }
        const sx = (x) => (x - cam.x) * V.scale + V.w / 2;
        const sy = (y) => (y - cam.y) * V.scale + V.h / 2;

        let time = 0, roll = 0, lastBx = s.ball.x, lastBy = s.ball.y, flash = 0;
        const phaseOf = new Float32Array(22);
        let banner = null;        // { text, sub, t }
        const say = { until: 0, rank: 0 };
        function speak(text, rank, hold) {
          if (time < say.until && rank < say.rank) return;
          say.until = time + (hold || 2.5); say.rank = rank;
          ctx.setStatus(text);
        }
        const flashBanner = (text, sub, t) => { banner = { text, sub: sub || '', t: t || 2.2, life: t || 2.2 }; };
        const clubOf = (t) => (t ? B : A);

        function clockText() {
          if (s.period > 4) return 'Penalties';
          const c = Sim.clockOf(s);
          if (c.min >= c.len) return (c.base + c.len) + ':00' + (s.addMin ? ' +' + s.addMin : '');
          const whole = Math.floor(c.min);
          return pad2(c.base + whole) + ':' + pad2(Math.floor((c.min - whole) * 60));
        }

        const when = (gap) => (s.period > 4 ? 'Penalties' : PERIOD[s.period - 1] + gap + clockText());

        // ---------- events: scoreboard, commentary, sound ----------
        function handleEvents() {
          for (const e of s.events) {
            const club = e.team == null ? null : clubOf(e.team);
            switch (e.type) {
              case 'kick': audio.kick(e.speed); if (e.kind === 'shot') audio.swell(0.09, 0.5); break;
              case 'post': audio.ting(); speak('Off the woodwork!', 2); break;
              case 'whistle': audio.whistle(e.kind === 'period' ? 0.35 : 0.16, e.kind === 'period'); break;
              case 'goal':
                ctx.setScore(e.team, s.score[e.team]);
                flash = 1;
                audio.swell(0.3, 2.6);
                speak('GOAL! ' + (e.og ? e.name + ' puts it into his own net' : e.name + ' scores for ' + club.short) + " (" + e.min + "')  " + A.short + ' ' + s.score[0] + '–' + s.score[1] + ' ' + B.short, 5, 5);
                break;
              case 'save': audio.swell(0.12, 0.6); speak(e.held ? e.name + ' gathers it.' : 'Saved by ' + e.name + '!', 2); break;
              case 'miss': audio.swell(0.1, 0.5); speak(e.name + ' shoots off target.', 1); break;
              case 'header': speak(e.name + ' gets his head to it.', 1); break;
              case 'foul': audio.whistle(0.22); speak(e.pen ? 'Penalty! ' + e.name + ' brings down ' + e.on + '.' : 'Foul by ' + e.name + ' on ' + e.on + '.', e.pen ? 4 : 2, 3); break;
              case 'yellow': flashBanner(e.second ? 'Second yellow' : 'Yellow card', e.name, 2.4); speak((e.second ? 'A second yellow for ' : 'Yellow card for ') + e.name + '.', 3, 3); break;
              case 'red': flashBanner('Red card', e.name, 2.8); audio.swell(0.16, 1.2); speak(e.name + ' is sent off! ' + club.short + ' are a player down.', 4, 4); break;
              case 'offside': audio.whistle(0.2); flashBanner('Offside', e.name); speak(e.name + ' is flagged offside.', 2); break;
              case 'restart':
                if (e.kind === 'corner') { flashBanner('Corner', club.short); speak('Corner to ' + club.short + '.', 1); }
                else if (e.kind === 'throwin') flashBanner('Throw-in', club.short, 1.4);
                else if (e.kind === 'goalkick') flashBanner('Goal kick', club.short, 1.4);
                else if (e.kind === 'freekick') flashBanner('Free kick', club.short, 1.8);
                else if (e.kind === 'penalty') flashBanner('Penalty', e.name, 2.4);
                else if (e.kind === 'kickoff' && !s.goals.length && s.t === 0 && s.period === 1) speak(cfg.title + ': ' + A.name + ' v ' + B.name + '. ' + club.short + ' kick off.', 3, 4);
                break;
              case 'added': speak((s.period <= 2 ? e.mins + (e.mins === 1 ? ' minute' : ' minutes') + ' of stoppage time.' : 'One minute added.'), 2, 3); break;
              case 'half': speak('Half-time: ' + A.short + ' ' + s.score[0] + '–' + s.score[1] + ' ' + B.short + '.', 4, 4); break;
              case 'extratime': speak('Level after ninety minutes. Extra time.', 4, 4); break;
              case 'penalties': speak('Still level. It goes to penalties.', 4, 4); break;
              case 'period': if (e.period === 2) speak('Second half. The sides have changed ends.', 3, 3); break;
              case 'pen': audio.swell(e.scored ? 0.25 : 0.14, 1.2); speak((e.name || club.short) + (e.scored ? ' scores.' : ' misses!') + '  Penalties ' + s.so.score[0] + '–' + s.so.score[1], 4, 3); break;
              case 'sub': speak('Substitution for ' + club.short + ': ' + e.name + ' on for ' + e.out + '.', 2, 3); break;
              case 'full': matchOver(false); break;
              default: break;
            }
          }
          s.events.length = 0;
        }

        // ---------- drawing ----------
        function drawPitch() {
          const hw = V.viewW / 2 + 4, hh = V.viewH / 2 + 4;
          g.fillStyle = '#1b5e37';
          g.fillRect(cam.x - hw, cam.y - hh, hw * 2, hh * 2);
          const bw = PL / 15;
          for (let i = 0; i < 15; i++) {
            g.fillStyle = i % 2 ? '#2f9450' : '#2a8848';
            g.fillRect(i * bw, 0, bw + 0.5, PW);
          }
          g.strokeStyle = 'rgba(255,255,255,.88)';
          g.fillStyle = 'rgba(255,255,255,.88)';
          g.lineWidth = 1.7;
          g.strokeRect(0, 0, PL, PW);
          g.beginPath(); g.moveTo(CX, 0); g.lineTo(CX, PW); g.stroke();
          g.beginPath(); g.arc(CX, CY, CIRCLE, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.arc(CX, CY, 2.6, 0, Math.PI * 2); g.fill();
          const corners = [[0, 0, 0], [PL, 0, Math.PI / 2], [PL, PW, Math.PI], [0, PW, Math.PI * 1.5]];
          for (const [x, y, a] of corners) { g.beginPath(); g.arc(x, y, 10, a, a + Math.PI / 2); g.stroke(); }
          for (let side = 0; side < 2; side++) {
            const gx = side ? PL : 0, sg = side ? -1 : 1;
            g.strokeRect(Math.min(gx, gx + sg * BOX_D), CY - BOX_H, BOX_D, BOX_H * 2);
            g.strokeRect(Math.min(gx, gx + sg * SIX_D), CY - SIX_H, SIX_D, SIX_H * 2);
            g.beginPath(); g.arc(gx + sg * SPOT, CY, 2.4, 0, Math.PI * 2); g.fill();
            const a = Math.acos((BOX_D - SPOT) / CIRCLE);
            g.beginPath();
            if (side) g.arc(gx + sg * SPOT, CY, CIRCLE, Math.PI - a, Math.PI + a); else g.arc(gx + sg * SPOT, CY, CIRCLE, -a, a);
            g.stroke();
            // Goal: net hatching behind the line, then the frame.
            const bx = gx - sg * GD, left = Math.min(gx, bx);
            g.save();
            g.beginPath(); g.rect(left, CY - GH, GD, GH * 2); g.clip();
            g.fillStyle = 'rgba(8,30,16,.45)';
            g.fillRect(left, CY - GH, GD, GH * 2);
            g.strokeStyle = 'rgba(255,255,255,.4)';
            g.lineWidth = 0.7;
            g.beginPath();
            for (let k = -GD; k < GH * 2 + GD; k += 6) {
              g.moveTo(left, CY - GH + k); g.lineTo(left + GD, CY - GH + k + GD);
              g.moveTo(left + GD, CY - GH + k); g.lineTo(left, CY - GH + k + GD);
            }
            g.stroke();
            g.restore();
            g.strokeStyle = '#fff';
            g.lineWidth = 2.2;
            g.beginPath(); g.moveTo(gx, CY - GH); g.lineTo(bx, CY - GH); g.lineTo(bx, CY + GH); g.lineTo(gx, CY + GH); g.stroke();
            g.fillStyle = '#fff';
            g.beginPath(); g.arc(gx, CY - GH, 2.4, 0, Math.PI * 2); g.arc(gx, CY + GH, 2.4, 0, Math.PI * 2); g.fill();
            g.strokeStyle = 'rgba(255,255,255,.88)';
            g.fillStyle = 'rgba(255,255,255,.88)';
            g.lineWidth = 1.7;
          }
        }

        const SEAT_COL = ['#ffffff', '#ffd24d'];
        const ctrlSeat = (p) => {
          const T = s.teams[p.team];
          if (!T.human || s.ctrl[p.team] !== p.idx) return -1;
          return twoHumans ? p.team : 0;
        };

        function drawPlayer(p, dt) {
          const kit = kits[p.team];
          const col = p.gk ? kit.keeper : kit.shirt, trim = p.gk ? '#1b2430' : kit.trim;
          const sp = Math.hypot(p.vx, p.vy);
          phaseOf[p.idx] += sp * dt * 0.22;
          g.fillStyle = 'rgba(0,0,0,.24)';
          g.beginPath(); g.ellipse(p.x + 1.5, p.y + 3.2, PR, PR * 0.7, 0, 0, Math.PI * 2); g.fill();
          const seat = ctrlSeat(p);
          if (seat >= 0) {
            g.strokeStyle = SEAT_COL[seat];
            g.lineWidth = 1.8;
            g.beginPath(); g.arc(p.x, p.y, PR + 4.5 + Math.sin(time * 6) * 0.6, 0, Math.PI * 2); g.stroke();
          }
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.a);
          if (p.state === 'slide' || p.state === 'down') {
            g.globalAlpha = p.state === 'down' ? 0.75 : 1;
            g.fillStyle = '#16181d';
            g.beginPath(); g.arc(PR * 1.5, -1.5, 1.9, 0, Math.PI * 2); g.arc(PR * 1.3, 2, 1.9, 0, Math.PI * 2); g.fill();
            g.fillStyle = col;
            g.beginPath(); g.ellipse(0, 0, PR * 1.25, PR * 0.62, 0, 0, Math.PI * 2); g.fill();
            g.strokeStyle = trim; g.lineWidth = 1.2; g.stroke();
            g.fillStyle = HEADS[p.idx % HEADS.length];
            g.beginPath(); g.arc(-PR * 0.9, 0, PR * 0.42, 0, Math.PI * 2); g.fill();
          } else {
            if (p.stun > 0) g.globalAlpha = 0.7;
            const sw = Math.sin(phaseOf[p.idx]) * Math.min(1, sp / 60) * 4.2;
            g.fillStyle = '#16181d';
            g.beginPath(); g.arc(p.kickT > 0 ? 6.5 : sw, -2.9, 1.9, 0, Math.PI * 2); g.fill();
            g.beginPath(); g.arc(-sw, 2.9, 1.9, 0, Math.PI * 2); g.fill();
            g.fillStyle = col;
            g.beginPath(); g.ellipse(0, 0, PR * 0.66, PR, 0, 0, Math.PI * 2); g.fill();
            g.strokeStyle = trim; g.lineWidth = 1.3; g.stroke();
            g.fillStyle = HEADS[p.idx % HEADS.length];
            g.beginPath(); g.arc(0.9, 0, PR * 0.43, 0, Math.PI * 2); g.fill();
          }
          g.restore();
        }

        function drawBall() {
          const b = s.ball;
          roll += Math.hypot(b.x - lastBx, b.y - lastBy) / BR;
          lastBx = b.x; lastBy = b.y;
          const lift = b.z * 0.55, r = BR * (1 + b.z / 110);
          g.fillStyle = 'rgba(0,0,0,' + clamp(0.3 - b.z / 400, 0.12, 0.3).toFixed(2) + ')';
          g.beginPath(); g.ellipse(b.x + 1 + b.z * 0.18, b.y + 2 + b.z * 0.06, r, r * 0.7, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#fff';
          g.beginPath(); g.arc(b.x, b.y - lift, r, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#1b2430'; g.lineWidth = 0.7; g.stroke();
          g.fillStyle = '#1b2430';
          g.beginPath(); g.arc(b.x + Math.cos(roll) * r * 0.45, b.y - lift + Math.sin(roll) * r * 0.45, r * 0.32, 0, Math.PI * 2); g.fill();
        }

        function pill(x, y, w, h) { g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); }

        function drawHud() {
          const small = V.w < 480;
          const fs = small ? 11 : 13, h = small ? 20 : 24, x0 = 7, y0 = 7;
          g.font = '800 ' + fs + 'px ' + FONT;
          g.textBaseline = 'middle';
          const score = s.score[0] + ' – ' + s.score[1];
          const wa = g.measureText(A.code).width, wb = g.measureText(B.code).width, ws = g.measureText(score).width;
          const w = 12 + 9 + 5 + wa + 9 + ws + 9 + wb + 5 + 9 + 12;
          g.fillStyle = 'rgba(10,22,14,.78)';
          pill(x0, y0, w, h);
          let x = x0 + 12;
          const cy = y0 + h / 2 + 0.5;
          const chip = (kit) => {
            g.fillStyle = kit.shirt; g.beginPath(); g.arc(x + 4.5, cy - 0.5, 4.5, 0, Math.PI * 2); g.fill();
            g.strokeStyle = kit.trim; g.lineWidth = 1.5; g.stroke();
            x += 9;
          };
          g.textAlign = 'left';
          chip(kits[0]); x += 5;
          g.fillStyle = '#fff'; g.fillText(A.code, x, cy); x += wa + 9;
          g.fillText(score, x, cy); x += ws + 9;
          g.fillText(B.code, x, cy); x += wb + 5;
          chip(kits[1]);
          // Clock.
          const ct = when('  ');
          const wc = g.measureText(ct).width + 22;
          const late = s.limit > 0;
          g.fillStyle = 'rgba(10,22,14,.78)';
          pill(V.w - 7 - wc, y0, wc, h);
          g.fillStyle = late ? '#ffd24d' : '#fff';
          g.textAlign = 'center';
          g.fillText(ct, V.w - 7 - wc / 2, cy);

          // Shootout tally.
          if (s.so) {
            const rowsY = y0 + h + 8;
            for (let t = 0; t < 2; t++) {
              const log = s.so.log[t], n = Math.max(5, log.length + (s.so.winner == null && s.so.turn === t ? 1 : 0));
              const wRow = 34 + n * 13;
              g.fillStyle = 'rgba(10,22,14,.78)';
              pill(V.w / 2 - wRow / 2, rowsY + t * 22, wRow, 18);
              g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '800 10px ' + FONT;
              g.fillText(clubOf(t).code, V.w / 2 - wRow / 2 + 8, rowsY + t * 22 + 9.5);
              for (let i = 0; i < n; i++) {
                const px = V.w / 2 - wRow / 2 + 38 + i * 13, py = rowsY + t * 22 + 9;
                g.beginPath(); g.arc(px, py, 4, 0, Math.PI * 2);
                if (i < log.length) { g.fillStyle = log[i] ? '#43c070' : '#e2564d'; g.fill(); } else { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.stroke(); }
              }
            }
          }

          // Radar.
          const mw = small ? 92 : 148, mh = mw * PW / PL, mx = V.w / 2 - mw / 2, my = V.h - mh - 7;
          g.fillStyle = 'rgba(10,22,14,.5)';
          g.beginPath(); g.roundRect(mx - 3, my - 3, mw + 6, mh + 6, 5); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1;
          g.strokeRect(mx, my, mw, mh);
          g.beginPath(); g.moveTo(mx + mw / 2, my); g.lineTo(mx + mw / 2, my + mh); g.stroke();
          const k = mw / PL;
          g.strokeStyle = 'rgba(255,255,255,.75)';
          g.strokeRect(mx + clamp(cam.x - V.viewW / 2, 0, PL) * k, my + clamp(cam.y - V.viewH / 2, 0, PW) * k,
            (clamp(cam.x + V.viewW / 2, 0, PL) - clamp(cam.x - V.viewW / 2, 0, PL)) * k, (clamp(cam.y + V.viewH / 2, 0, PW) - clamp(cam.y - V.viewH / 2, 0, PW)) * k);
          for (const p of s.act) {
            const seat = ctrlSeat(p);
            g.fillStyle = p.gk ? kits[p.team].keeper : kits[p.team].shirt;
            g.beginPath(); g.arc(mx + clamp(p.x, 0, PL) * k, my + clamp(p.y, 0, PW) * k, seat >= 0 ? 3 : 2.1, 0, Math.PI * 2); g.fill();
            if (seat >= 0) { g.strokeStyle = SEAT_COL[seat]; g.lineWidth = 1.2; g.stroke(); } else { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.6; g.stroke(); }
          }
          g.fillStyle = '#fff';
          g.beginPath(); g.arc(mx + clamp(s.ball.x, 0, PL) * k, my + clamp(s.ball.y, 0, PW) * k, 1.8, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#111'; g.lineWidth = 0.6; g.stroke();
        }

        // Name, stamina and shot power over the players people are steering; an arrow if one is off screen.
        function drawLabels() {
          for (let t = 0; t < 2; t++) {
            const T = s.teams[t];
            if (!T.human || s.ctrl[t] < 0) continue;
            const p = s.players[s.ctrl[t]];
            if (p.off) continue;
            const seat = twoHumans ? t : 0;
            let x = sx(p.x), y = sy(p.y);
            const offscreen = x < 8 || x > V.w - 8 || y < 8 || y > V.h - 8;
            if (offscreen) {
              const cx = clamp(x, 16, V.w - 16), cy2 = clamp(y, 16, V.h - 16), a = Math.atan2(y - cy2, x - cx);
              g.fillStyle = SEAT_COL[seat];
              g.beginPath();
              g.moveTo(cx + Math.cos(a) * 9, cy2 + Math.sin(a) * 9);
              g.lineTo(cx + Math.cos(a + 2.4) * 8, cy2 + Math.sin(a + 2.4) * 8);
              g.lineTo(cx + Math.cos(a - 2.4) * 8, cy2 + Math.sin(a - 2.4) * 8);
              g.closePath(); g.fill();
              g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1; g.stroke();
              continue;
            }
            const top = y - (PR + 7) * V.scale;
            g.font = '700 10px ' + FONT;
            g.textAlign = 'center'; g.textBaseline = 'alphabetic';
            g.lineWidth = 3; g.strokeStyle = 'rgba(10,22,14,.75)'; g.lineJoin = 'round';
            g.strokeText(p.name, x, top - 5);
            g.fillStyle = SEAT_COL[seat];
            g.fillText(p.name, x, top - 5);
            g.fillStyle = 'rgba(0,0,0,.55)';
            g.fillRect(x - 13, top - 3, 26, 3.5);
            g.fillStyle = p.energy > 0.5 ? '#5fd68a' : p.energy > 0.25 ? '#ffc94d' : '#ff6b5a';
            g.fillRect(x - 12.5, top - 2.5, 25 * p.energy, 2.5);
            if (T.charge) {
              const f = clamp((T.charge.t - 0.08) / 0.8, 0, 1);
              g.fillStyle = 'rgba(0,0,0,.6)';
              g.fillRect(x - 17, top - 24, 34, 6);
              g.fillStyle = f > 0.93 ? '#ff6b5a' : T.charge.k === 'lob' ? '#7fd0ff' : '#ffe14d';
              g.fillRect(x - 16, top - 23, 32 * f, 4);
            }
          }
          // The team-mate a pass is heading for.
          const b = s.ball;
          if (b.owner < 0 && b.passTo >= 0) {
            const m = s.players[b.passTo];
            if (s.teams[m.team].human && !m.off) {
              const x = sx(m.x), y = sy(m.y) - (PR + 6) * V.scale;
              g.fillStyle = SEAT_COL[twoHumans ? m.team : 0];
              g.beginPath(); g.moveTo(x, y); g.lineTo(x - 4.5, y - 7); g.lineTo(x + 4.5, y - 7); g.closePath(); g.fill();
            }
          }
        }

        function bigText(text, sub, colour, scale, sub2) {
          const size = clamp(V.w * 0.105, 30, 74);
          g.save();
          g.translate(V.w / 2, V.h * 0.42);
          g.scale(scale, scale);
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.font = '900 ' + size + 'px ' + FONT;
          g.lineWidth = size * 0.13; g.lineJoin = 'round';
          g.strokeStyle = 'rgba(10,22,14,.82)';
          g.strokeText(text, 0, 0);
          g.fillStyle = colour;
          g.fillText(text, 0, 0);
          g.font = '800 ' + Math.max(13, size * 0.3) + 'px ' + FONT;
          g.lineWidth = Math.max(4, size * 0.08);
          [sub, sub2].forEach((line, i) => {
            if (!line) return;
            const yy = size * 0.75 + i * size * 0.38;
            g.strokeText(line, 0, yy);
            g.fillStyle = '#fff';
            g.fillText(line, 0, yy);
          });
          g.restore();
        }

        function drawOverlays() {
          const scoreLine = A.short + ' ' + s.score[0] + ' – ' + s.score[1] + ' ' + B.short;
          if (s.phase === 'goal') {
            const gl = s.goals[s.goals.length - 1];
            const t = 3.4 - s.timer;
            const pop = t < 0.25 ? 0.6 + 1.8 * t : 1.05 + Math.sin(t * 9) * 0.03;
            const kit = kits[gl.team];
            const light = Teams.colourGap(kit.shirt, '#000000') > 200;
            bigText('GOAL!', gl.name + (gl.og ? ' (own goal)' : '') + "  " + gl.min + "'", light ? kit.shirt : '#fff', pop, scoreLine);
          } else if (s.phase === 'break') {
            bigText(s.toPens ? 'PENALTIES' : s.period === 1 ? 'HALF-TIME' : s.period === 2 ? 'EXTRA TIME' : 'CHANGE ENDS', scoreLine, '#fff', 0.8);
          } else if (s.phase === 'full') {
            bigText('FULL TIME', scoreLine, '#fff', 0.8, s.penScore ? s.penScore[0] + ' – ' + s.penScore[1] + ' on penalties' : '');
          } else if (banner && banner.t > 0) {
            const a = clamp(banner.t / 0.3, 0, 1) * clamp((banner.life - banner.t) / 0.15, 0, 1);
            g.globalAlpha = a;
            g.font = '800 ' + (V.w < 480 ? 13 : 16) + 'px ' + FONT;
            g.textAlign = 'center'; g.textBaseline = 'middle';
            const text = banner.text + (banner.sub ? '  ·  ' + banner.sub : '');
            const w = g.measureText(text).width + 28, y = V.w < 480 ? 46 : 54;
            g.fillStyle = 'rgba(10,22,14,.8)';
            pill(V.w / 2 - w / 2, y - 14, w, 28);
            g.fillStyle = /card/i.test(banner.text) ? (banner.text[0] === 'R' ? '#ff7a6e' : '#ffd24d') : '#fff';
            g.fillText(text, V.w / 2, y + 0.5);
            g.globalAlpha = 1;
          }
          // A prompt when a person has a set piece to take.
          const rs = s.rs;
          if (s.phase === 'restart' && rs && rs.ready && s.teams[rs.team].human && !(s.so && s.so.winner != null)) {
            const text = rs.type === 'penalty' ? 'Aim up or down, hold Shoot and let go' : rs.type === 'throwin' ? 'Aim, then Pass or Lob to throw' : 'Aim, then Pass, Lob or Shoot';
            g.font = '700 ' + (V.w < 480 ? 11 : 12.5) + 'px ' + FONT;
            g.textAlign = 'center'; g.textBaseline = 'middle';
            const w = g.measureText(text).width + 22, y = V.h - (V.w < 480 ? 92 : 148) * PW / PL - 30;
            g.fillStyle = 'rgba(10,22,14,.72)';
            pill(V.w / 2 - w / 2, y - 11, w, 22);
            g.fillStyle = '#fff';
            g.fillText(text, V.w / 2, y + 0.5);
          }
        }

        function draw(dt) {
          if (!resize()) return;
          g.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
          g.clearRect(0, 0, V.w, V.h);
          g.save();
          g.translate(V.w / 2, V.h / 2);
          g.scale(V.scale, V.scale);
          g.translate(-cam.x, -cam.y);
          drawPitch();
          const b = s.ball;
          // Aim line for a person standing over a set piece or winding up a kick.
          for (let t = 0; t < 2; t++) {
            const T = s.teams[t];
            if (!T.human || s.ctrl[t] < 0 || b.owner !== s.ctrl[t]) continue;
            const p = s.players[s.ctrl[t]];
            if (!(T.charge || (s.phase === 'restart' && s.rs && s.rs.ready && s.rs.type !== 'penalty'))) continue;
            const len = 34 + (T.charge ? clamp(T.charge.t / 0.9, 0, 1) * 40 : 14);
            g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.6;
            g.setLineDash([4, 4]);
            g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x + Math.cos(p.a) * len, b.y + Math.sin(p.a) * len); g.stroke();
            g.setLineDash([]);
          }
          const order = s.act.slice().sort((p, q) => p.y - q.y);
          const inNet = b.x < 0 || b.x > PL;
          if (inNet) drawBall();
          for (const p of order) drawPlayer(p, dt);
          if (!inNet) drawBall();
          g.restore();
          if (flash > 0) { g.fillStyle = 'rgba(255,255,255,' + (flash * 0.3).toFixed(3) + ')'; g.fillRect(0, 0, V.w, V.h); }
          drawLabels();
          drawHud();
          drawOverlays();
        }

        // ---------- pause: team sheet, tactics, stats ----------
        let manage = 0, picked = -1;
        const statsTable = () => {
          const tb = el('table', 'md-table md-stats');
          const st = s.stats, tot = st[0].poss + st[1].poss || 1;
          const rows = [
            ['Possession', Math.round(100 * st[0].poss / tot) + '%', (100 - Math.round(100 * st[0].poss / tot)) + '%'],
            ['Shots', st[0].shots, st[1].shots], ['On target', st[0].onTarget, st[1].onTarget],
            ['Passes', st[0].passes, st[1].passes],
            ['Pass accuracy', Math.round(100 * st[0].passesOk / (st[0].passes || 1)) + '%', Math.round(100 * st[1].passesOk / (st[1].passes || 1)) + '%'],
            ['Tackles won', st[0].tackles, st[1].tackles], ['Fouls', st[0].fouls, st[1].fouls], ['Corners', st[0].corners, st[1].corners],
            ['Offsides', st[0].offsides, st[1].offsides], ['Yellow cards', st[0].yellows, st[1].yellows], ['Red cards', st[0].reds, st[1].reds], ['Saves', st[0].saves, st[1].saves],
          ];
          const head = el('tr');
          head.append(el('th', '', A.code), el('th', 'c', ''), el('th', 'l', B.code));
          tb.append(head);
          rows.forEach(([name, a, b]) => {
            const tr = el('tr');
            tr.append(el('td', '', String(a)), el('td', 'c', name), el('td', 'l', String(b)));
            tb.append(tr);
          });
          return tb;
        };
        const scorers = () => {
          const box = el('div', 'md-scorers');
          [0, 1].forEach((t) => {
            const d = el('div');
            s.goals.filter((gl) => gl.team === t).forEach((gl) => d.append(el('div', '', gl.name + ' ' + gl.min + "'" + (gl.og ? ' (og)' : ''))));
            box.append(d);
          });
          return box;
        };

        function renderPanel() {
          panel.textContent = '';
          const head = el('div', 'md-row md-spread');
          head.append(el('h2', '', 'Paused · ' + when(' ')), button('primary', 'Resume', () => m.togglePause()));
          panel.append(head, el('p', 'md-score', A.short + ' ' + s.score[0] + ' – ' + s.score[1] + ' ' + B.short));
          if (cfg.humans[0] && cfg.humans[1]) {
            const seg = el('div', 'seg');
            [A, B].forEach((c, t) => {
              const b = button('', c.short, () => { manage = t; picked = -1; renderPanel(); });
              b.setAttribute('aria-pressed', String(manage === t));
              seg.append(b);
            });
            panel.append(seg);
          } else manage = cfg.humans[0] ? 0 : 1;
          const t = manage, T = s.teams[t], club = clubOf(t);
          const remember = () => {
            prefs.tactics = prefs.tactics || {};
            prefs.tactics[club.id] = { formation: T.formation, mentality: T.mentality, press: T.press };
            savePrefs();
          };
          const row = el('div', 'md-row');
          row.append(
            select('Formation', Object.keys(Sim.FORMATIONS).map((f) => [f, f]), T.formation, (v) => { Sim.setFormation(s, t, v); remember(); renderPanel(); }),
            select('Mentality', MENTALITY.map((n, i) => [String(i), n]), T.mentality, (v) => { Sim.setTactics(s, t, Number(v), null); remember(); }),
            select('Pressing', PRESS.map((n, i) => [String(i), n]), T.press, (v) => { Sim.setTactics(s, t, null, Number(v)); remember(); }),
          );
          panel.append(row);

          const line = (pos, name, ovr, energy, cards, pressed, fn, off) => {
            const b = button('md-player', '', fn);
            const en = el('span', 'en'), bar = el('i', energy == null ? '' : energy < 0.25 ? 'out' : energy < 0.5 ? 'low' : '');
            bar.style.width = (energy == null ? 100 : Math.round(energy * 100)) + '%';
            en.append(bar);
            en.title = 'Stamina';
            const cd = el('span', 'cd');
            cd.innerHTML = cards;
            b.append(el('span', 'pos', pos), el('span', 'nm', name), el('span', 'ov', String(ovr)), en, cd);
            b.setAttribute('aria-pressed', String(!!pressed));
            b.disabled = !!off;
            return b;
          };
          const xi = el('div', 'md-list');
          const rank = { GK: 0, DF: 1, MF: 2, FW: 3 };
          s.players.filter((p) => p.team === t).sort((p, q) => rank[p.role] - rank[q.role] || p.sv - q.sv).forEach((p) => {
            const cards = p.off ? '<span class="md-red">OFF</span>' : p.yellow ? '<span class="md-yel">YC</span>' : '';
            xi.append(line(p.role, p.sq.name, Teams.overall(p.sq, p.role), p.off ? 0 : p.energy, cards, picked === p.idx, () => {
              if (picked >= 0 && picked !== p.idx && Sim.swapSlots(s, picked, p.idx)) picked = -1;
              else picked = picked === p.idx ? -1 : p.idx;
              renderPanel();
            }, p.off));
          });
          const bench = el('div', 'md-list');
          T.bench.forEach((sq, i) => {
            const c = T.squad[sq];
            bench.append(line(c.pos, c.name, Teams.overall(c), null, '', false, () => {
              if (picked < 0) return;
              if (Sim.substitute(s, t, picked, i)) { picked = -1; handleEvents(); }
              renderPanel();
            }, T.subsLeft <= 0 || picked < 0));
          });
          panel.append(el('h3', '', 'On the pitch'), xi,
            el('h3', '', 'Substitutes · ' + T.subsLeft + ' left'), bench,
            el('p', 'md-note', 'Pick a player on the pitch, then a substitute to bring on, or a second player on the pitch to swap their positions.'),
            el('h3', '', 'Match stats'), scorers(), statsTable());
          const foot = el('div', 'md-row md-spread');
          foot.append(button('ghost', 'Abandon match', () => {
            if (foot.dataset.sure) { matchOver(true); return; }
            foot.dataset.sure = '1';
            foot.firstChild.textContent = cfg.title === 'Quick match' ? 'Really abandon?' : 'Really? It counts as a 3–0 defeat';
          }), button('primary', 'Resume', () => m.togglePause()));
          panel.append(foot);
        }

        function matchOver(abandoned) {
          if (m.done) return;
          m.done = true;
          audio.ambience(false);
          keys[0].clear(); keys[1].clear();
          const res = abandoned
            ? { score: [0, 3], winner: 1, pens: null, abandoned: true }
            : { score: s.score.slice(), winner: s.winner, pens: s.penScore, abandoned: false };
          const showResult = () => {
            if (!ctx.alive) return;
            m.paused = true;
            box.querySelectorAll('.touchbar, .md-tools, .md-seat').forEach((n) => { n.hidden = true; });
            box.hidden = abandoned;
            panel.hidden = false;
            panel.textContent = '';
            panel.append(el('h2', '', abandoned ? 'Match abandoned' : 'Full time · ' + cfg.title),
              el('p', 'md-score', A.short + ' ' + res.score[0] + ' – ' + res.score[1] + ' ' + B.short));
            if (res.pens) panel.append(el('p', 'md-note', (res.winner ? B.short : A.short) + ' win ' + Math.max(res.pens[0], res.pens[1]) + '–' + Math.min(res.pens[0], res.pens[1]) + ' on penalties.'));
            if (!abandoned) panel.append(scorers(), statsTable());
            if (cfg.title === 'Quick match') {
              if (abandoned) { showMenu(); return; }
              cfg.onDone(res);
            } else {
              const foot = el('div', 'md-row md-spread');
              foot.append(el('span'), button('primary', 'Continue', () => cfg.onDone(res)));
              panel.append(foot);
            }
          };
          if (abandoned) showResult(); else ctx.after(2600, showResult);
        }

        // ---------- the loop ----------
        let acc = 0;
        const m = match = {
          paused: false, done: false,
          togglePause() {
            if (m.done) return;
            m.paused = !m.paused;
            keys[0].clear(); keys[1].clear();
            picked = -1;
            box.hidden = m.paused;
            panel.hidden = !m.paused;
            audio.ambience(!m.paused);
            if (m.paused) renderPanel(); else acc = 0;
          },
          frame(dt) {
            if (m.paused) return;
            time += dt;
            if (flash > 0) flash = Math.max(0, flash - dt * 2);
            if (banner && banner.t > 0) banner.t -= dt;
            inputs[0] = cfg.humans[0] ? seatInput(0) : null;
            inputs[1] = cfg.humans[1] ? seatInput(1) : null;
            acc += dt;
            let n = 0;
            while (acc >= STEP && n < 4) { Sim.step(s, inputs, STEP); acc -= STEP; n++; }
            if (acc > STEP) acc = 0;
            handleEvents();
            moveCam(dt, false);
            draw(dt);
          },
        };
        audio.ambience(true);
        handleEvents();
        resize();
        moveCam(0, true);
        draw(0);
      }

      showMenu();
    },
  });
})();
