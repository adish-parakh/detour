// Farkle: the push-your-luck dice game. Roll six dice, set scoring dice aside, and either
// bank the turn's points or roll what is left. A roll with nothing that scores loses the lot.
(() => {
  'use strict';

  // ---------- rules and the computer (no DOM, so node can play it) ----------
  // The score of a set of dice when every one of them has to count; 0 if they don't all score.
  function score(dice) {
    const n = dice.length;
    if (!n) return 0;
    const c = [0, 0, 0, 0, 0, 0, 0];
    dice.forEach((d) => { c[d] += 1; });
    let plain = 0, ok = true;
    for (let f = 1; f <= 6; f++) {
      const k = c[f];
      if (!k) continue;
      const single = f === 1 ? 100 : f === 5 ? 50 : 0;
      if (k >= 3) {
        const kind = k === 3 ? (f === 1 ? 1000 : f * 100) : k === 4 ? 1000 : k === 5 ? 2000 : 3000;
        const tripleAndSingles = single ? (f === 1 ? 1000 : 500) + (k - 3) * single : 0;
        plain += Math.max(kind, tripleAndSingles);
      } else if (single) plain += k * single;
      else ok = false;
    }
    let special = 0;
    if (n === 6) {
      const counts = c.slice(1).filter(Boolean).sort();
      if (counts.length === 6) special = 1500; // straight
      else if (counts.length === 3 && counts.every((x) => x === 2)) special = 1500; // three pairs
      else if (counts.length === 2 && counts[0] === 2) special = 1500; // four of a kind and a pair
      else if (counts.length === 2 && counts[0] === 3) special = 2500; // two triplets
    }
    return Math.max(ok ? plain : 0, special);
  }

  // For each number of dice that can be set aside from a roll, the best-scoring way to do it.
  function options(roll) {
    const n = roll.length, best = [];
    for (let mask = 1; mask < (1 << n); mask++) {
      const idxs = [];
      for (let i = 0; i < n; i++) if (mask & (1 << i)) idxs.push(i);
      const s = score(idxs.map((i) => roll[i]));
      const k = idxs.length;
      if (s > 0 && (!best[k] || s > best[k].score)) best[k] = { k, score: s, idxs };
    }
    return best.filter(Boolean);
  }

  function newGame(cfg) {
    return {
      target: cfg.target || 10000, open: cfg.open || 0, total: [0, 0], turn: cfg.first ? 1 : 0,
      pts: 0, left: 6, roll: null, final: null, over: false, winner: null,
    };
  }
  // A player with nothing banked yet needs the opening score in one turn.
  const canBank = (g, pts) => pts > 0 && (g.total[g.turn] > 0 || pts >= g.open);

  function endTurn(g) {
    const p = g.turn;
    g.pts = 0; g.left = 6; g.roll = null;
    if (g.final != null) {
      g.over = true;
      g.winner = g.total[0] === g.total[1] ? null : g.total[0] > g.total[1] ? 0 : 1;
      return;
    }
    if (g.total[p] >= g.target) g.final = p; // the other player gets one last turn
    g.turn = 1 - p;
  }
  function roll(g, rng) {
    const dice = [];
    for (let i = 0; i < g.left; i++) dice.push(1 + Math.floor(rng() * 6));
    if (!options(dice).length) {
      const lost = g.pts;
      endTurn(g);
      return { dice, farkle: true, lost };
    }
    g.roll = dice;
    return { dice, farkle: false, lost: 0 };
  }
  function keep(g, idxs) {
    const s = score(idxs.map((i) => g.roll[i]));
    if (!s) throw new Error('those dice do not score');
    g.pts += s;
    g.left -= idxs.length;
    const hot = g.left === 0;
    if (hot) g.left = 6;
    g.roll = null;
    return { score: s, hot };
  }
  function bank(g) {
    if (!canBank(g, g.pts)) throw new Error('cannot bank');
    g.total[g.turn] += g.pts;
    endTurn(g);
  }

  // ----- the computer -----
  // R[n][p / 50]: the turn score to expect from rolling n dice with p points in hand, playing well after.
  const CAP = 8000;
  let R = null;
  function table() {
    if (R) return R;
    const fact = [1, 1, 2, 6, 24, 120, 720];
    const sets = [null, [], [], [], [], [], []]; // per dice count: every distinct roll with its chance
    for (let n = 1; n <= 6; n++) {
      const walk = (face, left, dice, ways) => {
        if (face === 6) {
          const all = dice.concat(new Array(left).fill(6));
          sets[n].push({ w: (fact[n] / (ways * fact[left])) / 6 ** n, opts: options(all) });
          return;
        }
        for (let k = 0; k <= left; k++) walk(face + 1, left - k, dice.concat(new Array(k).fill(face)), ways * fact[k]);
      };
      walk(1, n, [], 1);
    }
    R = [null];
    for (let n = 1; n <= 6; n++) R.push(new Float64Array(CAP / 50 + 1));
    const V = (q, n) => (q >= CAP ? q : Math.max(q, R[n][q / 50]));
    for (let p = CAP - 50; p >= 0; p -= 50) {
      // Hot dice lead from fewer dice back to six with more points, which this order has already filled in.
      for (let n = 1; n <= 6; n++) {
        let ev = 0;
        for (const m of sets[n]) {
          let best = 0;
          for (const o of m.opts) { const v = V(p + o.score, n - o.k || 6); if (v > best) best = v; }
          ev += m.w * best;
        }
        R[n][p / 50] = ev;
      }
    }
    return R;
  }
  const expect = (p, n) => (p >= CAP ? p : table()[n][p / 50]);
  const BANK_AT = { easy: [0, 50, 50, 300, 300, 400, 1000], normal: [0, 250, 250, 350, 700, 1500, 3000] };

  // What to set aside from this roll, and whether to bank afterwards.
  function cpuChoose(g, dice, level, rng) {
    const me = g.turn, opp = 1 - me, opts = options(dice);
    const chasing = g.final === opp; // last turn: only beating their total matters
    const wins = (pts) => (chasing ? g.total[me] + pts > g.total[opp] : g.total[me] + pts >= g.target);
    const most = opts.reduce((a, b) => (b.score > a.score || (b.score === a.score && b.k < a.k) ? b : a));
    let pick = most;
    if (level === 'hard') {
      let bestV = -1;
      for (const o of opts) {
        const p = g.pts + o.score, n = g.left - o.k || 6;
        let v = expect(p, n);
        if (canBank(g, p) && !chasing) v = Math.max(v, p);
        if (wins(p) && canBank(g, p)) v = 1e6 + p;
        if (v > bestV) { bestV = v; pick = o; }
      }
    } else if (level === 'easy' && rng() < 0.25) {
      pick = opts[Math.floor(rng() * opts.length)];
    }
    const p = g.pts + pick.score, n = g.left - pick.k || 6;
    let doBank;
    if (!canBank(g, p)) doBank = false;
    else if (wins(p)) doBank = true;
    else if (chasing) doBank = false;
    else if (level === 'hard') doBank = p >= expect(p, n);
    else doBank = p >= BANK_AT[level][n];
    return { idxs: pick.idxs, bank: doBank };
  }

  const Core = { score, options, newGame, canBank, roll, keep, bank, cpuChoose, expect };
  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Core;
    return;
  }

  // ---------- page ----------
  const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  const num = (n) => n.toLocaleString('en-US');

  Duo.init({
    id: 'farkle',
    title: 'Farkle',
    accent: '#b5452f',
    accentDark: '#f0866e',
    players: ['Rose', 'Blue'],
    firstMove: true,
    options: [
      { id: 'target', label: 'Play to', value: '10000', choices: [['3000', '3,000'], ['5000', '5,000'], ['10000', '10,000']] },
      { id: 'open', label: 'Opening score', value: '500', choices: [['0', 'None'], ['500', '500'], ['1000', '1,000']] },
      { id: 'level', label: 'Computer', value: 'normal', cpuOnly: true, choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    logic: Core,
    help:
      '<p>Roll six dice. After every roll, set aside at least one scoring die, then either <b>bank</b> the turn\'s points or <b>roll the rest</b> for more.</p>'
      + '<ul>'
      + '<li>A roll with nothing that scores is a <b>farkle</b>: the turn ends and its points are lost.</li>'
      + '<li>Set aside all six dice and you have <b>hot dice</b>: roll all six again and keep adding.</li>'
      + '<li>With an opening score set, your first banked turn has to be worth at least that much.</li>'
      + '<li>When someone reaches the target, the other player gets one last turn to beat them.</li>'
      + '</ul>'
      + '<p><b>Scoring</b> (dice only combine within one roll):</p>'
      + '<ul>'
      + '<li>Each 1: 100. Each 5: 50.</li>'
      + '<li>Three of a kind: 100 × the number (three 1s: 1,000).</li>'
      + '<li>Four of a kind: 1,000. Five: 2,000. Six: 3,000.</li>'
      + '<li>1-2-3-4-5-6, three pairs, or four of a kind with a pair: 1,500.</li>'
      + '<li>Two triplets: 2,500.</li>'
      + '</ul>'
      + '<p>Keys: <kbd>1</kbd> to <kbd>6</kbd> pick dice, <kbd>A</kbd> picks everything that scores, <kbd>R</kbd> rolls, <kbd>B</kbd> banks.</p>',
    start(ctx) {
      const el = ctx.el;
      const level = ctx.opt.level;
      const g = newGame({ target: Number(ctx.opt.target) || 10000, open: Number(ctx.opt.open) || 0, first: ctx.first });
      const mine = (e, seat) => !ctx.online || (e.isTrusted === false ? 1 : 0) === seat;
      const name = (i) => ctx.names[i];
      const you = (i) => name(i) === 'You';
      const verb = (i, s, pl) => (you(i) ? 'You ' + (pl || s) : name(i) + ' ' + s + 's');

      const info = el('div', 'fk-info');
      const infoGoal = el('span', '', 'First to ' + num(g.target));
      const infoTurn = el('strong');
      info.append(infoGoal, infoTurn);
      const tray = el('div', 'fk-tray');
      const aside = el('div', 'fk-aside');
      const actions = el('div', 'fk-actions');
      const btn = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
      const allBtn = btn('ghost', 'Pick all scoring');
      const rollBtn = btn('primary', 'Roll');
      const bankBtn = btn('primary fk-bank', 'Bank');
      actions.append(allBtn, rollBtn, bankBtn);
      ctx.stage.append(info, tray, aside, actions);

      // What is on the table: the dice just rolled, which are picked, and what is already set aside this turn.
      let dice = [], sel = new Set(), kept = [], rolling = false, seat = g.turn;
      let waiting = null; // { seat, phase: 'start' | 'pick', res }

      function die(v, cls) {
        const d = el('button', 'fk-die ' + (cls || ''));
        d.type = 'button';
        for (let i = 0; i < 9; i++) d.append(el('i', PIPS[v].includes(i) ? 'on' : ''));
        return d;
      }
      const selScore = () => score([...sel].map((i) => dice[i]));

      function paint() {
        const p = g.over ? null : seat;
        [0, 1].forEach((i) => ctx.setScore(i, num(g.total[i])));
        tray.textContent = '';
        tray.className = 'fk-tray' + (p != null ? ' p' + p : '') + (rolling ? ' rolling' : '');
        const picking = !!waiting && waiting.phase === 'pick';
        dice.forEach((v, i) => {
          const d = die(v, sel.has(i) ? 'sel' : '');
          d.disabled = !picking;
          d.setAttribute('aria-label', 'Die ' + (i + 1) + ' showing ' + v + (sel.has(i) ? ', picked' : ''));
          d.setAttribute('aria-pressed', sel.has(i) ? 'true' : 'false');
          d.addEventListener('click', (e) => { if (waiting && mine(e, waiting.seat)) toggle(i); });
          tray.append(d);
        });
        if (!dice.length) tray.append(el('span', 'fk-empty', kept.length ? 'Hot dice! All six again.' : 'Six dice ready.'));
        aside.textContent = '';
        if (kept.length) {
          aside.append(el('span', 'fk-lab', 'Set aside'));
          kept.forEach((k) => {
            const grp = el('span', 'fk-grp');
            k.dice.forEach((v) => { const d = die(v, 'small'); d.disabled = true; d.tabIndex = -1; grp.append(d); });
            grp.append(el('b', '', '+' + num(k.score)));
            aside.append(grp);
          });
        }
        const s = picking ? selScore() : 0;
        const pts = g.pts + s;
        infoTurn.textContent = 'This turn: ' + num(pts);
        const human = !!waiting;
        actions.hidden = !human;
        if (!human) return;
        allBtn.hidden = !picking;
        if (waiting.phase === 'start') {
          rollBtn.textContent = 'Roll 6 dice';
          rollBtn.disabled = false;
          bankBtn.hidden = true;
        } else {
          const left = g.left - sel.size || 6;
          rollBtn.textContent = s ? 'Keep and roll ' + left : 'Roll';
          rollBtn.disabled = !s;
          bankBtn.hidden = false;
          const ok = s > 0 && canBank(g, pts);
          bankBtn.disabled = !ok;
          bankBtn.textContent = s > 0 && !ok ? 'Bank (need ' + num(g.open) + ')' : 'Bank ' + num(pts);
          if (sel.size && !s) ctx.setStatus('Those dice don\'t all score. Every die you pick has to count.');
          else if (s) ctx.setStatus('+' + num(s) + ' picked. Roll again or bank.');
          else ctx.setStatus(verb(waiting.seat, 'pick') + ' scoring dice to set aside.');
        }
      }
      function toggle(i) {
        if (!waiting || waiting.phase !== 'pick' || i >= dice.length) return;
        if (sel.has(i)) sel.delete(i); else sel.add(i);
        paint();
      }
      function pickAll() {
        if (!waiting || waiting.phase !== 'pick') return;
        const opts = options(dice);
        sel = new Set(opts.reduce((a, b) => (b.score >= a.score ? b : a)).idxs);
        paint();
      }
      function act(kind) {
        if (!waiting) return;
        if (waiting.phase === 'start') { if (kind !== 'roll') return; } else if (!selScore() || (kind === 'bank' && !canBank(g, g.pts + selScore()))) return;
        const w = waiting;
        waiting = null;
        w.res({ idxs: [...sel].sort((a, b) => a - b), bank: kind === 'bank' });
      }
      allBtn.addEventListener('click', (e) => { if (waiting && mine(e, waiting.seat)) pickAll(); });
      rollBtn.addEventListener('click', (e) => { if (waiting && mine(e, waiting.seat)) act('roll'); });
      bankBtn.addEventListener('click', (e) => { if (waiting && mine(e, waiting.seat)) act('bank'); });
      ctx.on(window, 'keydown', (e) => {
        if (!waiting || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement) return;
        if (document.querySelector('dialog[open]') || !mine(e, waiting.seat)) return;
        if (/^(Digit|Numpad)[1-6]$/.test(e.code)) toggle(Number(e.code.slice(-1)) - 1);
        else if (e.code === 'KeyA') pickAll();
        else if (e.code === 'KeyR') act('roll');
        else if (e.code === 'KeyB') act('bank');
      });
      const ask = (seat, phase) => new Promise((res) => { waiting = { seat, phase, res }; paint(); });

      async function tumble(final) {
        rolling = true;
        for (let k = 0; k < 7 && ctx.alive; k++) {
          dice = final.map(() => 1 + Math.floor(Math.random() * 6));
          paint();
          await ctx.wait(70);
        }
        rolling = false;
        dice = final.slice();
        paint();
      }

      async function turn(p) {
        const cpu = ctx.isCpu(p);
        ctx.setTurn(p);
        seat = p;
        dice = []; sel = new Set(); kept = [];
        paint();
        if (cpu) {
          ctx.setStatus('The computer is rolling.');
          await ctx.wait(800);
        } else {
          ctx.setStatus(g.final != null
            ? `Last turn: ${verb(p, 'need')} more than ${num(g.total[1 - p] - g.total[p])} to win.`
            : `${verb(p, 'roll')} to start${g.open && !g.total[p] ? '. ' + num(g.open) + ' needed to get on the board' : ''}.`);
          await ask(p, 'start');
        }
        while (ctx.alive) {
          sel = new Set();
          const r = roll(g, Math.random);
          await tumble(r.dice);
          if (!ctx.alive) return;
          if (r.farkle) {
            tray.classList.add('bust');
            ctx.setStatus(`Farkle! ${verb(p, 'lose')} ${r.lost ? num(r.lost) + ' points' : 'the turn'}.`);
            infoTurn.textContent = 'This turn: 0';
            await ctx.wait(1700);
            return;
          }
          let choice;
          if (cpu) {
            ctx.setStatus('The computer is thinking.');
            await ctx.wait(750);
            choice = cpuChoose(g, r.dice, level, Math.random);
            sel = new Set(choice.idxs);
            paint();
            await ctx.wait(850);
          } else {
            choice = await ask(p, 'pick');
          }
          if (!ctx.alive) return;
          const k = keep(g, choice.idxs);
          kept.push({ dice: choice.idxs.map((i) => dice[i]), score: k.score });
          dice = k.hot ? [] : dice.filter((_, i) => !choice.idxs.includes(i));
          sel = new Set();
          if (choice.bank) {
            const got = g.pts;
            bank(g);
            paint();
            infoTurn.textContent = 'Banked: ' + num(got);
            ctx.setStatus(`${verb(p, 'bank')} ${num(got)}.`);
            await ctx.wait(cpu ? 1300 : 900);
            return;
          }
          if (k.hot) kept = [{ dice: [], score: g.pts }];
          paint();
          if (k.hot) { ctx.setStatus('Hot dice! All six go again.'); await ctx.wait(900); } else if (cpu) await ctx.wait(350);
        }
      }

      async function run() {
        paint();
        let said = false;
        while (!g.over && ctx.alive) {
          await turn(g.turn);
          if (!ctx.alive) return;
          if (g.final != null && !g.over && !said) {
            said = true;
            dice = []; kept = [];
            paint();
            ctx.setStatus(`${you(g.final) ? 'You reach' : name(g.final) + ' reaches'} ${num(g.target)}! ${verb(g.turn, 'get')} one last turn.`);
            await ctx.wait(1900);
          }
        }
        if (!ctx.alive) return;
        dice = []; kept = [];
        paint();
        tray.textContent = '';
        ctx.setStatus('Game over.');
        const w = g.winner;
        const scores = `${num(g.total[0])} to ${num(g.total[1])}`;
        ctx.end({ winner: w, text: w == null ? `A tie at ${num(g.total[0])}!` : `${verb(w, 'win')}, ${w === 0 ? scores : num(g.total[1]) + ' to ' + num(g.total[0])}.` });
      }

      run();
    },
  });
})();
