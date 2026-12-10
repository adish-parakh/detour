(() => {
  'use strict';

  // ---------- rules + computer player (no DOM in here, so node can test it) ----------
  const Logic = (() => {
    const N = 8;
    const SIZE = 64;
    const FINAL = 10000; // a finished game scores disc difference times this, above any estimate

    // For every square, the squares along each of the 8 directions, nearest first.
    const RAYS = [];
    for (let i = 0; i < SIZE; i++) {
      const rays = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const ray = [];
          let r = Math.floor(i / N) + dr;
          let c = (i % N) + dc;
          while (r >= 0 && r < N && c >= 0 && c < N) { ray.push(r * N + c); r += dr; c += dc; }
          if (ray.length > 1) rays.push(ray);
        }
      }
      RAYS.push(rays);
    }

    // Corners are gold, the squares next to them are traps, edges are good.
    const WEIGHTS = [
      120, -20, 20, 5, 5, 20, -20, 120,
      -20, -40, -5, -5, -5, -5, -40, -20,
      20, -5, 15, 3, 3, 15, -5, 20,
      5, -5, 3, 3, 3, 3, -5, 5,
      5, -5, 3, 3, 3, 3, -5, 5,
      20, -5, 15, 3, 3, 15, -5, 20,
      -20, -40, -5, -5, -5, -5, -40, -20,
      120, -20, 20, 5, 5, 20, -20, 120,
    ];
    // [corner, its diagonal neighbour, its two edge neighbours]
    const CORNERS = [[0, 9, 1, 8], [7, 14, 6, 15], [56, 49, 48, 57], [63, 54, 55, 62]];
    const ORDER = WEIGHTS.map((w, i) => i).sort((a, b) => WEIGHTS[b] - WEIGHTS[a] || a - b);

    // Cells hold 0 (empty), 1 (moves first) or 2.
    const create = () => {
      const b = new Int8Array(SIZE);
      b[27] = 2; b[36] = 2;
      b[28] = 1; b[35] = 1;
      return b;
    };

    // Discs turned over if p plays at pos (empty list = not a legal move).
    const flips = (b, pos, p) => {
      const out = [];
      if (b[pos]) return out;
      const o = 3 - p;
      const rays = RAYS[pos];
      for (let a = 0; a < rays.length; a++) {
        const ray = rays[a];
        if (b[ray[0]] !== o) continue;
        let n = 1;
        while (n < ray.length && b[ray[n]] === o) n++;
        if (n < ray.length && b[ray[n]] === p) for (let j = 0; j < n; j++) out.push(ray[j]);
      }
      return out;
    };

    const isLegal = (b, pos, p) => {
      if (b[pos]) return false;
      const o = 3 - p;
      const rays = RAYS[pos];
      for (let a = 0; a < rays.length; a++) {
        const ray = rays[a];
        if (b[ray[0]] !== o) continue;
        let n = 1;
        while (n < ray.length && b[ray[n]] === o) n++;
        if (n < ray.length && b[ray[n]] === p) return true;
      }
      return false;
    };

    const legalMoves = (b, p) => {
      const out = [];
      for (let i = 0; i < SIZE; i++) if (isLegal(b, i, p)) out.push(i);
      return out;
    };
    const mobility = (b, p) => {
      let n = 0;
      for (let i = 0; i < SIZE; i++) if (!b[i] && isLegal(b, i, p)) n++;
      return n;
    };
    const hasMove = (b, p) => {
      for (let i = 0; i < SIZE; i++) if (!b[i] && isLegal(b, i, p)) return true;
      return false;
    };

    // Play a move; returns the flipped squares ([] and no change if illegal).
    const play = (b, pos, p) => {
      const f = flips(b, pos, p);
      if (!f.length) return f;
      b[pos] = p;
      for (let j = 0; j < f.length; j++) b[f[j]] = p;
      return f;
    };
    const unplay = (b, pos, p, f) => {
      b[pos] = 0;
      const o = 3 - p;
      for (let j = 0; j < f.length; j++) b[f[j]] = o;
    };

    const count = (b) => {
      const n = [0, 0, 0];
      for (let i = 0; i < SIZE; i++) n[b[i]]++;
      return n;
    };

    // Position estimate for p: square values, corner safety and how many moves each side has.
    const evaluate = (b, p) => {
      const o = 3 - p;
      let score = 0;
      let discs = 0;
      let empty = 0;
      for (let i = 0; i < SIZE; i++) {
        const v = b[i];
        if (v === p) { score += WEIGHTS[i]; discs++; } else if (v === o) { score -= WEIGHTS[i]; discs--; } else empty++;
      }
      // Once a corner is taken, the squares beside it are no longer traps.
      for (let k = 0; k < 4; k++) {
        const [corner, x, c1, c2] = CORNERS[k];
        const owner = b[corner];
        if (!owner) continue;
        const sign = owner === p ? 1 : -1;
        [x, c1, c2].forEach((sq) => {
          if (b[sq] === p) score -= WEIGHTS[sq]; else if (b[sq] === o) score += WEIGHTS[sq];
          if (b[sq] === owner) score += 12 * sign;
        });
      }
      score += 10 * (mobility(b, p) - mobility(b, o));
      if (empty < 14) score += discs * (14 - empty);
      return score;
    };

    const TIMEOUT = {};
    let deadline = 0;
    let nodes = 0;

    // exact = play to the end and score by final disc difference.
    const negamax = (b, p, depth, alpha, beta, passed, exact) => {
      if (deadline && (++nodes & 1023) === 0 && Date.now() > deadline) throw TIMEOUT;
      if (!exact && depth <= 0) return evaluate(b, p);
      let best = -Infinity;
      for (let a = 0; a < SIZE; a++) {
        const pos = ORDER[a];
        if (b[pos]) continue;
        const f = flips(b, pos, p);
        if (!f.length) continue;
        b[pos] = p;
        for (let j = 0; j < f.length; j++) b[f[j]] = p;
        const v = -negamax(b, 3 - p, depth - 1, -beta, -alpha, false, exact);
        unplay(b, pos, p, f);
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) return best;
      }
      if (best > -Infinity) return best;
      if (passed) { // neither side can move: the game is over
        const n = count(b);
        return (n[p] - n[3 - p]) * FINAL;
      }
      return -negamax(b, 3 - p, depth, -beta, -alpha, true, exact);
    };

    const searchRoot = (b, p, moves, depth, exact) => {
      let best = -Infinity;
      let move = moves[0];
      for (let a = 0; a < moves.length; a++) {
        const pos = moves[a];
        const f = play(b, pos, p);
        const v = -negamax(b, 3 - p, depth - 1, -Infinity, -best, false, exact);
        unplay(b, pos, p, f);
        if (v > best) { best = v; move = pos; }
      }
      return { move, score: best };
    };

    // level: 'easy' | 'normal' | 'hard'. Returns a legal square, or -1 if p must pass.
    const chooseMove = (b, p, level, rnd = Math.random) => {
      let moves = legalMoves(b, p);
      if (!moves.length) return -1;
      if (moves.length === 1) return moves[0];
      moves.sort((x, y) => WEIGHTS[y] - WEIGHTS[x]);
      const empty = count(b)[0];
      deadline = 0;
      if (level === 'easy') {
        if (rnd() < 0.4) return moves[Math.floor(rnd() * moves.length)];
        return searchRoot(b, p, moves, 1, false).move;
      }
      if (level === 'normal') {
        return empty <= 6 ? searchRoot(b, p, moves, 64, true).move : searchRoot(b, p, moves, 3, false).move;
      }
      // Hard: look deeper each pass while there is time, best move so far first.
      let result = searchRoot(b, p, moves, 4, false);
      const start = Date.now();
      const front = (m) => { moves = [m].concat(moves.filter((x) => x !== m)); };
      const snapshot = b.slice();
      try {
        deadline = start + 500;
        nodes = 0;
        for (let depth = 5; depth <= 10 && depth < empty && empty > 10; depth++) {
          front(result.move);
          result = searchRoot(b, p, moves, depth, false);
          if (Date.now() - start > 150) break;
        }
        if (empty <= 12) {
          // Endgame: solve it outright. Ten empties always finishes; eleven or twelve only if time allows.
          front(result.move);
          deadline = empty <= 10 ? 0 : start + 900;
          result = searchRoot(b, p, moves, 64, true);
        }
      } catch (err) {
        if (err !== TIMEOUT) throw err;
        b.set(snapshot); // the search was cut off part-way down a line
      }
      deadline = 0;
      return result.move;
    };

    return { N, SIZE, create, flips, legalMoves, hasMove, play, count, chooseMove, evaluate };
  })();

  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Logic;
    return;
  }

  const { N, SIZE } = Logic;

  Duo.init({
    id: 'reversi',
    title: 'Reversi',
    accent: '#1f7a5a',
    accentDark: '#3cc79c',
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    firstMove: true,
    help: '<p>Place a disc so that one or more of your opponent’s discs are trapped in a straight line between the new disc and another of yours. Every trapped disc flips to your colour.</p>' +
      '<ul><li>You must flip at least one disc. Faint dots show where you can play.</li>' +
      '<li>If you have no move, your turn is passed automatically.</li>' +
      '<li>The game ends when neither player can move. Most discs wins.</li>' +
      '<li>Tap or click a square, or move with the arrow keys and press <kbd>Enter</kbd>.</li></ul>',
    start(ctx) {
      const el = ctx.el;
      const b = Logic.create();
      // Either side may open: with seat 2 first the start is just the mirror image, so the
      // board and colours stay as they are. prompt() below starts the computer if it moves first.
      let turn = ctx.first;
      let locked = true;
      let over = false;
      let last = -1;

      const board = el('div', 'reversi-board');
      const cells = [];
      const what = ['empty', ctx.names[0], ctx.names[1]];
      const describe = (i) => {
        const name = 'abcdefgh'[i % N] + (Math.floor(i / N) + 1);
        cells[i].setAttribute('aria-label', name + ', ' + what[b[i]] + (cells[i].classList.contains('reversi-hint') ? ', playable' : ''));
      };
      for (let i = 0; i < SIZE; i++) {
        const c = el('button', 'reversi-cell');
        c.type = 'button';
        c.addEventListener('click', () => { if (!locked) move(i); });
        cells.push(c);
        board.append(c);
      }
      ctx.stage.append(board);

      const disc = (i, cls, delay) => {
        const d = el('i', 'reversi-disc reversi-p' + (b[i] - 1) + (cls ? ' ' + cls : ''));
        if (delay) d.style.animationDelay = delay + 'ms';
        cells[i].replaceChildren(d);
      };
      for (let i = 0; i < SIZE; i++) if (b[i]) disc(i);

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

      const paint = () => {
        const n = Logic.count(b);
        ctx.setScore(0, n[1]);
        ctx.setScore(1, n[2]);
        const hints = locked || over ? [] : Logic.legalMoves(b, turn + 1);
        for (let i = 0; i < SIZE; i++) {
          cells[i].classList.toggle('reversi-hint', hints.includes(i));
          cells[i].classList.toggle('reversi-last', i === last);
          describe(i);
        }
        return n;
      };

      const prompt = (note) => {
        ctx.setTurn(turn);
        locked = ctx.isCpu(turn);
        paint();
        const base = ctx.cpu ? (turn === 0 ? 'Your turn.' : 'Computer is thinking…') : ctx.names[turn] + "'s turn.";
        ctx.setStatus(note ? note + ' ' + base : base);
        if (locked) {
          // A little longer after a pass so the message can be read.
          ctx.after(note ? 1300 : 650, () => {
            const pos = Logic.chooseMove(b, 2, ctx.opt.level);
            if (pos >= 0) move(pos);
          });
        }
      };

      const finish = () => {
        over = true;
        locked = true;
        const n = paint();
        const winner = n[1] === n[2] ? null : n[1] > n[2] ? 0 : 1;
        const tally = Math.max(n[1], n[2]) + '–' + Math.min(n[1], n[2]);
        ctx.setStatus('No moves left for either side.');
        ctx.end({
          winner,
          text: winner == null ? "It's a draw, " + tally + '.' : ctx.names[winner] + (ctx.names[winner] === 'You' ? ' win ' : ' wins ') + tally + '.',
        });
      };

      function move(pos) {
        if (over) return;
        const p = turn;
        const flipped = Logic.play(b, pos, p + 1);
        if (!flipped.length) return;
        last = pos;
        disc(pos, 'reversi-pop');
        // Discs turn over in a ripple outwards from the new one.
        flipped.forEach((i) => {
          const dist = Math.max(Math.abs((i % N) - (pos % N)), Math.abs(Math.floor(i / N) - Math.floor(pos / N)));
          disc(i, 'reversi-flip', 70 * dist);
        });
        const o = 1 - p;
        if (Logic.hasMove(b, o + 1)) {
          turn = o;
          prompt();
        } else if (Logic.hasMove(b, p + 1)) {
          // The opponent is stuck: say so and let the same player go again.
          let note;
          if (ctx.cpu) note = o === 0 ? 'You have no move, so your turn is passed.' : 'Computer has no move and passes.';
          else note = ctx.names[o] + ' has no move and passes.';
          prompt(note);
        } else {
          locked = true;
          paint();
          ctx.after(500, finish);
        }
      }

      prompt();
    },
  });
})();
