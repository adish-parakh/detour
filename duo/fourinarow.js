(() => {
  'use strict';

  // ---------- rules + computer player (no DOM in here, so node can test it) ----------
  const Logic = (() => {
    const COLS = 7;
    const ROWS = 6;
    const SIZE = COLS * ROWS;
    const ORDER = [3, 2, 4, 1, 5, 0, 6]; // centre columns first: best moves early = more cut-offs
    const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
    const WIN = 100000;

    // Every run of four cells on the board (69 of them), flattened.
    const windows = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        DIRS.forEach(([dr, dc]) => {
          const er = r + dr * 3;
          const ec = c + dc * 3;
          if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) return;
          for (let k = 0; k < 4; k++) windows.push((r + dr * k) * COLS + c + dc * k);
        });
      }
    }
    const WINDOWS = Int8Array.from(windows);
    const WEIGHT = [0, 1, 8, 40];

    // Row 0 is the bottom row. Cells hold 0 (empty), 1 or 2.
    const create = () => ({ cells: new Int8Array(SIZE), heights: new Int8Array(COLS), count: 0 });
    const canPlay = (s, c) => s.heights[c] < ROWS;
    const play = (s, c, p) => {
      const i = s.heights[c] * COLS + c;
      s.cells[i] = p;
      s.heights[c] += 1;
      s.count += 1;
      return i;
    };
    const undo = (s, c) => {
      s.heights[c] -= 1;
      s.cells[s.heights[c] * COLS + c] = 0;
      s.count -= 1;
    };

    // All cells of the four-or-more lines running through cell i, or null.
    const lineAt = (cells, i) => {
      const p = cells[i];
      if (!p) return null;
      const r0 = Math.floor(i / COLS);
      const c0 = i % COLS;
      const out = [];
      DIRS.forEach(([dr, dc]) => {
        const run = [i];
        [1, -1].forEach((sign) => {
          let r = r0 + dr * sign;
          let c = c0 + dc * sign;
          while (r >= 0 && r < ROWS && c >= 0 && c < COLS && cells[r * COLS + c] === p) {
            run.push(r * COLS + c);
            r += dr * sign;
            c += dc * sign;
          }
        });
        if (run.length >= 4) run.forEach((k) => { if (!out.includes(k)) out.push(k); });
      });
      return out.length ? out : null;
    };

    // Allocation-free version of the same test for the search.
    const wins = (cells, i) => {
      const p = cells[i];
      const r0 = (i / COLS) | 0;
      const c0 = i % COLS;
      for (let d = 0; d < 4; d++) {
        const dr = DIRS[d][0];
        const dc = DIRS[d][1];
        let n = 1;
        let r = r0 + dr;
        let c = c0 + dc;
        while (r >= 0 && r < ROWS && c >= 0 && c < COLS && cells[r * COLS + c] === p) { n++; r += dr; c += dc; }
        r = r0 - dr;
        c = c0 - dc;
        while (r >= 0 && r < ROWS && c >= 0 && c < COLS && cells[r * COLS + c] === p) { n++; r -= dr; c -= dc; }
        if (n >= 4) return true;
      }
      return false;
    };

    // Count the windows each side still owns alone; more discs in a window is worth much more.
    const evaluate = (cells, p) => {
      let score = 0;
      for (let w = 0; w < WINDOWS.length; w += 4) {
        let mine = 0;
        let theirs = 0;
        for (let k = 0; k < 4; k++) {
          const v = cells[WINDOWS[w + k]];
          if (v === p) mine++; else if (v) theirs++;
        }
        if (mine && !theirs) score += WEIGHT[mine];
        else if (theirs && !mine) score -= WEIGHT[theirs];
      }
      for (let r = 0; r < ROWS; r++) {
        const v = cells[r * COLS + 3];
        if (v === p) score += 3; else if (v) score -= 3;
      }
      return score;
    };

    const negamax = (s, p, depth, alpha, beta) => {
      if (s.count === SIZE) return 0;
      // A winning drop ends the line at once; sooner wins score higher.
      for (let k = 0; k < COLS; k++) {
        const c = ORDER[k];
        if (s.heights[c] >= ROWS) continue;
        const i = play(s, c, p);
        const won = wins(s.cells, i);
        undo(s, c);
        if (won) return WIN + depth;
      }
      if (depth <= 0) return evaluate(s.cells, p);
      let best = -Infinity;
      for (let k = 0; k < COLS; k++) {
        const c = ORDER[k];
        if (s.heights[c] >= ROWS) continue;
        play(s, c, p);
        const v = -negamax(s, 3 - p, depth - 1, -beta, -alpha);
        undo(s, c);
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    };

    const searchRoot = (s, p, depth) => {
      let best = -Infinity;
      let move = -1;
      for (let k = 0; k < COLS; k++) {
        const c = ORDER[k];
        if (s.heights[c] >= ROWS) continue;
        play(s, c, p);
        const v = -negamax(s, 3 - p, depth - 1, -Infinity, -best);
        undo(s, c);
        if (v > best || move < 0) { best = v; move = c; }
      }
      return { move, score: best };
    };

    const immediate = (s, p) => {
      for (let k = 0; k < COLS; k++) {
        const c = ORDER[k];
        if (s.heights[c] >= ROWS) continue;
        const i = play(s, c, p);
        const won = wins(s.cells, i);
        undo(s, c);
        if (won) return c;
      }
      return -1;
    };

    // level: 'easy' | 'normal' | 'hard'. Returns a legal column, or -1 on a full board.
    const chooseMove = (s, p, level, rnd = Math.random) => {
      const legal = ORDER.filter((c) => canPlay(s, c));
      if (!legal.length) return -1;
      const win = immediate(s, p);
      if (win >= 0) return win;
      const block = immediate(s, 3 - p);
      if (block >= 0 && (level !== 'easy' || rnd() < 0.75)) return block;
      if (level === 'easy') {
        if (rnd() < 0.35) return legal[Math.floor(rnd() * legal.length)];
        return searchRoot(s, p, 2).move;
      }
      if (level === 'normal') return searchRoot(s, p, 4).move;
      // Hard: at least 8 plies, then keep deepening while the last pass was quick.
      const empties = SIZE - s.count;
      let depth = Math.min(8, empties);
      let result = searchRoot(s, p, depth);
      const t0 = Date.now();
      let last = 0;
      while (depth < empties && Math.abs(result.score) < WIN && last < 50 && Date.now() - t0 < 250) {
        const t = Date.now();
        depth += 1;
        result = searchRoot(s, p, depth);
        last = Date.now() - t;
      }
      return result.move;
    };

    return { COLS, ROWS, SIZE, create, canPlay, play, undo, lineAt, chooseMove, evaluate };
  })();

  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Logic;
    return;
  }

  const { COLS, ROWS, SIZE } = Logic;

  Duo.init({
    id: 'fourinarow',
    title: 'Four in a Row',
    accent: '#b9641a',
    accentDark: '#f0a94a',
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    firstMove: true,
    help: '<p>Take turns dropping a disc into a column. It falls to the lowest free space.</p>' +
      '<ul><li>The first to line up four of their discs in a row, column or diagonal wins.</li>' +
      '<li>If the board fills up first, it is a draw.</li>' +
      '<li>Tap or click a column, or press <kbd>1</kbd>–<kbd>7</kbd>. <kbd>Tab</kbd> and <kbd>Enter</kbd> work too.</li></ul>',
    start(ctx) {
      const el = ctx.el;
      const s = Logic.create();
      let turn = ctx.first; // prompt() below starts the computer if it moves first
      let locked = true;
      let over = false;
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

      const board = el('div', 'fourinarow-board');
      const cells = new Array(SIZE);
      const cols = [];
      for (let c = 0; c < COLS; c++) {
        const b = el('button', 'fourinarow-col');
        b.type = 'button';
        b.setAttribute('aria-label', 'Column ' + (c + 1));
        for (let r = ROWS - 1; r >= 0; r--) { // top row first in the DOM
          const cell = el('div', 'fourinarow-cell');
          cells[r * COLS + c] = cell;
          b.append(cell);
        }
        b.addEventListener('click', () => { if (!locked) drop(c); });
        cols.push(b);
        board.append(b);
      }
      ctx.stage.append(board);

      // The preview disc sits in the space the next disc would land in (shown by CSS on hover/focus).
      const refresh = () => {
        for (let c = 0; c < COLS; c++) {
          for (let r = 0; r < ROWS; r++) cells[r * COLS + c].classList.toggle('fourinarow-next', r === s.heights[c]);
          const full = !Logic.canPlay(s, c);
          cols[c].setAttribute('aria-disabled', String(full));
          cols[c].setAttribute('aria-label', 'Column ' + (c + 1) + (full ? ', full' : ''));
        }
        if (locked) delete board.dataset.turn; else board.dataset.turn = String(turn);
      };

      const prompt = () => {
        ctx.setTurn(turn);
        locked = ctx.isCpu(turn);
        refresh();
        if (ctx.cpu) ctx.setStatus(turn === 0 ? 'Your turn — pick a column.' : 'Computer is thinking…');
        else ctx.setStatus(ctx.names[turn] + "'s turn — pick a column.");
        if (locked) {
          ctx.after(550, () => {
            const c = Logic.chooseMove(s, 2, ctx.opt.level);
            if (c >= 0) drop(c);
          });
        }
      };

      function drop(c) {
        if (over || !Logic.canPlay(s, c)) return;
        const p = turn;
        const i = Logic.play(s, c, p + 1);
        const fall = ROWS - Math.floor(i / COLS); // spaces to fall, from just above the board
        const ms = calm ? 0 : 110 + fall * 55;
        const disc = el('i', 'fourinarow-disc p' + p);
        disc.style.setProperty('--fall', String(fall));
        disc.style.animationDuration = ms + 'ms';
        cells[i].append(disc);
        const line = Logic.lineAt(s.cells, i);
        if (line || s.count === SIZE) {
          over = true;
          locked = true;
          refresh();
          // Let the disc land before the result appears.
          ctx.after(ms + 80, () => {
            if (line) {
              board.classList.add('fourinarow-over');
              line.forEach((k) => cells[k].classList.add('fourinarow-win'));
            }
            ctx.setStatus(line ? 'Four in a row!' : 'The board is full.');
            ctx.end({ winner: line ? p : null });
          });
          return;
        }
        turn = 1 - p;
        prompt();
      }

      ctx.on(window, 'keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || locked) return;
        if (e.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
        const n = '1234567'.indexOf(e.key);
        if (n >= 0 && e.key.length === 1) { cols[n].focus(); drop(n); }
      });

      prompt();
    },
  });
})();
