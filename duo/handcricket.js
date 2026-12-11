// Hand Cricket: the playground number game. Both players show 1 to 6 at the same moment;
// different numbers and the batter scores theirs, the same number and the batter is out.
(() => {
  'use strict';

  // ---------- rules and the computer (no DOM, so node can play it) ----------
  function newGame(cfg) {
    return {
      wickets: Math.max(1, cfg.wickets | 0), limit: Math.max(0, cfg.overs | 0) * 6, // limit 0 = no overs limit
      first: cfg.first ? 1 : 0, bat: cfg.first ? 1 : 0, innings: 0,
      runs: [0, 0], wkts: [0, 0], balls: [0, 0], log: [[], []], target: null, done: false, winner: null,
    };
  }

  // Both numbers are 1..6. Returns what happened and moves the game on.
  function play(g, batPick, bowlPick) {
    if (g.done) return null;
    const b = g.bat, out = batPick === bowlPick, runs = out ? 0 : batPick;
    g.balls[b] += 1;
    if (out) g.wkts[b] += 1; else g.runs[b] += runs;
    g.log[b].push(out ? 'W' : String(runs));
    const res = { out, runs, bat: b, batPick, bowlPick, inningsOver: false };
    const chased = g.target != null && g.runs[b] >= g.target;
    if (chased || g.wkts[b] >= g.wickets || (g.limit && g.balls[b] >= g.limit)) {
      res.inningsOver = true;
      if (g.innings === 0) {
        g.innings = 1;
        g.target = g.runs[b] + 1;
        g.bat = 1 - b;
      } else {
        g.done = true;
        const a = g.first, c = 1 - g.first;
        g.winner = g.runs[c] > g.runs[a] ? c : g.runs[a] > g.runs[c] ? a : null;
      }
    }
    return res;
  }

  // Odds and evens: the caller wins the toss when the sum's parity is what they called.
  const tossWinner = (caller, call, a, b) => (((a + b) % 2 === 1) === (call === 'odd') ? caller : 1 - caller);

  // Remembers what an opponent shows as batter and as bowler, in order, so habits and runs of numbers show up.
  function newReader() { return { bat: [], bowl: [] }; }
  function note(reader, role, pick) {
    const h = reader[role];
    h.push(pick);
    if (h.length > 240) h.shift();
  }
  const READ = { easy: 0.25, normal: 0.65, hard: 1 };
  // What followed the last `order` numbers the other times they came up.
  function after(h, order) {
    const c = [0, 0, 0, 0, 0, 0];
    let n = 0;
    if (h.length <= order) return { c, n };
    for (let i = order; i < h.length; i++) {
      let same = true;
      for (let k = 1; k <= order; k++) if (h[i - k] !== h[h.length - k]) { same = false; break; }
      if (same) { c[h[i] - 1] += 1; n += 1; }
    }
    return { c, n };
  }
  // The chance of each number coming next, as far as the pattern so far can tell.
  function predict(reader, role, level) {
    const h = reader[role], n = h.length;
    const trust = (READ[level] || READ.normal) * (n / (n + 4));
    const f = after(h, 0), one = after(h, 1), two = after(h, 2);
    const w2 = two.n >= 2 ? Math.min(0.75, two.n / 4) : 0, w1 = one.n >= 2 ? Math.min(0.55, one.n / 6) : 0;
    const p = [];
    for (let k = 0; k < 6; k++) {
      let x = f.n ? f.c[k] / f.n : 1 / 6;
      if (w1) x = (1 - w1) * x + w1 * (one.c[k] / one.n);
      if (w2) x = (1 - w2) * x + w2 * (two.c[k] / two.n);
      p.push((1 - trust) / 6 + trust * x);
    }
    return p;
  }
  function sample(weights, rng) {
    let total = 0;
    for (const w of weights) total += w;
    let r = rng() * total;
    for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r < 0) return i + 1; }
    return weights.length;
  }
  // Bowling: show what the batter is most likely to show.
  function cpuBowl(reader, level, rng) {
    const p = predict(reader, 'bat', level);
    return sample(p.map((x) => x ** (level === 'hard' ? 3 : level === 'easy' ? 1 : 2)), rng);
  }
  // Batting: big numbers, but not the one the bowler is likely to show. need = runs still wanted in a chase.
  function cpuBat(reader, level, rng, need) {
    const p = predict(reader, 'bowl', level);
    const w = p.map((x, k) => {
      const n = k + 1, value = need != null && need > 0 ? Math.min(n, need) : n;
      return (0.6 + value) * (1 - x) ** (level === 'easy' ? 2 : 5);
    });
    return sample(w, rng);
  }

  const Core = { newGame, play, tossWinner, newReader, note, predict, cpuBowl, cpuBat };
  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Core;
    return;
  }

  // ---------- page ----------
  const W = 560, H = 250, TAU = Math.PI * 2;
  const KEYS = [
    { KeyQ: 1, KeyW: 2, KeyE: 3, KeyA: 4, KeyS: 5, KeyD: 6 },
    { KeyU: 1, KeyI: 2, KeyO: 3, KeyJ: 4, KeyK: 5, KeyL: 6 },
  ];
  const KEY_NAMES = [['Q', 'W', 'E', 'A', 'S', 'D'], ['U', 'I', 'O', 'J', 'K', 'L']];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  // One reader for the whole visit, so the computer keeps learning across games.
  const reader = newReader();

  Duo.init({
    id: 'handcricket',
    title: 'Hand Cricket',
    accent: '#7a4fc9',
    accentDark: '#b08cff',
    players: ['Rose', 'Blue'],
    options: [
      { id: 'wickets', label: 'Wickets', value: '3', choices: [['1', '1'], ['3', '3'], ['5', '5']] },
      { id: 'overs', label: 'Overs', value: '0', choices: [['0', 'No limit'], ['1', '1'], ['2', '2'], ['5', '5']] },
      { id: 'level', label: 'Computer', value: 'normal', cpuOnly: true, choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'picks', label: '2-player picks', value: 'pass', choices: [['pass', 'Pass the device'], ['both', 'Both at once']] },
    ],
    logic: Core,
    help:
      '<p>Each ball, the batter and the bowler both show a number from 1 to 6 at the same moment.</p>'
      + '<ul>'
      + '<li>Different numbers: the batter adds their own number to the score.</li>'
      + '<li>The same number: the batter is out.</li>'
      + '<li>The toss is odds and evens: one of you calls, you both show a number, and the sum decides. The winner bats or bowls first.</li>'
      + '<li>When the wickets (or the overs) run out, you swap and the second batter chases the target.</li>'
      + '<li><b>Two players, pass the device:</b> one picks in secret, then the other; the numbers are shown together. Online, each of you picks on your own screen.</li>'
      + '<li><b>Two players, both at once:</b> each has a number pad; cover your side with a hand, like on the playground. Keys: <kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> are 1 to 6 for the first player, <kbd>U</kbd> <kbd>I</kbd> <kbd>O</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> for the second.</li>'
      + '<li>The computer watches which numbers you like and what you follow them with, so mix it up.</li>'
      + '</ul>',
    start(ctx) {
      const css = getComputedStyle(document.documentElement);
      const v = (name, fb) => css.getPropertyValue(name).trim() || fb;
      const col = [v('--p0', '#d1478b'), v('--p1', '#3566e0')];
      const ink = v('--ink', '#18202b'), card = v('--card', '#fffdf8'), line = v('--line', '#dbd5c5'), muted = v('--muted', '#646d7a');
      const level = ctx.opt.level;
      // Online there are two screens, so picks are always taken one seat at a time.
      const together = !ctx.cpu && !ctx.online && ctx.opt.picks === 'both';
      const g = newGame({ wickets: Number(ctx.opt.wickets) || 3, overs: Number(ctx.opt.overs) || 0, first: 0 });
      const mine = (e, seat) => !ctx.online || (e.isTrusted === false ? 1 : 0) === seat;
      const name = (i) => ctx.names[i];
      const verb = (i, s, pl) => (name(i) === 'You' ? 'You ' + (pl || s) : name(i) + ' ' + s + 's');

      const { canvas, g: c2 } = ctx.canvas(W, H);
      canvas.classList.add('hc-canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Hands');
      const log = ctx.el('div', 'hc-log');
      const pads = ctx.el('div', 'hc-pads');
      const extra = ctx.el('div', 'hc-row');
      ctx.stage.append(log, pads, extra);

      let textScale = 1, now = 0;
      const measure = () => { textScale = clamp(W / (canvas.clientWidth || W), 1, 1.7); };
      ctx.on(window, 'resize', measure);
      const font = (px, weight) => `${weight || 700} ${Math.round(px * textScale)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const sc = { show: [0, 0], shake: 0, big: '', bigC: ink, sub: '', role: ['', ''] };
      let waiting = null; // { seats: [bool, bool], got: [n, n], res }

      // ---------- number pads ----------
      const pad = [0, 1].map((i) => {
        const box = ctx.el('div', 'hc-pad p' + i);
        const title = ctx.el('h3');
        const nums = ctx.el('div', 'hc-nums');
        const btns = [1, 2, 3, 4, 5, 6].map((n) => {
          const b = ctx.el('button', 'hc-num', String(n));
          b.type = 'button';
          if (together && !ctx.coarse) b.append(ctx.el('small', '', KEY_NAMES[i][n - 1]));
          b.addEventListener('click', (e) => { if (mine(e, i)) choose(i, n); });
          nums.append(b);
          return b;
        });
        box.append(title, nums);
        pads.append(box);
        return { box, title, btns };
      });
      pads.classList.toggle('two', together);

      function choose(i, n) {
        if (!waiting || !waiting.seats[i] || waiting.got[i]) return;
        waiting.got[i] = n;
        pad[i].box.classList.add('set');
        pad[i].btns.forEach((b) => { b.disabled = true; });
        if (together) pad[i].title.textContent = name(i) + ' · locked in';
        if ([0, 1].every((k) => !waiting.seats[k] || waiting.got[k])) { const w = waiting; waiting = null; w.res(w.got.slice()); }
      }
      // Opens the pads of the given seats and resolves with their numbers.
      function ask(seats, labels) {
        return new Promise((res) => {
          [0, 1].forEach((i) => {
            pad[i].box.hidden = !seats[i];
            pad[i].box.classList.remove('set');
            pad[i].btns.forEach((b) => { b.disabled = false; });
            pad[i].title.textContent = name(i) + (labels && labels[i] ? ' · ' + labels[i] : '');
          });
          waiting = { seats, got: [0, 0], res };
        });
      }
      const closePads = () => { pad.forEach((p) => { p.box.hidden = true; }); };

      ctx.on(window, 'keydown', (e) => {
        if (!waiting || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement) return;
        if (document.querySelector('dialog[open]')) return;
        const digit = /^(Digit|Numpad)[1-6]$/.test(e.code) ? Number(e.code.slice(-1)) : 0;
        if (together) {
          [0, 1].forEach((i) => { if (KEYS[i][e.code]) choose(i, KEYS[i][e.code]); });
          return;
        }
        const seat = waiting.seats[0] ? 0 : 1;
        if (!mine(e, seat)) return;
        const n = digit || KEYS[0][e.code] || KEYS[1][e.code];
        if (n) choose(seat, n);
      });

      // Two numbers, one from each player, without either seeing the other's first.
      let passFirst = 0;
      async function picks(labels, cpuPick) {
        let got;
        if (ctx.cpu) {
          const mineN = cpuPick(); // decided before the player chooses
          got = await ask([true, false], labels);
          got[1] = mineN;
        } else if (together) {
          got = await ask([true, true], labels);
        } else {
          const a = passFirst, b = 1 - a;
          passFirst = b; // whoever ends up holding the device goes first next time
          got = [0, 0];
          closePads();
          await ctx.handoff(a, ctx.online ? name(a) + ' is picking a number.' : 'Pick your number in secret. No peeking, ' + name(b) + '.');
          if (!ctx.alive) return null;
          got[a] = (await ask(a === 0 ? [true, false] : [false, true], labels))[a];
          closePads();
          await ctx.handoff(b, ctx.online ? name(b) + ' is picking a number.' : name(a) + ' has picked. Now choose yours.');
          if (!ctx.alive) return null;
          got[b] = (await ask(b === 0 ? [true, false] : [false, true], labels))[b];
          ctx.share();
        }
        closePads();
        return ctx.alive ? got : null;
      }

      function choice(seat, text, options) {
        return new Promise((res) => {
          extra.textContent = '';
          ctx.setStatus(text);
          options.forEach(([value, label]) => {
            const b = ctx.el('button', 'primary', label);
            b.type = 'button';
            b.addEventListener('click', (e) => { if (!mine(e, seat)) return; extra.textContent = ''; res(value); });
            extra.append(b);
          });
        });
      }

      async function reveal(a, b, big, bigC, sub) {
        sc.show = [0, 0];
        sc.big = ''; sc.sub = '';
        sc.shake = now;
        await ctx.wait(650);
        sc.shake = 0;
        sc.show = [a, b];
        sc.big = big; sc.bigC = bigC; sc.sub = sub || '';
        await ctx.wait(ctx.cpu ? 1100 : 1500);
      }

      function paint() {
        [0, 1].forEach((i) => ctx.setScore(i, g.balls[i] || g.bat === i || g.innings ? g.runs[i] + '/' + g.wkts[i] : null));
        log.textContent = '';
        const b = g.done ? 1 - g.first : g.bat;
        log.append(ctx.el('span', 'ck-lab', name(b) + ' batting:'));
        g.log[b].slice(-18).forEach((s) => log.append(ctx.el('i', 'ck-b' + (s === 'W' ? ' out' : s === '6' ? ' six' : s === '4' ? ' four' : ''), s)));
        const o = Math.floor(g.balls[b] / 6) + '.' + (g.balls[b] % 6);
        log.append(ctx.el('span', '', g.limit ? `${o}/${g.limit / 6} ov` : `${g.balls[b]} balls`));
      }

      async function run() {
        closePads();
        // Toss: odds and evens.
        const caller = ctx.cpu ? 0 : Math.random() < 0.5 ? 0 : 1;
        sc.role = ['', ''];
        ctx.setTurn(caller);
        const call = await choice(caller, `Toss: ${verb(caller, 'call')}. Odd or even?`, [['odd', 'Odd'], ['even', 'Even']]);
        if (!ctx.alive) return;
        ctx.setTurn(null);
        ctx.setStatus(`${verb(caller, 'call')} ${call}. Both show a number.`);
        const t = await picks(['toss', 'toss'], () => 1 + Math.floor(Math.random() * 6));
        if (!t) return;
        const tw = tossWinner(caller, call, t[0], t[1]);
        await reveal(t[0], t[1], (t[0] + t[1]) + ' is ' + ((t[0] + t[1]) % 2 ? 'odd' : 'even'), col[tw], verb(tw, 'win') + ' the toss');
        if (!ctx.alive) return;
        let batFirst;
        if (ctx.isCpu(tw)) {
          batFirst = Math.random() < 0.6 ? tw : 1 - tw;
          ctx.setStatus(`The computer wins the toss and ${batFirst === tw ? 'bats' : 'bowls'} first.`);
          await ctx.wait(1300);
        } else {
          ctx.setTurn(tw);
          batFirst = (await choice(tw, `${verb(tw, 'win')} the toss. Bat or bowl first?`, [['bat', 'Bat'], ['bowl', 'Bowl']])) === 'bat' ? tw : 1 - tw;
        }
        if (!ctx.alive) return;
        g.first = g.bat = batFirst;
        sc.show = [0, 0]; sc.big = ''; sc.sub = '';

        while (!g.done && ctx.alive) {
          const bat = g.bat, bowl = 1 - bat;
          sc.role = bat === 0 ? ['BAT', 'BOWL'] : ['BOWL', 'BAT'];
          ctx.setTurn(bat);
          paint();
          const need = g.target != null ? g.target - g.runs[bat] : null;
          ctx.setStatus(need != null
            ? `${verb(bat, 'need')} ${need} more${g.limit ? ' from ' + (g.limit - g.balls[bat]) + ' balls' : ''}, ${g.wickets - g.wkts[bat]} wicket${g.wickets - g.wkts[bat] === 1 ? '' : 's'} left.`
            : `${verb(bat, 'bat')}: ${g.runs[bat]}/${g.wkts[bat]}. Pick 1 to 6.`);
          const got = await picks(bat === 0 ? ['batting', 'bowling'] : ['bowling', 'batting'],
            () => (ctx.isCpu(bat) ? cpuBat(reader, level, Math.random, need) : cpuBowl(reader, level, Math.random)));
          if (!got) return;
          if (ctx.cpu) note(reader, bat === 0 ? 'bat' : 'bowl', got[0]);
          const res = play(g, got[bat], got[bowl]);
          paint();
          await reveal(got[0], got[1], res.out ? 'OUT!' : '+' + res.runs, res.out ? col[bowl] : col[bat],
            res.out ? `both showed ${got[0]}` : `${name(bat)} ${got[bat]}, ${name(bowl)} ${got[bowl]}`);
          if (!ctx.alive) return;
          if (res.inningsOver && !g.done) {
            sc.show = [0, 0];
            sc.big = 'Target ' + g.target; sc.bigC = col[g.bat]; sc.sub = `${name(bat)} made ${g.runs[bat]}`;
            ctx.setTurn(g.bat);
            await choice(g.bat, `${name(bat)} finished on ${g.runs[bat]}/${g.wkts[bat]}. ${verb(g.bat, 'need')} ${g.target} to win.`, [['go', 'Start the chase']]);
            sc.big = ''; sc.sub = '';
          }
        }
        if (!ctx.alive) return;
        paint();
        const a = g.first, b = 1 - g.first;
        const scores = `${name(a)} ${g.runs[a]}/${g.wkts[a]}, ${name(b)} ${g.runs[b]}/${g.wkts[b]}`;
        ctx.setStatus('Game over.');
        let text;
        if (g.winner == null) text = `A tie! ${scores}.`;
        else if (g.winner === b) text = `${verb(b, 'win')} with ${g.wickets - g.wkts[b]} wicket${g.wickets - g.wkts[b] === 1 ? '' : 's'} in hand (${scores}).`;
        else text = `${verb(a, 'win')} by ${g.runs[a] - g.runs[b]} run${g.runs[a] - g.runs[b] === 1 ? '' : 's'} (${scores}).`;
        ctx.end({ winner: g.winner, text });
      }

      // ---------- drawing ----------
      // A hand seen from the back: n fingers up, 6 is a thumb, 0 a closed fist.
      function hand(cx, cy, n, colour, side, wobble) {
        c2.save();
        c2.translate(cx, cy + wobble);
        c2.lineCap = 'round';
        c2.strokeStyle = colour;
        c2.fillStyle = colour;
        const up = [n >= 1 && n <= 5, n >= 2 && n <= 5, n >= 3 && n <= 5, n >= 4 && n <= 5];
        c2.lineWidth = 15;
        [-24, -8, 8, 24].forEach((x, k) => {
          const i = side > 0 ? k : 3 - k; // index finger nearest the thumb
          c2.beginPath();
          c2.moveTo(x, -22);
          c2.lineTo(x * 1.08, up[i] ? -70 - (i === 1 ? 8 : i === 3 ? -10 : 0) : -34);
          c2.stroke();
        });
        const thumb = n === 5 || n === 6;
        c2.beginPath();
        c2.moveTo(-side * 30, 6);
        c2.lineTo(-side * (thumb ? 64 : 36), thumb ? (n === 6 ? -34 : -12) : -14);
        c2.stroke();
        c2.beginPath();
        c2.roundRect(-34, -30, 68, 70, 18);
        c2.fill();
        c2.fillStyle = 'rgba(255,255,255,.92)';
        c2.font = font(30, 900);
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.fillText(n ? String(n) : '?', 0, 8);
        c2.restore();
      }

      function draw() {
        c2.fillStyle = card;
        c2.beginPath();
        c2.roundRect(0, 0, W, H, 16);
        c2.fill();
        c2.strokeStyle = line;
        c2.lineWidth = 2;
        c2.stroke();
        const narrow = textScale > 1.3;
        [0, 1].forEach((i) => {
          const x = i === 0 ? 118 : W - 118;
          const wob = sc.shake ? Math.sin((now - sc.shake) * 22 + i) * 9 : 0;
          hand(x, 150, sc.show[i], col[i], i === 0 ? 1 : -1, wob);
          c2.textAlign = 'center';
          c2.textBaseline = 'middle';
          c2.fillStyle = ink;
          c2.font = font(15, 800);
          c2.fillText(name(i), x, 22 * Math.min(textScale, 1.3));
          if (sc.role[i]) {
            c2.fillStyle = muted;
            c2.font = font(11, 800);
            c2.fillText(sc.role[i], x, 22 * Math.min(textScale, 1.3) + 17 * textScale);
          }
        });
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        if (sc.big) {
          c2.fillStyle = sc.bigC;
          c2.font = font(sc.big.length > 6 ? (narrow ? 15 : 22) : 38, 900);
          c2.fillText(sc.big, W / 2, 118);
          if (sc.sub) {
            c2.fillStyle = muted;
            c2.font = font(narrow ? 10 : 13);
            c2.fillText(sc.sub, W / 2, 118 + 30 * textScale);
          }
        } else {
          c2.fillStyle = muted;
          c2.font = font(26, 900);
          c2.fillText(sc.shake ? '1 · 2 · 3' : 'vs', W / 2, 122);
        }
        if (g.target != null && !g.done) {
          c2.fillStyle = muted;
          c2.font = font(12);
          c2.fillText('Target ' + g.target, W / 2, H - 18);
        }
      }

      ctx.onFrame((dt) => { now += dt; draw(); });
      measure();
      run();
    },
  });
})();
