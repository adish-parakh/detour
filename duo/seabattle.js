(() => {
  'use strict';

  // ---------- rules and computer player (no DOM in here, so node can test it) ----------
  // A board holds one fleet and the shots fired at it: 0 untouched, 1 miss, 2 hit, 3 part of a sunk ship.

  const N = 10;
  const FLEET = [5, 4, 3, 3, 2];
  const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

  const Rules = {
    N, FLEET,

    board() {
      return { at: new Int8Array(N * N).fill(-1), ships: FLEET.map(() => null), shots: new Uint8Array(N * N) };
    },

    // Cells a ship would cover, or null if it would stick out of the grid.
    cells(len, r, c, horiz) {
      if (r < 0 || c < 0 || (horiz ? c + len > N || r >= N : r + len > N || c >= N)) return null;
      const out = [];
      for (let k = 0; k < len; k++) out.push(horiz ? r * N + c + k : (r + k) * N + c);
      return out;
    },

    canPlace(bd, len, r, c, horiz) {
      const cs = Rules.cells(len, r, c, horiz);
      return !!cs && cs.every((i) => bd.at[i] < 0); // ships may touch, never overlap
    },

    // Put fleet ship number k on the board. False if it does not fit there.
    place(bd, k, r, c, horiz) {
      if (bd.ships[k] || !Rules.canPlace(bd, FLEET[k], r, c, horiz)) return false;
      const cells = Rules.cells(FLEET[k], r, c, horiz);
      cells.forEach((i) => { bd.at[i] = k; });
      bd.ships[k] = { len: FLEET[k], cells, horiz, hits: 0, sunk: false };
      return true;
    },

    remove(bd, k) {
      if (!bd.ships[k]) return;
      bd.ships[k].cells.forEach((i) => { bd.at[i] = -1; });
      bd.ships[k] = null;
    },

    ready: (bd) => bd.ships.every(Boolean),
    afloat: (bd) => bd.ships.filter((s) => s && !s.sunk).length,

    randomFleet(rnd = Math.random) {
      const bd = Rules.board();
      FLEET.forEach((len, k) => {
        while (!Rules.place(bd, k, Math.floor(rnd() * N), Math.floor(rnd() * N), rnd() < 0.5)) { /* try another spot */ }
      });
      return bd;
    },

    // Fire at a cell. Null if that cell was already shot at.
    shoot(bd, i) {
      if (bd.shots[i]) return null;
      const k = bd.at[i];
      if (k < 0) {
        bd.shots[i] = 1;
        return { hit: false, sunk: null, won: false };
      }
      const ship = bd.ships[k];
      ship.hits++;
      bd.shots[i] = 2;
      let sunk = null;
      if (ship.hits === ship.len) {
        ship.sunk = true;
        ship.cells.forEach((c) => { bd.shots[c] = 3; });
        sunk = ship;
      }
      return { hit: true, sunk, won: bd.ships.every((s) => s.sunk) };
    },

    // What the shooter is allowed to know about a board.
    view: (bd) => ({ shots: bd.shots, left: bd.ships.filter((s) => !s.sunk).map((s) => s.len) }),

    aiShot(view, level, rnd = Math.random) {
      const { shots, left } = view;
      const unknown = [];
      const hits = [];
      for (let i = 0; i < N * N; i++) {
        if (shots[i] === 0) unknown.push(i);
        else if (shots[i] === 2) hits.push(i);
      }
      if (level === 'hard') return densest(shots, left, hits, unknown, rnd);
      // Target mode: finish off a ship that has been hit. Easy sometimes loses the thread.
      if (hits.length && !(level === 'easy' && rnd() < 0.35)) {
        const t = targets(shots, hits);
        if (t.length) return pick(t, rnd);
      }
      if (level === 'easy') return pick(unknown, rnd);
      // Hunt mode: every ship covers a cell of each colour of a chessboard, so one colour is enough.
      const even = unknown.filter((i) => (Math.floor(i / N) + (i % N)) % 2 === 0);
      return pick(even.length ? even : unknown, rnd);
    },
  };

  const STEPS = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  const at = (r, c) => (r < 0 || c < 0 || r >= N || c >= N ? -1 : r * N + c);

  // Cells worth trying next to open hits: the ends of a run of hits first, else any neighbour.
  function targets(shots, hits) {
    const ends = [];
    const near = [];
    for (const h of hits) {
      const r = Math.floor(h / N);
      const c = h % N;
      for (const [dr, dc] of STEPS) {
        const next = at(r + dr, c + dc);
        if (next < 0 || shots[next] !== 0) continue;
        near.push(next);
        const behind = at(r - dr, c - dc);
        if (behind >= 0 && shots[behind] === 2) ends.push(next);
      }
    }
    return ends.length ? ends : near;
  }

  // Count, for every untouched cell, the ways a remaining ship could lie across it. While there
  // are open hits only placements through a hit count, weighted steeply by how many they explain.
  function densest(shots, left, hits, unknown, rnd) {
    const weigh = (useHits) => {
      const w = new Float64Array(N * N);
      for (const len of left) {
        for (let horiz = 0; horiz < 2; horiz++) {
          for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
              const cs = Rules.cells(len, r, c, !!horiz);
              if (!cs) continue;
              let ok = true;
              let covered = 0;
              for (const i of cs) {
                if (shots[i] === 1 || shots[i] === 3) { ok = false; break; }
                if (shots[i] === 2) covered++;
              }
              if (!ok || (useHits && !covered)) continue;
              const weight = useHits ? Math.pow(8, covered) : 1;
              for (const i of cs) if (shots[i] === 0) w[i] += weight;
            }
          }
        }
      }
      return w;
    };
    let w = weigh(hits.length > 0);
    if (hits.length && !unknown.some((i) => w[i] > 0)) w = weigh(false);
    let best = -1;
    let bestW = -1;
    for (const i of unknown) {
      // A little noise while hunting so the opening shots are not the same every game.
      const v = hits.length ? w[i] + rnd() * 1e-6 : w[i] * (0.85 + 0.3 * rnd());
      if (v > bestW) { bestW = v; best = i; }
    }
    return best;
  }

  if (typeof module === 'object' && module.exports) { module.exports = Rules; return; }

  // ---------- page ----------

  Duo.init({
    id: 'seabattle', title: 'Sea Battle',
    firstMove: true,
    accent: '#1c6fa8', accentDark: '#5fb4e6',
    players: ['Pink', 'Blue'],
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    help: '<p>Each player hides a fleet of five ships (5, 4, 3, 3 and 2 squares long) on a 10 × 10 grid, then you take turns firing at each other\'s waters.</p><ul>'
      + '<li><strong>Placing:</strong> tap the grid to drop the highlighted ship, <kbd>Rotate</kbd> to turn it, tap a placed ship to pick it up again, or <kbd>Shuffle</kbd> for a random layout. Ships may touch but not overlap. Press <kbd>Ready</kbd> when done.</li>'
      + '<li><strong>Firing:</strong> tap a square in the big grid. A small dot is a miss, a large one a hit, and a ship turns dark once every square of it is hit. One shot per turn, hit or miss.</li>'
      + '<li>The number beside each name is how many of that player\'s ships are still afloat. Sink all five to win.</li></ul>'
      + '<p>With two players, pass the device when the screen asks — no peeking. Online, each of you sees only your own fleet; the result of every shot is shown to both. Arrow keys move around the grid.</p>',

    start(ctx) {
      const el = ctx.el;
      const boards = [Rules.board(), Rules.board()];
      const coord = (i) => 'ABCDEFGHIJ'[i % N] + (Math.floor(i / N) + 1);
      let note = ''; // what the last shot did, shown to whoever looks at the screen next

      function makeGrid(cls, tag) {
        const root = el('div', 'sb-grid ' + cls);
        const cells = [];
        for (let i = 0; i < N * N; i++) {
          const c = el(tag, 'sb-cell');
          if (tag === 'button') { c.type = 'button'; c.dataset.i = i; }
          root.append(c);
          cells.push(c);
        }
        if (tag === 'button') {
          // Arrow keys walk the grid so it is usable without a hundred presses of Tab.
          root.addEventListener('keydown', (e) => {
            const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
            const i = e.target.dataset && e.target.dataset.i;
            if (!step || i == null) return;
            const to = at(Math.floor(i / N) + step[0], (i % N) + step[1]);
            if (to >= 0) cells[to].focus();
            e.preventDefault();
          });
        }
        return { root, cells };
      }

      function paint(cells, bd, showShips) {
        cells.forEach((c, i) => {
          const st = bd.shots[i];
          c.className = 'sb-cell' + (showShips && bd.at[i] >= 0 ? ' ship' : '')
            + (st === 1 ? ' miss' : st === 2 ? ' hit' : st === 3 ? ' sunk' : '');
        });
      }

      const shipIcon = (len, tag) => {
        const b = el(tag, 'sb-ship');
        for (let k = 0; k < len; k++) b.append(el('i'));
        return b;
      };

      function scores() {
        ctx.setScore(0, Rules.afloat(boards[0]));
        ctx.setScore(1, Rules.afloat(boards[1]));
      }

      // ----- placing the fleet -----
      function placement(p) {
        return new Promise((done) => {
          let bd = boards[p];
          let cur = 0;
          let horiz = true;
          const wrap = el('div', 'sb-place');
          const g = makeGrid('sb-own' + p, 'button');
          const tray = el('div', 'sb-tray');
          const chips = FLEET.map((len, k) => {
            const b = shipIcon(len, 'button');
            b.type = 'button';
            b.setAttribute('aria-label', 'Ship ' + len + ' long');
            b.addEventListener('click', () => {
              if (bd.ships[k]) { horiz = bd.ships[k].horiz; Rules.remove(bd, k); }
              cur = k;
              refresh();
            });
            tray.append(b);
            return b;
          });
          const ctl = el('div', 'sb-ctl');
          const rot = el('button', 'ghost');
          const shuf = el('button', 'ghost', 'Shuffle');
          const ready = el('button', 'primary', 'Ready');
          [rot, shuf, ready].forEach((b) => { b.type = 'button'; });
          ctl.append(rot, shuf, ready);
          wrap.append(g.root, tray, ctl);
          ctx.stage.textContent = '';
          ctx.stage.append(wrap);

          const lead = ctx.names[p] === 'You' ? '' : ctx.names[p] + ': ';
          function refresh(msg) {
            paint(g.cells, bd, true);
            g.cells.forEach((c, i) => c.setAttribute('aria-label', coord(i) + (bd.at[i] >= 0 ? ', ship' : ', empty')));
            chips.forEach((b, k) => {
              b.classList.toggle('placed', !!bd.ships[k]);
              b.classList.toggle('cur', k === cur);
            });
            rot.textContent = horiz ? 'Rotate: across' : 'Rotate: down';
            ready.disabled = !Rules.ready(bd);
            ctx.setStatus(msg || lead + (cur >= 0
              ? `Tap the grid to place the ${FLEET[cur]}-long ship.`
              : 'Fleet placed. Tap a ship to move it, or press Ready.'));
          }
          // Where the current ship would go for a tap on cell i (slid back inside the grid if needed).
          const spot = (i) => {
            const len = FLEET[cur];
            let r = Math.floor(i / N);
            let c = i % N;
            if (horiz) c = Math.min(c, N - len); else r = Math.min(r, N - len);
            return { r, c, len };
          };

          g.root.addEventListener('click', (e) => {
            const cell = e.target.closest('.sb-cell');
            if (!cell) return;
            const i = Number(cell.dataset.i);
            const k = bd.at[i];
            if (k >= 0) {
              horiz = bd.ships[k].horiz;
              Rules.remove(bd, k);
              cur = k;
              refresh(lead + `Picked up the ${FLEET[k]}-long ship — tap where it should go.`);
              return;
            }
            if (cur < 0) return;
            const { r, c } = spot(i);
            if (!Rules.place(bd, cur, r, c, horiz)) {
              ctx.setStatus("Ships can't overlap — try another spot or rotate.");
              return;
            }
            cur = bd.ships.findIndex((s) => !s);
            refresh();
          });
          // Mouse users get a preview of where the ship would land.
          g.root.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse' || cur < 0) return;
            const cell = e.target.closest('.sb-cell');
            if (!cell) return;
            paint(g.cells, bd, true);
            const { r, c, len } = spot(Number(cell.dataset.i));
            const bad = !Rules.canPlace(bd, len, r, c, horiz);
            Rules.cells(len, r, c, horiz).forEach((i) => g.cells[i].classList.add('ghost', ...(bad ? ['bad'] : [])));
          });
          g.root.addEventListener('pointerleave', () => paint(g.cells, bd, true));
          rot.addEventListener('click', () => { horiz = !horiz; refresh(); });
          shuf.addEventListener('click', () => {
            bd = boards[p] = Rules.randomFleet();
            cur = -1;
            refresh();
          });
          ready.addEventListener('click', () => { if (Rules.ready(bd)) done(); });
          refresh();
        });
      }

      // ----- the battle, as seen by player p -----
      function showView(p, opts) {
        const { onPick, reveal } = opts || {};
        const foe = boards[1 - p];
        const wrap = el('div', 'sb-battle');
        const big = makeGrid('sb-foe sb-own' + (1 - p), 'button');
        paint(big.cells, foe, !!reveal);
        big.cells.forEach((b, i) => {
          const st = foe.shots[i];
          b.disabled = !onPick || st !== 0;
          b.setAttribute('aria-label', coord(i) + (st === 1 ? ', miss' : st === 2 ? ', hit' : st === 3 ? ', sunk' : ''));
        });
        if (onPick) {
          big.root.addEventListener('click', (e) => {
            const b = e.target.closest('.sb-cell');
            if (b && !b.disabled) onPick(Number(b.dataset.i));
          });
        }
        const mini = makeGrid('sb-mini sb-own' + p, 'div');
        paint(mini.cells, boards[p], true);
        const mine = el('div');
        mine.append(el('p', 'sb-cap', ctx.names[p] === 'You' ? 'Your fleet' : ctx.names[p] + "'s fleet"), mini.root);
        const theirs = el('div');
        const legend = el('div', 'sb-legend');
        foe.ships.forEach((s) => {
          const icon = shipIcon(s.len, 'span');
          if (s.sunk) icon.classList.add('gone');
          legend.append(icon);
        });
        theirs.append(el('p', 'sb-cap', 'Enemy ships'), legend);
        const side = el('div', 'sb-side');
        side.append(mine, theirs);
        wrap.append(el('p', 'sb-cap', onPick ? 'Enemy waters — tap to fire' : 'Enemy waters'), big.root, side);
        ctx.stage.textContent = '';
        ctx.stage.append(wrap);
      }

      // Online, between turns: both sets of waters with only what both players know (shots and
      // sunk ships). Nothing of an unhit ship is in here unless reveal is set, at the very end.
      function showBoth(opts) {
        const { reveal, last } = opts || {};
        const wrap = el('div', 'sb-battle sb-both');
        [0, 1].forEach((p) => {
          const bd = boards[p];
          const g = makeGrid('sb-own' + p, 'div');
          paint(g.cells, bd, !!reveal);
          if (last && last[0] === p) g.cells[last[1]].classList.add('last');
          const n = Rules.afloat(bd);
          const half = el('div');
          half.append(el('p', 'sb-cap', ctx.names[p] + "'s waters · " + (n === 1 ? '1 ship' : n + ' ships') + ' afloat'), g.root);
          wrap.append(half);
        });
        ctx.stage.textContent = '';
        ctx.stage.append(wrap);
      }

      const describe = (p, i, res) => {
        const who = ctx.names[p];
        if (res.sunk) return `${who} sank a ${res.sunk.len}-long ship at ${coord(i)}!`;
        return res.hit ? `${who} hit at ${coord(i)}!` : `${who} missed at ${coord(i)}.`;
      };

      function humanShot(p) {
        return new Promise((done) => {
          let fired = false;
          showView(p, {
            onPick(i) {
              if (fired) return;
              const res = Rules.shoot(boards[1 - p], i);
              if (!res) return;
              fired = true;
              note = describe(p, i, res);
              if (ctx.online) {
                // The shooter's own fleet leaves the screen before the other player may look again.
                showBoth({ reveal: res.won, last: [1 - p, i] });
                ctx.share();
              } else {
                showView(p, { reveal: res.won });
              }
              ctx.setStatus(note);
              scores();
              done(res);
            },
          });
          ctx.setStatus((note ? note + ' ' : '') + (ctx.names[p] === 'You' ? 'Your shot.' : ctx.names[p] + ', take your shot.'));
        });
      }

      async function run() {
        for (let p = 0; p < 2; p++) {
          if (ctx.isCpu(p)) { boards[p] = Rules.randomFleet(); continue; }
          ctx.stage.textContent = '';
          ctx.setStatus('');
          ctx.setTurn(p);
          // Online the text is read by the player who waits, not the one who places.
          await ctx.handoff(p, !ctx.online ? 'Time to place your fleet in secret.'
            : ctx.names[p] + ' is placing their fleet. ' + (p ? 'The battle starts as soon as they are ready.' : 'You place yours next.'));
          if (!ctx.alive) return;
          await placement(p);
          if (!ctx.alive) return;
        }
        scores();
        // Both fleets are placed first whatever happens; ctx.first only decides who fires first.
        let turn = ctx.first;
        // Firing first, the computer must clear away the placing grid (Shuffle would still work) while it aims.
        if (ctx.isCpu(turn)) showView(0);
        for (;;) {
          ctx.setTurn(turn);
          let res;
          if (ctx.isCpu(turn)) {
            ctx.setStatus((note ? note + ' ' : '') + 'Computer is taking aim…');
            await ctx.wait(800);
            if (!ctx.alive) return;
            const i = Rules.aiShot(Rules.view(boards[0]), ctx.opt.level);
            res = Rules.shoot(boards[0], i);
            note = describe(1, i, res);
            showView(0, { reveal: res.won });
            ctx.setStatus(note);
            scores();
          } else {
            if (!ctx.cpu) {
              // Blank the table before the cover comes off for the next player.
              ctx.stage.textContent = '';
              ctx.setStatus('');
              const left = Rules.afloat(boards[1 - turn]);
              await ctx.handoff(turn, !ctx.online ? undefined
                : (note ? note + ' ' : '') + ctx.names[turn] + ' is taking aim — you have ' + (left === 1 ? '1 ship' : left + ' ships') + ' afloat.');
              if (!ctx.alive) return;
            }
            res = await humanShot(turn);
            if (!ctx.alive) return;
          }
          if (res.won) {
            ctx.end({ winner: turn });
            return;
          }
          if (!ctx.isCpu(turn)) {
            await ctx.wait(ctx.cpu ? 500 : ctx.online ? 2000 : 1400); // long enough to read the result before passing on
            if (!ctx.alive) return;
          }
          turn = 1 - turn;
        }
      }

      run();
    },
  });
})();
