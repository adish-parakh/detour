(() => {
  'use strict';

  // =====================================================================
  // Rules + engine (English draughts). No DOM in here, so node can test it.
  // Squares are 0..63, row 0 at the top. Player 0 starts at the bottom and moves up,
  // player 1 starts at the top and moves down.
  // A piece is (side + 1), plus 4 for a king; 0 is empty.
  // =====================================================================
  const KING = 4;
  const QUIET_LIMIT = 80; // 40 moves by each side with no capture and no man move is a draw
  const sideOf = (p) => (p & 3) - 1;
  const crownRow = (side) => (side === 0 ? 0 : 7);

  function newState() {
    const b = new Int8Array(64);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (!((r + c) & 1)) continue;
        if (r < 3) b[r * 8 + c] = 2;
        else if (r > 4) b[r * 8 + c] = 1;
      }
    }
    return { b, turn: 0, quiet: 0 };
  }

  // Every way the piece on `sq` can finish a chain of jumps. The board is edited while
  // exploring, so a piece can't be jumped twice and the start square counts as empty.
  function jumpsFrom(b, from, sq, p, path, caps, out) {
    const side = sideOf(p);
    const r = sq >> 3, c = sq & 7;
    let found = false;
    for (let dr = -1; dr <= 1; dr += 2) {
      if (!(p & KING) && dr !== (side === 0 ? -1 : 1)) continue;
      for (let dc = -1; dc <= 1; dc += 2) {
        const lr = r + 2 * dr, lc = c + 2 * dc;
        if (lr < 0 || lr > 7 || lc < 0 || lc > 7) continue;
        const mid = (r + dr) * 8 + c + dc, land = lr * 8 + lc;
        const taken = b[mid];
        if (!taken || sideOf(taken) === side || b[land]) continue;
        found = true;
        const crowned = !(p & KING) && lr === crownRow(side);
        b[sq] = 0; b[mid] = 0; b[land] = p;
        path.push(land); caps.push(mid);
        // A man that reaches the far row is crowned and stops there.
        if (crowned) out.push({ from, path: path.slice(), caps: caps.slice() });
        else jumpsFrom(b, from, land, p, path, caps, out);
        path.pop(); caps.pop();
        b[land] = 0; b[mid] = taken; b[sq] = p;
      }
    }
    if (!found && path.length) out.push({ from, path: path.slice(), caps: caps.slice() });
  }

  // All legal turns for the side to move: { from, path: [landing squares], caps: [jumped squares] }.
  // If any capture exists, only captures are returned.
  function legalMoves(s) {
    const b = s.b, out = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (p && sideOf(p) === s.turn) jumpsFrom(b, sq, sq, p, [], [], out);
    }
    if (out.length) return out;
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (!p || sideOf(p) !== s.turn) continue;
      const r = sq >> 3, c = sq & 7;
      for (let dr = -1; dr <= 1; dr += 2) {
        if (!(p & KING) && dr !== (s.turn === 0 ? -1 : 1)) continue;
        for (let dc = -1; dc <= 1; dc += 2) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7 || b[nr * 8 + nc]) continue;
          out.push({ from: sq, path: [nr * 8 + nc], caps: [] });
        }
      }
    }
    return out;
  }

  // Plays a whole turn and returns what is needed to take it back.
  function make(s, mv) {
    const b = s.b;
    const p = b[mv.from];
    const dest = mv.path[mv.path.length - 1];
    const taken = mv.caps.map((sq) => b[sq]);
    const undo = { p, taken, quiet: s.quiet };
    b[mv.from] = 0;
    for (let i = 0; i < mv.caps.length; i++) b[mv.caps[i]] = 0;
    b[dest] = !(p & KING) && (dest >> 3) === crownRow(s.turn) ? p | KING : p;
    s.quiet = mv.caps.length || !(p & KING) ? 0 : s.quiet + 1;
    s.turn ^= 1;
    return undo;
  }

  function unmake(s, mv, undo) {
    const b = s.b;
    s.turn ^= 1;
    s.quiet = undo.quiet;
    b[mv.path[mv.path.length - 1]] = 0;
    b[mv.from] = undo.p;
    for (let i = 0; i < mv.caps.length; i++) b[mv.caps[i]] = undo.taken[i];
  }

  // null while the game goes on, else { winner } (null for a draw).
  function outcome(s, moves) {
    const list = moves || legalMoves(s);
    if (!list.length) return { winner: s.turn ^ 1, type: 'blocked' }; // no pieces left or nothing can move
    if (s.quiet >= QUIET_LIMIT) return { winner: null, type: 'quiet' };
    return null;
  }

  // ---------- computer player ----------
  const WIN = 100000;

  // Material, kings, advancement and a guarded back row, from the side to move's point of view.
  function evaluate(s) {
    const b = s.b;
    const score = [0, 0], count = [0, 0], men = [0, 0];
    for (let sq = 0; sq < 64; sq++) {
      const p = b[sq];
      if (!p) continue;
      const side = sideOf(p), r = sq >> 3, c = sq & 7;
      count[side]++;
      if (p & KING) {
        // Kings are strongest in the middle and weakest stuck on the rim.
        score[side] += 165 - 3 * (Math.abs(2 * r - 7) + Math.abs(2 * c - 7) >> 1);
      } else {
        men[side]++;
        const adv = side === 0 ? 7 - r : r;
        score[side] += 100 + adv * 4;
        if (adv === 0) score[side] += 9; // a man at home stops the opponent crowning there
        if (c > 1 && c < 6) score[side] += 2;
      }
    }
    // The back row only matters while the opponent still has men to crown.
    for (let side = 0; side < 2; side++) {
      if (men[side ^ 1]) continue;
      const home = side === 0 ? 7 : 0;
      for (let c = 0; c < 8; c++) { const p = b[home * 8 + c]; if (p && !(p & KING) && sideOf(p) === side) score[side] -= 9; }
    }
    let v = score[0] - score[1];
    // When ahead, swapping pieces off makes the lead count for more.
    v += (count[0] - count[1]) * (24 - count[0] - count[1]) * 3;
    return s.turn === 0 ? v : -v;
  }

  const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  let nodes = 0, deadline = 0, stop = false;

  function search(s, depth, alpha, beta, sply) {
    if ((++nodes & 511) === 0 && now() > deadline) stop = true;
    if (stop) return 0;
    const moves = legalMoves(s);
    if (!moves.length) return -WIN + sply;
    if (s.quiet >= QUIET_LIMIT) return 0;
    // Never judge a position in the middle of an exchange: keep going while a capture is forced.
    if (depth <= 0 && (!moves[0].caps.length || sply > 40)) return evaluate(s);
    if (moves.length > 1 && moves[0].caps.length) moves.sort((a, b) => b.caps.length - a.caps.length);
    let best = -WIN * 2;
    for (let i = 0; i < moves.length; i++) {
      const u = make(s, moves[i]);
      const v = -search(s, depth - 1, -beta, -alpha, sply + 1);
      unmake(s, moves[i], u);
      if (stop) return 0;
      if (v > best) {
        best = v;
        if (v > alpha) { alpha = v; if (v >= beta) break; }
      }
    }
    return best;
  }

  const LEVELS = {
    easy: { depth: 2, ms: 300, noise: 12 },
    normal: { depth: 8, ms: 700, noise: 0 },
    hard: { depth: 14, ms: 1400, noise: 0 },
  };

  // Best turn for the side to move (null if there is none). cfg: a level name or { depth, ms, noise }.
  function think(s, cfg) {
    const c = typeof cfg === 'string' ? LEVELS[cfg] || LEVELS.normal : cfg;
    const root = legalMoves(s);
    if (!root.length) return null;
    if (root.length === 1) return root[0];
    for (let i = root.length - 1; i > 0; i--) { // shuffle so equal moves vary from game to game
      const j = Math.floor(Math.random() * (i + 1));
      const m = root[i]; root[i] = root[j]; root[j] = m;
    }
    const start = now();
    nodes = 0; stop = false; deadline = start + c.ms;
    let best = root[0];
    for (let d = 1; d <= c.depth; d++) {
      let alpha = -WIN * 2, bestD = null, bestScore = -WIN * 2;
      const got = [];
      for (let i = 0; i < root.length; i++) {
        const u = make(s, root[i]);
        // With noise every move needs its true score, so the window stays wide open.
        const v = -search(s, d - 1, -WIN * 2, c.noise ? WIN * 2 : -alpha, 1);
        unmake(s, root[i], u);
        if (stop) break;
        got.push([root[i], v]);
        if (v > bestScore) { bestScore = v; bestD = root[i]; }
        if (v > alpha) alpha = v;
      }
      // An unfinished pass is still usable: last pass's best move was searched first.
      if (bestD) {
        best = bestD;
        root.splice(root.indexOf(bestD), 1);
        root.unshift(bestD);
      }
      if (stop) break;
      if (c.noise) {
        const near = got.filter((g) => g[1] >= bestScore - c.noise);
        best = near[Math.floor(Math.random() * near.length)][0];
      }
      if (bestScore > WIN - 100 || bestScore < -WIN + 100) break;
      if (now() - start > c.ms * 0.5) break;
    }
    return best;
  }

  const Rules = { KING, QUIET_LIMIT, sideOf, newState, legalMoves, make, unmake, outcome, evaluate, think };

  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = Rules;
    return;
  }

  // =====================================================================
  // Interface
  // =====================================================================
  const el = Duo.el;
  const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17.5 2.5 7.5l5.5 4 4-6.5 4 6.5 5.5-4-1.5 10z"/><rect x="4" y="18.6" width="16" height="2.2" rx="1"/></svg>';

  Duo.init({
    id: 'checkers',
    title: 'Checkers',
    accent: '#b8433a',
    accentDark: '#f0796d',
    players: ['Player 1', 'Player 2'],
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    firstMove: true,
    help: '<p>Take all of your opponent’s pieces, or leave them with no move. The player at the bottom moves first, unless you let the computer start.</p>' +
      '<ul><li>Tap one of your pieces, then tap a highlighted square to move it there.</li>' +
      '<li>Men move one square diagonally forward. A man that reaches the far row is crowned a king and its turn ends; kings move one square in any diagonal direction.</li>' +
      '<li>Capture by jumping over a neighbouring enemy piece onto the empty square behind it. <b>Captures are compulsory</b> — ' +
      'pieces that must capture are ringed — and if the same piece can jump again it has to keep going.</li>' +
      '<li>It is a draw after 40 moves each with no capture and no man moved.</li>' +
      '<li>Keyboard: <kbd>Tab</kbd> to the board, arrow keys to move around, <kbd>Enter</kbd> to select, <kbd>Esc</kbd> to cancel.</li></ul>',

    start(ctx) {
      const s = newState();
      // The start position is the same turned round, so the top side can simply open; the
      // board stays the right way up. next() below starts the computer if it moves first.
      s.turn = ctx.first;
      let moves = legalMoves(s);
      let sel = -1;        // square the chosen piece started on, or -1
      let prefix = [];     // landings tapped so far in a multi-jump
      let busy = false;    // the computer is thinking or its move is being shown
      let lastPath = [];   // squares of the previous turn, for the highlight
      let nudge = false;   // show "you must capture" once after a wrong tap

      const boardEl = el('div', 'checkers-board');
      boardEl.setAttribute('role', 'group');
      boardEl.setAttribute('aria-label', 'Checkers board');
      const cells = [];
      for (let i = 0; i < 64; i++) {
        const dark = ((i >> 3) + i) & 1;
        const c = el(dark ? 'button' : 'div', 'checkers-sq' + (dark ? ' dark' : ''));
        if (dark) {
          c.type = 'button';
          c.addEventListener('click', () => tap(i));
        }
        cells.push(c);
        boardEl.append(c);
      }
      ctx.stage.append(boardEl);

      // Arrow keys walk the focus over the dark squares only.
      boardEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { if (sel >= 0 && !prefix.length) { sel = -1; render(); } return; }
        const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
        const i = cells.indexOf(document.activeElement);
        if (!step || i < 0) return;
        e.preventDefault();
        let r = i >> 3, c = i & 7;
        if (step[1]) c += 2 * step[1]; // next dark square along the row
        else {
          // Up and down zigzag onto one of the two dark squares in the next row.
          r += step[0];
          const d = r & 1 ? 1 : -1;
          c = c + d >= 0 && c + d <= 7 ? c + d : c - d;
        }
        if (r >= 0 && r < 8 && c >= 0 && c < 8) cells[r * 8 + c].focus();
      });

      // Turns that agree with what has been tapped so far.
      const matching = () => moves.filter((m) => m.from === sel && prefix.every((sq, k) => m.path[k] === sq));

      // The board as it looks part-way through a turn (first `steps` hops of `mv` played).
      function partial(mv, steps) {
        const b = s.b.slice();
        if (!mv || !steps) return b;
        const p = b[mv.from];
        b[mv.from] = 0;
        for (let k = 0; k < steps && k < mv.caps.length; k++) b[mv.caps[k]] = 0;
        b[mv.path[steps - 1]] = p;
        return b;
      }

      function render(showMove, showSteps) {
        const going = showMove || (prefix.length ? matching()[0] : null);
        const steps = showMove ? showSteps : prefix.length;
        const b = partial(going, steps);
        const human = !busy && !ctx.over && !ctx.isCpu(s.turn);
        const forced = moves.length > 0 && moves[0].caps.length > 0;
        const movable = new Set(human ? moves.map((m) => m.from) : []);
        const targets = new Set(human && sel >= 0 ? matching().map((m) => m.path[prefix.length]) : []);
        const at = going && steps ? going.path[steps - 1] : sel;
        const trail = new Set(showMove ? [showMove.from].concat(showMove.path.slice(0, showSteps)) : going ? [going.from].concat(prefix) : lastPath);
        const count = [0, 0];
        for (let i = 0; i < 64; i++) {
          if (!(((i >> 3) + i) & 1)) continue;
          const c = cells[i];
          const p = b[i];
          let cls = 'checkers-sq dark';
          if (trail.has(i)) cls += ' last';
          if (targets.has(i)) cls += ' target';
          c.className = cls;
          c.textContent = '';
          let label = 'Row ' + ((i >> 3) + 1) + ', column ' + ((i & 7) + 1);
          if (p) {
            const side = sideOf(p);
            count[side]++;
            const pc = el('span', 'checkers-pc p' + side + (p & KING ? ' king' : ''));
            if (p & KING) pc.innerHTML = CROWN;
            // Mid-jump only the moving piece is live; otherwise ring the pieces that are obliged to capture.
            if (human && i === at) pc.classList.add('sel');
            else if (human && forced && !prefix.length && movable.has(i)) pc.classList.add('must');
            c.append(pc);
            label += ', ' + ctx.names[side] + (p & KING ? ' king' : ' man');
          }
          if (targets.has(i)) label += ', can move here';
          c.setAttribute('aria-label', label);
        }
        ctx.setScore(0, count[0]);
        ctx.setScore(1, count[1]);
      }

      function status() {
        const forced = moves.length > 0 && moves[0].caps.length > 0;
        const who = ctx.cpu ? 'Your move' : ctx.names[s.turn] + ' to move';
        if (prefix.length) ctx.setStatus('Keep jumping with the same piece.');
        else if (nudge) ctx.setStatus((ctx.cpu ? 'You' : ctx.names[s.turn]) + ' must capture with a ringed piece.');
        else ctx.setStatus(who + (forced ? ' — a capture is compulsory.' : ''));
      }

      function tap(i) {
        if (ctx.over || busy || ctx.isCpu(s.turn)) return;
        nudge = false;
        if (sel >= 0) {
          const next = matching().filter((m) => m.path[prefix.length] === i);
          if (next.length) {
            prefix.push(i);
            const done = next.find((m) => m.path.length === prefix.length);
            if (done) { commit(done); return; }
            render();
            status();
            return;
          }
        }
        if (prefix.length) return; // a started multi-jump has to be finished
        const p = s.b[i];
        if (p && sideOf(p) === s.turn) {
          if (moves.some((m) => m.from === i)) sel = sel === i ? -1 : i;
          else { sel = -1; nudge = moves.length > 0 && moves[0].caps.length > 0; }
        } else sel = -1;
        render();
        status();
      }

      function commit(mv) {
        make(s, mv);
        lastPath = [mv.from].concat(mv.path);
        sel = -1;
        prefix = [];
        next();
      }

      // Called after every turn: repaint, then end the game, ask the computer or wait for a tap.
      function next() {
        moves = legalMoves(s);
        const result = outcome(s, moves);
        if (result) {
          ctx.setTurn(null);
          let text;
          if (result.winner == null) text = 'Draw — 40 moves each without a capture or a man move.';
          else {
            const left = s.b.some((p) => p && sideOf(p) === s.turn);
            const how = left ? 'No moves left — ' : 'All pieces taken — ';
            text = how + (ctx.cpu ? (result.winner === 0 ? 'you win!' : 'the computer wins.') : ctx.names[result.winner] + ' wins!');
          }
          ctx.setStatus(result.winner == null ? 'Draw.' : 'Game over.');
          ctx.end({ winner: result.winner, text });
          render();
          return;
        }
        ctx.setTurn(s.turn);
        if (ctx.isCpu(s.turn)) {
          busy = true;
          render();
          ctx.setStatus('Computer is thinking…');
          cpuTurn();
        } else {
          render();
          status();
        }
      }

      async function cpuTurn() {
        // The search blocks the page while it runs, so let "thinking…" paint first.
        await ctx.wait(450);
        if (!ctx.alive) return;
        const mv = think(s, ctx.opt.level);
        // Show a multi-jump one hop at a time so it can be followed.
        for (let k = 1; k < mv.path.length; k++) {
          render(mv, k);
          await ctx.wait(320);
          if (!ctx.alive) return;
        }
        busy = false;
        commit(mv);
      }

      next();
    },
  });
})();
