(() => {
  'use strict';

  // ---------- rules and computer player (no DOM in here, so node can test it) ----------
  // Board: 0-5 player 0's pits, 6 their store, 7-12 player 1's pits, 13 their store.
  // Sowing runs upwards through the indices, which is counter-clockwise on the table.

  const STORE = [6, 13];
  const side = (b, p) => { let n = 0; for (let i = p * 7; i < p * 7 + 6; i++) n += b[i]; return n; };

  // Sow one pit on board b for player p (changes b). Reports what happened step by step.
  function sow(b, p, pit) {
    const store = STORE[p];
    const skip = STORE[1 - p];
    let n = b[pit];
    b[pit] = 0;
    const path = [];
    let i = pit;
    while (n) {
      i = (i + 1) % 14;
      if (i === skip) continue;
      b[i]++;
      n--;
      path.push(i);
    }
    let capture = null;
    const mine = i >= p * 7 && i < p * 7 + 6;
    if (mine && b[i] === 1 && b[12 - i] > 0) {
      const got = b[12 - i] + 1;
      b[12 - i] = 0;
      b[i] = 0;
      b[store] += got;
      capture = { pit: i, opp: 12 - i, got };
    }
    const again = i === store;
    const s0 = side(b, 0);
    const s1 = side(b, 1);
    let sweep = null;
    const over = !s0 || !s1;
    if (over) {
      if (s0 || s1) sweep = { player: s0 ? 0 : 1, got: s0 + s1 };
      b[6] += s0;
      b[13] += s1;
      for (let k = 0; k < 6; k++) b[k] = b[k + 7] = 0;
    }
    return { path, capture, again, sweep, over };
  }

  const DEPTH = { easy: 2, normal: 5, hard: 9 };

  // Alpha-beta from `me`'s point of view. A move that earns an extra turn keeps the same mover.
  function search(b, p, me, depth, alpha, beta) {
    if (depth === 0) return (b[STORE[me]] - b[STORE[1 - me]]) * 4 + side(b, me) - side(b, 1 - me);
    const max = p === me;
    let best = max ? -Infinity : Infinity;
    // Pits nearest the store first: they are the likeliest extra turns, which prunes well.
    for (let k = 5; k >= 0; k--) {
      const pit = p * 7 + k;
      if (!b[pit]) continue;
      const nb = b.slice();
      const r = sow(nb, p, pit);
      const v = r.over
        ? (nb[STORE[me]] - nb[STORE[1 - me]]) * 100
        : search(nb, r.again ? p : 1 - p, me, depth - 1, alpha, beta);
      if (max) {
        if (v > best) best = v;
        if (best > alpha) alpha = best;
      } else {
        if (v < best) best = v;
        if (best < beta) beta = best;
      }
      if (alpha >= beta) break;
    }
    return best;
  }

  const Rules = {
    create() {
      return { b: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], turn: 0, over: false };
    },
    legal(s) {
      const out = [];
      if (s.over) return out;
      for (let i = s.turn * 7; i < s.turn * 7 + 6; i++) if (s.b[i]) out.push(i);
      return out;
    },
    // Play a pit for the player to move; returns the steps for the page to animate.
    play(s, pit) {
      const r = sow(s.b, s.turn, pit);
      if (r.over) s.over = true;
      else if (!r.again) s.turn = 1 - s.turn;
      return r;
    },
    choose(s, level, rnd = Math.random) {
      const moves = Rules.legal(s);
      if (level === 'easy' && rnd() < 0.3) return moves[Math.floor(rnd() * moves.length)];
      const me = s.turn;
      let best = -Infinity;
      let picks = [];
      for (const pit of moves) {
        const nb = s.b.slice();
        const r = sow(nb, me, pit);
        const v = r.over
          ? (nb[STORE[me]] - nb[STORE[1 - me]]) * 100
          : search(nb, r.again ? me : 1 - me, me, DEPTH[level] - 1, -Infinity, Infinity);
        if (v > best) { best = v; picks = [pit]; } else if (v === best) picks.push(pit);
      }
      return picks[Math.floor(rnd() * picks.length)];
    },
  };

  if (typeof module === 'object' && module.exports) { module.exports = Rules; return; }

  // ---------- page ----------

  Duo.init({
    id: 'mancala', title: 'Mancala',
    firstMove: true,
    accent: '#9a5b2c', accentDark: '#d9a066',
    players: ['Pink', 'Blue'],
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    help: '<p>Each side has six pits of four seeds and a store. Pink (or you, against the computer) owns the bottom row '
      + 'and the store it leads to; the other player owns the top row.</p><ul>'
      + '<li>Tap one of your pits to pick up its seeds and sow them one by one, counter-clockwise, into the following pits '
      + 'and your own store (never your opponent\'s store).</li>'
      + '<li>Last seed in <strong>your store</strong>: take another turn.</li>'
      + '<li>Last seed in an <strong>empty pit on your side</strong>, with seeds in the pit opposite: capture that seed and all the seeds opposite.</li>'
      + '<li>When one row is empty the other player banks whatever is left in theirs. Most seeds wins.</li></ul>',

    start(ctx) {
      const el = ctx.el;
      const s = Rules.create();
      s.turn = ctx.first; // rows and stores stay with their seats; only who sows first changes
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const board = el('div', 'mc-board');
      const cells = [];
      let busy = false;

      // Top row first so tabbing runs left to right, top to bottom.
      [13, 12, 11, 10, 9, 8, 7, 0, 1, 2, 3, 4, 5, 6].forEach((i) => {
        const isStore = i === 6 || i === 13;
        const p = i < 7 ? 0 : 1;
        const c = el(isStore ? 'div' : 'button', (isStore ? 'mc-store p' : 'mc-pit p') + p);
        if (!isStore) {
          c.type = 'button';
          c.addEventListener('click', () => { if (!busy && !ctx.over && !ctx.isCpu(s.turn) && Rules.legal(s).includes(i)) go(i); });
        }
        c.style.gridArea = isStore ? 's' + p : 'a' + i;
        const seeds = el('span', 'mc-seeds');
        const num = el('span', 'mc-n', '0');
        c.append(seeds, num);
        board.append(c);
        cells[i] = { c, seeds, num, isStore, p };
      });
      ctx.stage.append(board);

      function paint(b, hot) {
        const legal = busy || ctx.isCpu(s.turn) ? [] : Rules.legal(s);
        cells.forEach((cell, i) => {
          const n = b[i];
          cell.num.textContent = n;
          const want = Math.min(n, cell.isStore ? 36 : 12); // beyond that the number does the talking
          while (cell.seeds.children.length > want) cell.seeds.lastChild.remove();
          while (cell.seeds.children.length < want) cell.seeds.append(el('i'));
          cell.c.classList.toggle('mc-hot', i === hot);
          const who = ctx.names[cell.p] === 'You' ? 'Your' : ctx.names[cell.p] + "'s";
          if (cell.isStore) {
            cell.c.setAttribute('aria-label', `${who} store: ${n} seeds`);
          } else {
            const can = legal.includes(i);
            cell.c.disabled = !can;
            cell.c.classList.toggle('can', can);
            cell.c.setAttribute('aria-label', `${who} pit ${(i % 7) + 1}: ${n} seeds`);
          }
        });
        ctx.setScore(0, b[6]);
        ctx.setScore(1, b[13]);
      }

      const turnText = () => (ctx.isCpu(s.turn) ? 'Computer is thinking…' : ctx.names[s.turn] === 'You' ? 'Your turn — pick a pit.' : ctx.names[s.turn] + "'s turn — pick a pit.");
      const subj = (p) => ctx.names[p];

      async function go(pit) {
        const who = s.turn;
        const shown = s.b.slice();
        busy = true;
        const r = Rules.play(s, pit);
        if (!calm) {
          // Replay the move on a copy of the old board, one seed at a time.
          shown[pit] = 0;
          paint(shown, pit);
          await ctx.wait(220);
          if (!ctx.alive) return;
          const step = Math.max(90, Math.min(170, 1800 / r.path.length));
          for (const i of r.path) {
            shown[i]++;
            paint(shown, i);
            await ctx.wait(step);
            if (!ctx.alive) return;
          }
          if (r.capture) {
            ctx.setStatus(`${subj(who)} captured ${r.capture.got} seeds!`);
            await ctx.wait(450);
            if (!ctx.alive) return;
            shown[r.capture.pit] = 0;
            shown[r.capture.opp] = 0;
            shown[who ? 13 : 6] += r.capture.got;
            paint(shown, who ? 13 : 6);
            await ctx.wait(450);
            if (!ctx.alive) return;
          }
          if (r.sweep) {
            ctx.setStatus(`${subj(r.sweep.player)} bank${subj(r.sweep.player) === 'You' ? '' : 's'} the last ${r.sweep.got} seeds.`);
            await ctx.wait(700);
            if (!ctx.alive) return;
          }
        }
        busy = false;
        paint(s.b, -1);
        if (s.over) {
          ctx.setTurn(null);
          ctx.setStatus('');
          const a = s.b[6];
          const b = s.b[13];
          ctx.end({ winner: a === b ? null : a > b ? 0 : 1 });
          return;
        }
        ctx.setTurn(s.turn);
        const note = r.again ? (ctx.isCpu(who) ? 'Computer goes again…' : 'Last seed in the store — go again!')
          : (r.capture && calm ? `${subj(who)} captured ${r.capture.got} seeds. ` : '') + turnText();
        ctx.setStatus(note);
        if (ctx.isCpu(s.turn)) ctx.after(650, () => go(Rules.choose(s, ctx.opt.level)));
      }

      ctx.setTurn(s.turn);
      ctx.setStatus(turnText());
      paint(s.b, -1);
      if (ctx.isCpu(s.turn)) ctx.after(650, () => go(Rules.choose(s, ctx.opt.level))); // the computer was given the first move
    },
  });
})();
