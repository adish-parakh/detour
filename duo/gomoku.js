(() => {
  'use strict';

  // ---------- rules + computer player (no DOM in here, so node can test it) ----------
  const Logic = (() => {
    const N = 15;
    const SIZE = N * N;
    const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
    const WIN = 1e9;
    // Move ratings (see rate): anything at or above SURE wins by force unless the opponent wins first.
    const FIVE = 1e7;
    const SURE = 8e5;

    // Every run of five points on the board, flattened, for the whole-board estimate.
    const runs = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        DIRS.forEach(([dr, dc]) => {
          const er = r + dr * 4;
          const ec = c + dc * 4;
          if (er < 0 || er >= N || ec < 0 || ec >= N) return;
          for (let k = 0; k < 5; k++) runs.push((r + dr * k) * N + c + dc * k);
        });
      }
    }
    const RUNS = Int16Array.from(runs);

    // Cells hold 0 (empty), 1 or 2.
    const create = () => new Int8Array(SIZE);

    // All stones of the five-or-longer lines through point i, or null.
    const lineAt = (b, i) => {
      const p = b[i];
      if (!p) return null;
      const r0 = Math.floor(i / N);
      const c0 = i % N;
      const out = [];
      DIRS.forEach(([dr, dc]) => {
        const run = [i];
        [1, -1].forEach((sign) => {
          let r = r0 + dr * sign;
          let c = c0 + dc * sign;
          while (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === p) {
            run.push(r * N + c);
            r += dr * sign;
            c += dc * sign;
          }
        });
        if (run.length >= 5) run.forEach((k) => { if (!out.includes(k)) out.push(k); });
      });
      return out.length ? out : null;
    };

    // --- threat reading along one line ---
    // `line` is the nine points centred on a candidate move, seen by the mover:
    // 1 own stone (the centre counts as already played), 0 empty, 2 blocked (opponent or off the board).
    const line = new Int8Array(9);
    const fill = (b, r, c, dr, dc, p) => {
      let own = 0;
      for (let k = -4; k <= 4; k++) {
        if (k === 0) { line[4] = 1; continue; }
        const rr = r + dr * k;
        const cc = c + dc * k;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) { line[k + 4] = 2; continue; }
        const v = b[rr * N + cc];
        if (v === 0) line[k + 4] = 0;
        else if (v === p) { line[k + 4] = 1; own++; } else line[k + 4] = 2;
      }
      return own;
    };

    // How many different empty points would complete a five here; -1 if a five already stands.
    const fivePoints = () => {
      let mask = 0;
      for (let s = 0; s < 5; s++) {
        let own = 0;
        let gap = -1;
        let open = true;
        for (let i = s; i < s + 5; i++) {
          const v = line[i];
          if (v === 1) own++; else if (v === 0) gap = i; else { open = false; break; }
        }
        if (!open) continue;
        if (own === 5) return -1;
        if (own === 4) mask |= 1 << gap;
      }
      let n = 0;
      while (mask) { n += mask & 1; mask >>= 1; }
      return n;
    };

    // 5 five · 4 open four (two ways to finish) · 3 four · 2 open three (can become an open four)
    // · 1 three that can only become a plain four · 0 nothing forcing.
    const level = (own) => {
      if (own < 2) return 0;
      const fp = fivePoints();
      if (fp < 0) return 5;
      if (fp >= 2) return 4;
      if (fp === 1) return 3;
      let best = 0;
      for (let i = 0; i < 9; i++) {
        if (line[i] !== 0) continue;
        line[i] = 1;
        const f = fivePoints();
        line[i] = 0;
        if (f >= 2) return 2;
        if (f === 1) best = 1;
      }
      return best;
    };

    // Room to grow: unblocked fives through the point, worth more the fuller they are.
    const SHAPE = [0, 1, 5, 14, 20, 0];
    const shape = () => {
      let total = 0;
      for (let s = 0; s < 5; s++) {
        let own = 0;
        let open = true;
        for (let i = s; i < s + 5; i++) {
          if (line[i] === 1) own++; else if (line[i] === 2) { open = false; break; }
        }
        if (open) total += SHAPE[own];
      }
      return total;
    };

    // What playing at (r, c) would be worth to p, by the threats it makes.
    const rate = (b, r, c, p) => {
      let open4 = 0;
      let four = 0;
      let open3 = 0;
      let three = 0;
      let room = 0;
      for (let d = 0; d < 4; d++) {
        const own = fill(b, r, c, DIRS[d][0], DIRS[d][1], p);
        const lv = own < 2 ? 0 : level(own);
        if (lv === 5) return FIVE;
        if (lv === 4) open4++; else if (lv === 3) four++; else if (lv === 2) open3++; else if (lv === 1) three++;
        room += shape();
      }
      if (open4) return 1e6;
      if (four >= 2) return 9e5; // two fours cannot both be stopped
      if (four && open3) return 5e5;
      if (open3 >= 2) return 5e4;
      return four * 1200 + open3 * 1000 + three * 120 + room;
    };

    // Empty points within two steps of a stone: the only places worth considering.
    const candidates = (b) => {
      const mark = new Uint8Array(SIZE);
      const out = [];
      for (let i = 0; i < SIZE; i++) {
        if (!b[i]) continue;
        const r0 = (i / N) | 0;
        const c0 = i % N;
        for (let r = Math.max(0, r0 - 2); r <= Math.min(N - 1, r0 + 2); r++) {
          for (let c = Math.max(0, c0 - 2); c <= Math.min(N - 1, c0 + 2); c++) {
            const j = r * N + c;
            if (!b[j] && !mark[j]) { mark[j] = 1; out.push(j); }
          }
        }
      }
      return out;
    };

    // Candidates with their attack (mine) and defence (theirs) ratings.
    const rated = (b, p) => candidates(b).map((i) => {
      const r = (i / N) | 0;
      const c = i % N;
      const mine = rate(b, r, c, p);
      const theirs = rate(b, r, c, 3 - p);
      return { i, mine, theirs, score: mine + theirs * 0.9 };
    });

    // Whole-board estimate for p, who is about to move (so p's own lines count for more).
    const MINE = [0, 1, 12, 150, 20000, 0];
    const THEIRS = [0, 1, 8, 70, 2500, 0];
    const evaluate = (b, p) => {
      let score = 0;
      for (let w = 0; w < RUNS.length; w += 5) {
        let mine = 0;
        let theirs = 0;
        for (let k = 0; k < 5; k++) {
          const v = b[RUNS[w + k]];
          if (v === p) mine++; else if (v) theirs++;
        }
        if (mine && !theirs) score += MINE[mine];
        else if (theirs && !mine) score -= THEIRS[theirs];
      }
      return score;
    };

    const TIMEOUT = {};
    let deadline = 0;
    const byScore = (x, y) => y.score - x.score;

    const negamax = (b, p, depth, alpha, beta, width) => {
      if (deadline && Date.now() > deadline) throw TIMEOUT;
      let list = rated(b, p);
      if (!list.length) return 0;
      if (list.some((m) => m.mine >= FIVE)) return WIN + depth;
      // An opponent four leaves exactly one sensible reply.
      const forced = list.filter((m) => m.theirs >= FIVE);
      if (forced.length > 1) return -(WIN + depth - 1);
      if (depth <= 0) {
        // At the horizon, still notice a threat that cannot be answered.
        if (!forced.length && list.some((m) => m.mine >= SURE)) return WIN / 2;
        return evaluate(b, p);
      }
      list.sort(byScore);
      list = forced.length ? forced : list.slice(0, width);
      let best = -Infinity;
      for (let a = 0; a < list.length; a++) {
        const i = list[a].i;
        b[i] = p;
        let v;
        try {
          v = -negamax(b, 3 - p, depth - 1, -beta, -alpha, width);
        } finally {
          b[i] = 0;
        }
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    };

    const searchRoot = (b, p, list, depth, width) => {
      let best = -Infinity;
      let move = list[0].i;
      for (let a = 0; a < list.length; a++) {
        const i = list[a].i;
        b[i] = p;
        let v;
        try {
          v = -negamax(b, 3 - p, depth - 1, -Infinity, -best, width);
        } finally {
          b[i] = 0;
        }
        if (v > best) { best = v; move = i; }
      }
      return { move, score: best };
    };

    // level: 'easy' | 'normal' | 'hard'. Returns an empty point, or -1 on a full board.
    const chooseMove = (b, p, lvl, rnd = Math.random) => {
      const o = 3 - p;
      let list = rated(b, p);
      if (!list.length) {
        if (!b[112]) return 112; // empty board: take the centre
        for (let i = 0; i < SIZE; i++) if (!b[i]) return i;
        return -1;
      }
      list.sort(byScore);
      const top = (key, min) => {
        const hit = list.filter((m) => m[key] >= min).sort((x, y) => y[key] - x[key] || y.score - x.score);
        return hit.length ? hit[0].i : -1;
      };
      // 1. Finish a five. 2. Stop theirs. 3. Make a threat that cannot be answered.
      let m = top('mine', FIVE);
      if (m >= 0) return m;
      m = top('theirs', FIVE);
      if (m >= 0) return m;
      m = top('mine', SURE);
      if (m >= 0) return m;
      // 4. The opponent has an open three (a point giving an unstoppable four): only blocks will do.
      const threats = list.filter((x) => x.theirs >= SURE).map((x) => x.i);
      if (threats.length) {
        const blocks = list.filter((x) => {
          b[x.i] = p;
          const safe = threats.every((t) => t === x.i || rate(b, (t / N) | 0, t % N, o) < SURE);
          b[x.i] = 0;
          return safe;
        });
        if (blocks.length) list = blocks;
      }
      if (lvl === 'easy') {
        // Easy answers direct threats but builds its own lines carelessly and misses combinations.
        let best = -Infinity;
        list.forEach((x) => {
          const s = Math.min(x.mine, 1500) + Math.min(x.theirs, 1500) * 0.5 + rnd() * 1200;
          if (s > best) { best = s; m = x.i; }
        });
        return m;
      }
      if (list.length === 1) return list[0].i;
      // Normal looks one reply ahead; hard looks deeper each pass while there is time.
      const width = 8;
      const roots = list.slice(0, 10);
      // Tiny shuffle among near-equal points so games do not repeat move for move.
      roots.forEach((x) => { x.score *= 1 + rnd() * 0.03; });
      roots.sort(byScore);
      deadline = 0;
      let result = searchRoot(b, p, roots, 2, width);
      if (lvl !== 'hard') return result.move;
      try {
        deadline = Date.now() + 600;
        for (let depth = 4; depth <= 8 && Math.abs(result.score) < WIN; depth += 2) {
          const first = roots.find((x) => x.i === result.move);
          result = searchRoot(b, p, [first].concat(roots.filter((x) => x !== first)), depth, width);
        }
      } catch (err) {
        if (err !== TIMEOUT) throw err;
      }
      deadline = 0;
      return result.move;
    };

    return { N, SIZE, create, lineAt, rate, chooseMove, evaluate };
  })();

  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Logic;
    return;
  }

  const { N, SIZE } = Logic;
  const STARS = [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]];

  Duo.init({
    id: 'gomoku',
    title: 'Five in a Row',
    accent: '#8a6a1f',
    accentDark: '#e0b85a',
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    firstMove: true,
    help: '<p>Take turns placing a stone on any empty point where the lines cross. Stones never move.</p>' +
      '<ul><li>The first to get five or more of their stones in an unbroken line — across, down or diagonally — wins.</li>' +
      '<li>If the board fills up first, it is a draw.</li>' +
      '<li>With a mouse, click a point. On a touch screen, tap a point to aim, then tap it again or press <b>Place stone</b>.</li>' +
      '<li>Keyboard: move with the arrow keys and press <kbd>Enter</kbd>.</li></ul>',
    start(ctx) {
      const el = ctx.el;
      const b = Logic.create();
      let turn = ctx.first; // prompt() below starts the computer if it moves first
      let locked = true;
      let over = false;
      let count = 0;
      let last = -1;
      let ghost = -1;
      let focus = 112; // roving tab stop, so Tab does not have to cross 225 points

      const board = el('div', 'gomoku-board');
      let lines = '';
      for (let k = 0; k < N; k++) lines += 'M.5 ' + (k + 0.5) + 'H14.5M' + (k + 0.5) + ' .5V14.5';
      const grid = el('div', 'gomoku-lines');
      grid.innerHTML = '<svg viewBox="0 0 15 15" aria-hidden="true"><path d="' + lines + '"/>' +
        STARS.map(([r, c]) => '<circle cx="' + (c + 0.5) + '" cy="' + (r + 0.5) + '" r=".13"/>').join('') + '</svg>';
      board.append(grid);

      const cells = [];
      const describe = (i) => {
        const state = b[i] ? ctx.names[b[i] - 1] + (i === last ? ', last move' : '') : (i === ghost ? 'aimed' : 'empty');
        cells[i].setAttribute('aria-label', 'Row ' + (Math.floor(i / N) + 1) + ', column ' + ((i % N) + 1) + ', ' + state);
      };
      for (let i = 0; i < SIZE; i++) {
        const c = el('button', 'gomoku-cell');
        c.type = 'button';
        c.tabIndex = i === focus ? 0 : -1;
        c.addEventListener('click', () => tap(i));
        c.addEventListener('focus', () => {
          if (focus !== i) { cells[focus].tabIndex = -1; focus = i; c.tabIndex = 0; }
        });
        cells.push(c);
        board.append(c);
        describe(i);
      }
      ctx.stage.append(board);

      // Points are small on a phone, so touch play is aim first, then confirm.
      let confirm = null;
      if (ctx.coarse) {
        confirm = el('button', 'primary gomoku-confirm', 'Place stone');
        confirm.type = 'button';
        confirm.disabled = true;
        confirm.addEventListener('click', () => { if (!locked && ghost >= 0) place(ghost); });
        ctx.stage.append(confirm);
      }

      ctx.on(board, 'keydown', (e) => {
        const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N }[e.key];
        const i = cells.indexOf(document.activeElement);
        if (!d || i < 0) return;
        e.preventDefault();
        const j = i + d;
        if (j < 0 || j >= SIZE) return;
        if (Math.abs(d) === 1 && Math.floor(j / N) !== Math.floor(i / N)) return;
        cells[j].focus();
      });

      const aim = (i) => {
        const old = ghost;
        ghost = i;
        if (old >= 0) { cells[old].classList.remove('gomoku-ghost'); describe(old); }
        if (i >= 0) { cells[i].classList.add('gomoku-ghost'); describe(i); }
        if (confirm) confirm.disabled = i < 0;
      };

      function tap(i) {
        if (locked || over || b[i]) return;
        if (ctx.coarse && ghost !== i) aim(i); else place(i);
      }

      const prompt = () => {
        ctx.setTurn(turn);
        locked = ctx.isCpu(turn);
        if (locked) delete board.dataset.turn; else board.dataset.turn = String(turn);
        const how = ctx.coarse ? ' Tap a point, then tap again to place.' : '';
        if (ctx.cpu) ctx.setStatus(turn === 0 ? 'Your turn.' + how : 'Computer is thinking…');
        else ctx.setStatus(ctx.names[turn] + "'s turn." + how);
        if (locked) {
          ctx.after(550, () => {
            const i = Logic.chooseMove(b, 2, ctx.opt.level);
            if (i >= 0) place(i);
          });
        }
      };

      function place(i) {
        if (over || b[i]) return;
        aim(-1);
        const p = turn;
        b[i] = p + 1;
        count += 1;
        const was = last;
        last = i;
        if (was >= 0) { cells[was].classList.remove('gomoku-last'); describe(was); }
        cells[i].append(el('i', 'gomoku-stone gomoku-p' + p));
        cells[i].classList.add('gomoku-last', 'gomoku-full');
        describe(i);
        const line = Logic.lineAt(b, i);
        if (line || count === SIZE) {
          over = true;
          locked = true;
          delete board.dataset.turn;
          if (line) {
            board.classList.add('gomoku-over');
            line.forEach((k) => cells[k].classList.add('gomoku-win'));
          }
          ctx.setStatus(line ? 'Five in a row!' : 'The board is full.');
          ctx.end({ winner: line ? p : null });
          return;
        }
        turn = 1 - p;
        prompt();
      }

      prompt();
    },
  });
})();
