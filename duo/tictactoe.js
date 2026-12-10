(() => {
  'use strict';

  // ---------- rules + computer player (no DOM in here, so node can test it) ----------
  const Logic = (() => {
    const WIN = 100000;
    const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

    // A game is an n x n board where k marks in a line win.
    const make = (n, k) => {
      const lines = [];
      const through = Array.from({ length: n * n }, () => []);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          DIRS.forEach(([dr, dc]) => {
            const er = r + dr * (k - 1);
            const ec = c + dc * (k - 1);
            if (er < 0 || er >= n || ec < 0 || ec >= n) return;
            const line = [];
            for (let j = 0; j < k; j++) line.push((r + dr * j) * n + c + dc * j);
            line.forEach((i) => through[i].push(lines.length));
            lines.push(line);
          });
        }
      }
      // Cells on more lines first (centre, then corners): better moves early = more cut-offs.
      const order = through.map((t, i) => i).sort((a, b) => through[b].length - through[a].length || a - b);
      const weight = [0];
      for (let j = 1; j < k; j++) weight.push(Math.pow(6, j - 1));
      return { n, k, size: n * n, lines, through, order, weight, memo: new Map() };
    };

    const create = (g) => new Int8Array(g.size);

    // { player, cells } for the completed line(s), or null.
    const winner = (g, b) => {
      let player = 0;
      const cells = [];
      g.lines.forEach((line) => {
        const v = b[line[0]];
        if (!v || line.some((i) => b[i] !== v)) return;
        player = v;
        line.forEach((i) => { if (!cells.includes(i)) cells.push(i); });
      });
      return player ? { player, cells } : null;
    };

    const winsAt = (g, b, i) => {
      const v = b[i];
      const ids = g.through[i];
      for (let a = 0; a < ids.length; a++) {
        const line = g.lines[ids[a]];
        let all = true;
        for (let j = 0; j < line.length; j++) if (b[line[j]] !== v) { all = false; break; }
        if (all) return true;
      }
      return false;
    };

    const empties = (b) => {
      const out = [];
      for (let i = 0; i < b.length; i++) if (!b[i]) out.push(i);
      return out;
    };

    // --- small board: solve the whole game, remembering positions ---
    const solve = (g, b, p, left) => {
      if (!left) return 0;
      let key = p;
      for (let i = 0; i < b.length; i++) key = key * 3 + b[i];
      const seen = g.memo.get(key);
      if (seen !== undefined) return seen;
      let best = -Infinity;
      for (let i = 0; i < b.length && best < left; i++) {
        if (b[i]) continue;
        b[i] = p;
        // Winning with more squares left is better, so the quickest win is preferred.
        const v = winsAt(g, b, i) ? left : -solve(g, b, 3 - p, left - 1);
        b[i] = 0;
        if (v > best) best = v;
      }
      g.memo.set(key, best);
      return best;
    };

    // Every move that keeps the best possible result.
    const perfectMoves = (g, b, p) => {
      const free = empties(b);
      let best = -Infinity;
      let out = [];
      free.forEach((i) => {
        b[i] = p;
        const v = winsAt(g, b, i) ? free.length : -solve(g, b, 3 - p, free.length - 1);
        b[i] = 0;
        if (v > best) { best = v; out = [i]; } else if (v === best) out.push(i);
      });
      return out;
    };

    // --- larger board: depth-limited alpha-beta over a count of the still-open lines ---
    const evaluate = (g, b, p) => {
      let score = 0;
      for (let a = 0; a < g.lines.length; a++) {
        const line = g.lines[a];
        let mine = 0;
        let theirs = 0;
        for (let j = 0; j < line.length; j++) {
          const v = b[line[j]];
          if (v === p) mine++; else if (v) theirs++;
        }
        if (mine && !theirs) score += g.weight[mine];
        else if (theirs && !mine) score -= g.weight[theirs];
      }
      return score;
    };

    const TIMEOUT = {};
    const negamax = (g, b, p, depth, alpha, beta, left, deadline) => {
      if (!left) return 0;
      if (depth <= 0) return evaluate(g, b, p);
      if (deadline && Date.now() > deadline) throw TIMEOUT;
      let best = -Infinity;
      for (let a = 0; a < g.order.length; a++) {
        const i = g.order[a];
        if (b[i]) continue;
        b[i] = p;
        const v = winsAt(g, b, i) ? WIN + depth : -negamax(g, b, 3 - p, depth - 1, -beta, -alpha, left - 1, deadline);
        b[i] = 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    };

    const searchRoot = (g, b, p, depth, deadline, first) => {
      const left = empties(b).length;
      const order = first == null ? g.order : [first].concat(g.order.filter((i) => i !== first));
      let best = -Infinity;
      let move = -1;
      for (let a = 0; a < order.length; a++) {
        const i = order[a];
        if (b[i]) continue;
        b[i] = p;
        const v = winsAt(g, b, i) ? WIN + depth : -negamax(g, b, 3 - p, depth - 1, -Infinity, -best, left - 1, deadline);
        b[i] = 0;
        if (v > best || move < 0) { best = v; move = i; }
      }
      return { move, score: best };
    };

    const immediate = (g, b, p) => {
      for (let a = 0; a < g.order.length; a++) {
        const i = g.order[a];
        if (b[i]) continue;
        b[i] = p;
        const won = winsAt(g, b, i);
        b[i] = 0;
        if (won) return i;
      }
      return -1;
    };

    // level: 'easy' | 'normal' | 'hard'. Returns a free cell, or -1 on a full board.
    const chooseMove = (g, b, p, level, rnd = Math.random) => {
      const free = empties(b);
      if (!free.length) return -1;
      const pick = (list) => list[Math.floor(rnd() * list.length)];
      const small = g.size <= 9;
      if (level === 'easy') {
        // Easy is meant to slip: it often plays anywhere and does not always see a threat.
        if (rnd() < 0.45) return pick(free);
        const win = immediate(g, b, p);
        if (win >= 0) return win;
        const block = immediate(g, b, 3 - p);
        if (block >= 0 && rnd() < 0.6) return block;
        return small ? pick(free) : searchRoot(g, b, p, 1).move;
      }
      const win = immediate(g, b, p);
      if (win >= 0) return win;
      const block = immediate(g, b, 3 - p);
      if (block >= 0) return block;
      if (small) {
        // Normal sees wins and blocks but can be led into a fork now and then.
        if (level === 'normal' && rnd() < 0.3) return pick(free);
        return pick(perfectMoves(g, b, p));
      }
      if (free.length === g.size) return g.order[0];
      if (level === 'normal') return searchRoot(g, b, p, 3).move;
      // Hard: deepen until the time budget runs out, trying the previous best move first.
      const deadline = Date.now() + 450;
      const snapshot = b.slice();
      let result = searchRoot(g, b, p, 4);
      for (let depth = 5; depth <= free.length && Math.abs(result.score) < WIN; depth++) {
        try {
          result = searchRoot(g, b, p, depth, deadline, result.move);
        } catch (err) {
          if (err !== TIMEOUT) throw err;
          b.set(snapshot); // the search was cut off part-way down a line
          break;
        }
      }
      return result.move;
    };

    return { make, create, winner, empties, chooseMove, perfectMoves };
  })();

  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Logic;
    return;
  }

  const MARKS = [
    '<svg viewBox="0 0 100 100" aria-hidden="true"><path pathLength="1" d="M26 26 74 74"/><path pathLength="1" d="M74 26 26 74"/></svg>',
    '<svg viewBox="0 0 100 100" aria-hidden="true"><circle pathLength="1" cx="50" cy="50" r="27" transform="rotate(-90 50 50)"/></svg>',
  ];
  const GAMES = { 3: Logic.make(3, 3), 5: Logic.make(5, 4) };

  Duo.init({
    id: 'tictactoe',
    title: 'Noughts & Crosses',
    accent: '#6a4fc4',
    accentDark: '#a590f5',
    players: ['Crosses', 'Noughts'],
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'size', label: 'Board', value: '3', choices: [['3', '3 × 3'], ['5', '5 × 5, four in a row']] },
    ],
    firstMove: true,
    help: '<p>Take turns marking an empty square. Crosses go first.</p>' +
      '<ul><li>On the 3 × 3 board, three of your marks in a row, column or diagonal wins.</li>' +
      '<li>On the 5 × 5 board you need four in a line.</li>' +
      '<li>If every square is filled with no line, it is a draw.</li>' +
      '<li>Tap or click a square, or move with the arrow keys and press <kbd>Enter</kbd>.</li></ul>',
    start(ctx) {
      const el = ctx.el;
      const g = GAMES[ctx.opt.size] || GAMES[3];
      const b = Logic.create(g);
      const n = g.n;
      // Crosses always go first, so whoever starts draws crosses; seat colours stay put.
      const shape = (p) => p ^ ctx.first;
      let turn = ctx.first;
      let locked = true;
      let over = false;

      const board = el('div', 'tictactoe-board tictactoe-n' + n);
      board.style.setProperty('--n', String(n));
      const cells = [];
      const label = (i, what) => 'Row ' + (Math.floor(i / n) + 1) + ', column ' + ((i % n) + 1) + ', ' + what;
      for (let i = 0; i < g.size; i++) {
        const c = el('button', 'tictactoe-cell');
        c.type = 'button';
        c.setAttribute('aria-label', label(i, 'empty'));
        c.addEventListener('click', () => { if (!locked) mark(i); });
        cells.push(c);
        board.append(c);
      }
      ctx.stage.append(board);

      // Arrow keys walk the grid.
      ctx.on(board, 'keydown', (e) => {
        const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[e.key];
        const i = cells.indexOf(document.activeElement);
        if (!d || i < 0) return;
        e.preventDefault();
        const j = i + d;
        if (j < 0 || j >= cells.length) return;
        if (Math.abs(d) === 1 && Math.floor(j / n) !== Math.floor(i / n)) return;
        cells[j].focus();
      });

      const prompt = () => {
        ctx.setTurn(turn);
        locked = ctx.isCpu(turn);
        if (locked) delete board.dataset.turn; else board.dataset.turn = String(turn);
        if (ctx.cpu) ctx.setStatus(turn === 0 ? 'Your turn — you are ' + (shape(0) ? 'noughts.' : 'crosses.') : 'Computer is thinking…');
        else ctx.setStatus(ctx.names[turn] + ' to play.');
        if (locked) {
          ctx.after(500, () => {
            const i = Logic.chooseMove(g, b, 2, ctx.opt.level);
            if (i >= 0) mark(i);
          });
        }
      };

      function mark(i) {
        if (over || b[i]) return;
        const p = turn;
        b[i] = p + 1;
        cells[i].innerHTML = MARKS[shape(p)];
        cells[i].classList.add('tictactoe-p' + p);
        cells[i].setAttribute('aria-label', label(i, shape(p) ? 'nought' : 'cross'));
        cells[i].setAttribute('aria-disabled', 'true');
        const won = Logic.winner(g, b);
        if (won || !Logic.empties(b).length) {
          over = true;
          locked = true;
          delete board.dataset.turn;
          if (won) {
            board.classList.add('tictactoe-over');
            won.cells.forEach((k) => cells[k].classList.add('tictactoe-win'));
          }
          ctx.setStatus(won ? (g.k === 3 ? 'Three in a row!' : 'Four in a row!') : 'No squares left.');
          ctx.end({ winner: won ? p : null });
          return;
        }
        turn = 1 - p;
        prompt();
      }

      prompt();
    },
  });
})();
