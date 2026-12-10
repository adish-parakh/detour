(() => {
  'use strict';

  // With this few lines left the hard computer solves the rest of the game exactly.
  const SOLVE_MAX = 18;

  // ---------- rules and computer player (no DOM in here, so node can test it) ----------

  const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

  // Take every box on offer, again and again, and say how many that was.
  function sweep(s, lines, count) {
    let got = 0;
    let found = true;
    while (found) {
      found = false;
      for (let b = 0; b < count.length; b++) {
        if (count[b] !== 3) continue;
        const l = s.boxLines[b].find((x) => lines[x] === -1);
        lines[l] = 2;
        for (const k of s.lineBoxes[l]) if (++count[k] === 4) got++;
        found = true;
      }
    }
    return got;
  }

  // How many boxes does drawing this line hand to the opponent?
  function handout(s, lines, count, line) {
    const ls = lines.slice();
    const cs = count.slice();
    ls[line] = 2;
    for (const k of s.lineBoxes[line]) cs[k]++;
    return sweep(s, ls, cs);
  }

  const isSafe = (s, count, line) => s.lineBoxes[line].every((b) => count[b] < 2);

  // The double-cross: with exactly two boxes of an opened chain left, drawing the far end
  // instead of taking them gives the opponent those two but makes them open the next chain.
  // Returns the declining line when that looks better, otherwise null.
  function doubleCross(s) {
    const three = [];
    for (let b = 0; b < s.count.length; b++) if (s.count[b] === 3) three.push(b);
    if (three.length !== 1) return null;
    const b1 = three[0];
    const l1 = s.boxLines[b1].find((x) => s.lines[x] === -1);
    const b2 = s.lineBoxes[l1].find((b) => b !== b1);
    if (b2 === undefined || s.count[b2] !== 2) return null;
    const l2 = s.boxLines[b2].find((x) => x !== l1 && s.lines[x] === -1);
    const b3 = s.lineBoxes[l2].find((b) => b !== b2);
    if (b3 !== undefined && s.count[b3] >= 2) return null; // the chain goes on: keep eating

    // The board once those two boxes are gone, whoever ends up with them.
    const lines = s.lines.slice();
    const count = s.count.slice();
    for (const l of [l1, l2]) {
      lines[l] = 2;
      for (const k of s.lineBoxes[l]) count[k]++;
    }
    const open = [];
    for (let l = 0; l < s.total; l++) if (lines[l] === -1) open.push(l);
    if (open.some((l) => isSafe(s, count, l))) return null; // a safe line is left: no need to give anything up

    // Hand out what is left, smallest first, to see which chains remain.
    const sizes = [];
    for (;;) {
      let best = -1;
      let bestGot = Infinity;
      for (let l = 0; l < s.total; l++) {
        if (lines[l] !== -1) continue;
        const got = handout(s, lines, count, l);
        if (got < bestGot) { bestGot = got; best = l; }
      }
      if (best < 0) break;
      if (bestGot === 0) return null;
      lines[best] = 2;
      for (const k of s.lineBoxes[best]) count[k]++;
      sweep(s, lines, count);
      sizes.push(bestGot);
    }
    const shorts = sizes.filter((n) => n < 3);
    const longs = sizes.filter((n) => n >= 3);
    if (!longs.length || shorts.length % 2) return null; // odd short chains: taking keeps control anyway
    // Short chains are swapped one for one (opponent opens first); the long ones all come to
    // whoever is in control, less two boxes for each double-cross along the way.
    let net = -2;
    shorts.forEach((n, i) => { net += i % 2 ? -n : n; });
    net += longs.reduce((a, n) => a + n, 0) - 4 * longs.length + 4;
    return net > 0 ? l2 : null;
  }

  // Exact endgame: best score difference for the player to move, remembered per set of lines.
  function solve(s, rnd) {
    if (!s.solver) {
      const rem = [];
      for (let l = 0; l < s.total; l++) if (s.lines[l] === -1) rem.push(l);
      s.solver = { rem, memo: new Int8Array(1 << rem.length).fill(-128) };
    }
    const { rem, memo } = s.solver;
    const K = rem.length;
    const adj = rem.map((l) => s.lineBoxes[l]);
    const count = s.count.slice();
    let start = 0;
    rem.forEach((l, i) => { if (s.lines[l] === -1) start |= 1 << i; });

    const tryLine = (mask, i) => {
      const a = adj[i];
      let got = 0;
      for (let k = 0; k < a.length; k++) if (++count[a[k]] === 4) got++;
      const rest = val(mask ^ (1 << i));
      for (let k = 0; k < a.length; k++) count[a[k]]--;
      return got ? got + rest : -rest;
    };
    function val(mask) {
      if (mask === 0) return 0;
      const m = memo[mask];
      if (m !== -128) return m;
      let best = -127;
      for (let i = 0; i < K; i++) {
        if (!(mask & (1 << i))) continue;
        const v = tryLine(mask, i);
        if (v > best) best = v;
      }
      memo[mask] = best;
      return best;
    }

    let best = -127;
    let moves = [];
    for (let i = 0; i < K; i++) {
      if (!(start & (1 << i))) continue;
      const v = tryLine(start, i);
      if (v > best) { best = v; moves = [rem[i]]; } else if (v === best) moves.push(rem[i]);
    }
    return pick(moves, rnd);
  }

  const Rules = {
    SOLVE_MAX,

    // Lines 0..nh-1 are horizontal (row r of n+1, column c of n), the rest vertical.
    create(n) {
      const nh = (n + 1) * n;
      const total = nh * 2;
      const boxLines = [];
      const lineBoxes = Array.from({ length: total }, () => []);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const ls = [r * n + c, (r + 1) * n + c, nh + r * (n + 1) + c, nh + r * (n + 1) + c + 1];
          ls.forEach((l) => lineBoxes[l].push(boxLines.length));
          boxLines.push(ls);
        }
      }
      return {
        n, nh, total, boxLines, lineBoxes,
        lines: new Int8Array(total).fill(-1), // who drew each line, -1 while undrawn
        count: new Uint8Array(n * n),         // drawn sides per box
        owner: new Int8Array(n * n).fill(-1),
        score: [0, 0],
        turn: 0,
        left: total,
        solver: null,
      };
    },

    // Draw a line for the player to move. Returns boxes completed (-1 if the line is taken).
    play(s, line) {
      if (s.lines[line] !== -1) return -1;
      s.lines[line] = s.turn;
      s.left--;
      let got = 0;
      for (const b of s.lineBoxes[line]) {
        if (++s.count[b] === 4) { s.owner[b] = s.turn; got++; }
      }
      s.score[s.turn] += got;
      if (!got) s.turn = 1 - s.turn;
      return got;
    },

    over: (s) => s.left === 0,

    choose(s, level, rnd = Math.random) {
      if (level === 'hard' && s.left <= SOLVE_MAX) return solve(s, rnd);
      const open = [];
      for (let l = 0; l < s.total; l++) if (s.lines[l] === -1) open.push(l);
      const free = open.filter((l) => s.lineBoxes[l].some((b) => s.count[b] === 3));
      if (free.length) {
        if (level === 'hard') {
          const decline = doubleCross(s);
          if (decline !== null) return decline;
        }
        return free[0];
      }
      const safe = open.filter((l) => isSafe(s, s.count, l));
      if (safe.length) return pick(safe, rnd);
      if (level === 'easy') return pick(open, rnd);
      // Forced to give something away: make it the shortest chain. On hard, open a pair
      // in the middle so the opponent cannot answer with a double-cross.
      let bestKey = Infinity;
      let moves = [];
      for (const l of open) {
        const got = handout(s, s.lines, s.count, l);
        const mid = level === 'hard' && got === 2 && s.lineBoxes[l].length === 2 && s.lineBoxes[l].every((b) => s.count[b] === 2);
        const key = got * 2 - (mid ? 1 : 0);
        if (key < bestKey) { bestKey = key; moves = [l]; } else if (key === bestKey) moves.push(l);
      }
      return pick(moves, rnd);
    },
  };

  if (typeof module === 'object' && module.exports) { module.exports = Rules; return; }

  // ---------- page ----------

  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => {
    const e = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
    return e;
  };

  Duo.init({
    id: 'dots', title: 'Dots & Boxes',
    firstMove: true,
    accent: '#6d4fc2', accentDark: '#a48cf0',
    players: ['Pink', 'Blue'],
    options: [
      { id: 'size', label: 'Boxes', value: '4', choices: [['3', '3 × 3'], ['4', '4 × 4'], ['5', '5 × 5']] },
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    help: '<p>Take turns drawing one line between two neighbouring dots.</p><ul>'
      + '<li>Draw the fourth side of a box and it is yours — and you <strong>must go again</strong>.</li>'
      + '<li>The third side of a box is a gift to your opponent, so hold off as long as you can.</li>'
      + '<li>When every line is drawn, most boxes wins.</li></ul>'
      + '<p>Tap or click near a line to draw it. With a keyboard, <kbd>Tab</kbd> to a line and press <kbd>Enter</kbd>.</p>',

    start(ctx) {
      const n = Number(ctx.opt.size);
      const s = Rules.create(n);
      s.turn = ctx.first;
      const U = 10; // dot spacing in drawing units
      const M = 3.5;
      const size = n * U + 2 * M;
      const svg = svgEl('svg', { viewBox: `0 0 ${size} ${size}`, class: 'dots-board', role: 'group', 'aria-label': 'Dots and boxes board' });
      svg.style.maxWidth = (n * 78 + 60) + 'px';

      const boxEls = [];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const rect = svgEl('rect', { class: 'dots-box', x: M + c * U + 0.7, y: M + r * U + 0.7, width: U - 1.4, height: U - 1.4, rx: 1 });
          const text = svgEl('text', { class: 'dots-init', x: M + c * U + U / 2, y: M + r * U + U / 2 + 0.2 });
          svg.append(rect, text);
          boxEls.push({ rect, text });
        }
      }

      const lineEls = [];
      for (let i = 0; i < s.total; i++) {
        const horiz = i < s.nh;
        const j = horiz ? i : i - s.nh;
        const r = horiz ? Math.floor(j / n) : Math.floor(j / (n + 1));
        const c = horiz ? j % n : j % (n + 1);
        const x1 = M + c * U;
        const y1 = M + r * U;
        const x2 = horiz ? x1 + U : x1;
        const y2 = horiz ? y1 : y1 + U;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const g = svgEl('g', {
          class: 'dots-line', tabindex: '0', role: 'button', 'data-i': i,
          'aria-label': (horiz ? 'Line across, row ' : 'Line down, row ') + (r + 1) + ', column ' + (c + 1),
        });
        // The tap target is a diamond reaching to the middle of the boxes either side, so the
        // whole board is covered and a tap always lands on the nearest line.
        const h = U / 2;
        const pts = horiz
          ? `${x1},${y1} ${mx},${my - h} ${x2},${y2} ${mx},${my + h}`
          : `${x1},${y1} ${mx + h},${my} ${x2},${y2} ${mx - h},${my}`;
        g.append(svgEl('polygon', { class: 'dots-hit', points: pts }), svgEl('line', { class: 'dots-seg', x1, y1, x2, y2 }));
        svg.append(g);
        lineEls.push(g);
      }
      for (let r = 0; r <= n; r++) {
        for (let c = 0; c <= n; c++) svg.append(svgEl('circle', { class: 'dots-dot', cx: M + c * U, cy: M + r * U, r: 0.95 }));
      }
      ctx.stage.append(svg);

      let last = -1;
      const turnText = () => (ctx.isCpu(s.turn) ? 'Computer is thinking…' : ctx.names[s.turn] === 'You' ? 'Your turn.' : ctx.names[s.turn] + "'s turn.");

      function paint() {
        ctx.setScore(0, s.score[0]);
        ctx.setScore(1, s.score[1]);
        const over = Rules.over(s);
        ctx.setTurn(over ? null : s.turn);
        svg.classList.toggle('t1', s.turn === 1);
        svg.classList.toggle('locked', over || ctx.isCpu(s.turn));
      }

      function move(line) {
        const who = s.turn;
        const got = Rules.play(s, line);
        if (got < 0) return;
        if (last >= 0) lineEls[last].classList.remove('last');
        last = line;
        const g = lineEls[line];
        g.classList.add('drawn', 'd' + who, 'last');
        g.removeAttribute('tabindex');
        g.setAttribute('aria-disabled', 'true');
        for (const b of s.lineBoxes[line]) {
          if (s.owner[b] !== who || s.count[b] !== 4) continue;
          boxEls[b].rect.classList.add('o' + who);
          boxEls[b].text.classList.add('o' + who);
          boxEls[b].text.textContent = ctx.names[who][0];
        }
        paint();
        if (Rules.over(s)) {
          ctx.setStatus('');
          const [a, b] = s.score;
          ctx.end({ winner: a === b ? null : a > b ? 0 : 1 });
          return;
        }
        if (got) {
          const nm = ctx.names[who];
          ctx.setStatus((got === 2 ? 'Two boxes' : 'A box') + ' for ' + (nm === 'You' ? 'you' : nm) + (ctx.isCpu(who) ? ' — it goes again.' : ' — go again.'));
        } else {
          ctx.setStatus(turnText());
        }
        if (ctx.isCpu(s.turn)) ctx.after(got ? 450 : 600, cpuMove);
      }

      function cpuMove() {
        if (ctx.over || !ctx.isCpu(s.turn)) return;
        move(Rules.choose(s, ctx.opt.level));
      }

      const tryLine = (target) => {
        const g = target.closest && target.closest('.dots-line');
        if (!g || ctx.over || ctx.isCpu(s.turn)) return false;
        move(Number(g.dataset.i));
        return true;
      };
      svg.addEventListener('click', (e) => { tryLine(e.target); });
      svg.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (tryLine(e.target)) e.preventDefault();
      });

      paint();
      ctx.setStatus(turnText());
      if (ctx.isCpu(s.turn)) ctx.after(600, cpuMove); // the computer was given the first move
    },
  });
})();
