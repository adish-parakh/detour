(() => {
  'use strict';

  // =====================================================================================
  // Simulation. Nothing in this half touches the DOM, so it can be run headless in node.
  // =====================================================================================

  const GW = 40, GH = 26;           // arena size in cells
  const N = GW * GH;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // 0 right, 1 down, 2 left, 3 up
  const BASE_SPEED = 9, RAMP = 0.15, TOP_SPEED = 18; // cells per second, creeping up during a round

  const speedAt = (seconds) => Math.min(TOP_SPEED, BASE_SPEED + RAMP * seconds);

  function newRound(rng) {
    // Mirror-image starts so neither side has an edge; an even height keeps the bikes off the same row,
    // which would otherwise make the opening a forced head-on.
    const row = Math.floor(GH / 2) - 3 + Math.floor(rng() * 7);
    const grid = new Uint8Array(N);
    const bikes = [
      { x: 7, y: row, dir: 0, queue: [], path: [] },
      { x: GW - 8, y: GH - 1 - row, dir: 2, queue: [], path: [] },
    ];
    bikes.forEach((b, i) => {
      const at = b.y * GW + b.x;
      grid[at] = i + 1;
      b.path.push(at);
    });
    return { grid, bikes, ticks: 0, over: false, winner: null, crashed: [false, false] };
  }

  // Ask bike i to turn. Up to two turns are remembered so a quick double tap makes a tight U-turn;
  // reversing straight into your own trail is ignored.
  function turn(state, i, d) {
    const b = state.bikes[i];
    const last = b.queue.length ? b.queue[b.queue.length - 1] : b.dir;
    if (d === last || d === (last + 2) % 4 || b.queue.length >= 2) return false;
    b.queue.push(d);
    return true;
  }

  // Advance both bikes one cell at the same moment.
  function tick(state) {
    if (state.over) return;
    const { grid, bikes } = state;
    const next = [0, 0];
    for (let i = 0; i < 2; i++) {
      const b = bikes[i];
      if (b.queue.length) b.dir = b.queue.shift();
      const nx = b.x + DX[b.dir], ny = b.y + DY[b.dir];
      next[i] = nx < 0 || nx >= GW || ny < 0 || ny >= GH ? -1 : ny * GW + nx;
      state.crashed[i] = next[i] < 0 || grid[next[i]] !== 0;
    }
    // Both heading for the same free cell is a head-on.
    if (next[0] >= 0 && next[0] === next[1]) state.crashed[0] = state.crashed[1] = true;
    for (let i = 0; i < 2; i++) {
      if (state.crashed[i]) continue;
      const b = bikes[i];
      grid[next[i]] = i + 1;
      b.path.push(next[i]);
      b.x = next[i] % GW;
      b.y = (next[i] - b.x) / GW;
    }
    state.ticks++;
    if (state.crashed[0] || state.crashed[1]) {
      state.over = true;
      state.winner = state.crashed[0] && state.crashed[1] ? null : state.crashed[0] ? 1 : 0;
    }
  }

  // ---------- computer player ----------

  const queue = new Int16Array(N);
  const distA = new Int16Array(N), distB = new Int16Array(N);

  // Breadth-first distances from a head cell through free cells. Returns how many cells were reached.
  function flood(grid, from, dist) {
    dist.fill(-1);
    dist[from] = 0;
    queue[0] = from;
    let head = 0, tail = 1;
    while (head < tail) {
      const cur = queue[head++];
      const x = cur % GW, d = dist[cur] + 1;
      if (x + 1 < GW && grid[cur + 1] === 0 && dist[cur + 1] < 0) { dist[cur + 1] = d; queue[tail++] = cur + 1; }
      if (x > 0 && grid[cur - 1] === 0 && dist[cur - 1] < 0) { dist[cur - 1] = d; queue[tail++] = cur - 1; }
      if (cur + GW < N && grid[cur + GW] === 0 && dist[cur + GW] < 0) { dist[cur + GW] = d; queue[tail++] = cur + GW; }
      if (cur - GW >= 0 && grid[cur - GW] === 0 && dist[cur - GW] < 0) { dist[cur - GW] = d; queue[tail++] = cur - GW; }
    }
    return tail - 1;
  }

  // Territory: cells I can reach before the opponent, minus cells they reach first.
  function territory(grid, mine, theirs) {
    flood(grid, mine, distA);
    flood(grid, theirs, distB);
    let score = 0;
    for (let i = 0; i < N; i++) {
      const a = distA[i], b = distB[i];
      if (a > 0 && (b < 0 || a < b)) score++;
      else if (b > 0 && (a < 0 || b < a)) score--;
    }
    return score;
  }

  const stepFrom = (cell, d) => {
    const x = cell % GW;
    if (d === 0) return x + 1 < GW ? cell + 1 : -1;
    if (d === 2) return x > 0 ? cell - 1 : -1;
    if (d === 1) return cell + GW < N ? cell + GW : -1;
    return cell - GW >= 0 ? cell - GW : -1;
  };

  // Alternating-move search on top of the territory count. `mine` is always the computer's head.
  function search(grid, mine, theirs, depth, myMove, alpha, beta) {
    if (depth === 0) return territory(grid, mine, theirs);
    const from = myMove ? mine : theirs;
    let any = false;
    let best = myMove ? -Infinity : Infinity;
    for (let d = 0; d < 4; d++) {
      const to = stepFrom(from, d);
      if (to < 0 || grid[to] !== 0) continue;
      any = true;
      grid[to] = 3;
      const v = myMove ? search(grid, to, theirs, depth - 1, false, alpha, beta) : search(grid, mine, to, depth - 1, true, alpha, beta);
      grid[to] = 0;
      if (myMove) { if (v > best) best = v; if (best > alpha) alpha = best; }
      else { if (v < best) best = v; if (best < beta) beta = best; }
      if (alpha >= beta) break;
    }
    // Whoever has no move left is about to crash; sooner is worse for them.
    if (!any) return myMove ? -2000 - depth : 2000 + depth;
    return best;
  }

  const AI = {
    easy: { depth: 0, slip: 0.07, own: true },   // only counts its own room, and sometimes picks at random
    normal: { depth: 0, slip: 0, own: false },   // territory after one move
    hard: { depth: 2, slip: 0, own: false },     // territory after my move, their reply and my next move
  };

  // Direction for bike `me` this tick.
  function aiMove(state, me, level, rng) {
    const lv = AI[level] || AI.normal;
    const { grid, bikes } = state;
    const b = bikes[me], o = bikes[1 - me];
    const mine = b.y * GW + b.x, theirs = o.y * GW + o.x;
    const safe = [];
    for (const d of [b.dir, (b.dir + 1) % 4, (b.dir + 3) % 4]) {
      const to = stepFrom(mine, d);
      if (to >= 0 && grid[to] === 0) safe.push(d);
    }
    if (!safe.length) return b.dir;
    if (lv.slip && rng() < lv.slip) return safe[Math.floor(rng() * safe.length)];
    let best = safe[0], bestScore = -Infinity;
    for (const d of safe) {
      const to = stepFrom(mine, d);
      grid[to] = 3;
      let score;
      if (lv.own) score = flood(grid, to, distA);
      else score = lv.depth ? search(grid, to, theirs, lv.depth, false, -Infinity, Infinity) : territory(grid, to, theirs);
      grid[to] = 0;
      // Hugging a wall or trail wastes less room when filling space; never steering is a touch predictable.
      let hug = 0;
      for (let k = 0; k < 4; k++) {
        const side = stepFrom(to, k);
        if (side < 0 || grid[side] !== 0) hug++;
      }
      score += hug * 0.06 + (d === b.dir ? 0.02 : 0) + rng() * 0.02;
      // The opponent could step into the same cell this tick. A head-on only replays the round, so rate the
      // cell as a poor move whatever it promises: worth taking only when everything else is worse still.
      for (let k = 0; k < 4; k++) {
        if (stepFrom(theirs, k) === to) score = Math.min(score, lv.own ? 25 : -8);
      }
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  const logic = { GW, GH, newRound, turn, tick, aiMove, speedAt };

  // =====================================================================================
  // Page: input, drawing and the match around the simulation.
  // =====================================================================================

  const CS = 18;                      // logical pixels per cell
  const CW = GW * CS, CH = GH * CS;
  const COUNT = 0.7;                  // seconds per countdown number
  const KEY_DIR = [
    { KeyD: 0, KeyS: 1, KeyA: 2, KeyW: 3 },
    { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3 },
  ];
  const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const DIR_NAME = ['right', 'down', 'left', 'up'];

  function start(ctx) {
    const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const col = [css('--p0') || '#d1478b', css('--p1') || '#3566e0'];
    const font = css('--display') || 'system-ui, sans-serif';
    const target = parseInt(ctx.opt.target, 10) || 5;
    const cv = ctx.canvas(CW, CH);
    cv.canvas.classList.add('trails-canvas');
    const g = cv.g;

    // A focused button or select would swallow the steering keys, so hand focus back to the page.
    const focused = document.activeElement;
    if (focused && focused !== document.body && /^(BUTTON|SELECT)$/.test(focused.tagName)) focused.blur();

    const score = [0, 0];
    let round = 0, state = null;
    let phase = 'count', phaseT = 0, clock = 0, acc = 0;
    let sparks = [];
    ctx.setTurn(null);
    ctx.setScore(0, 0);
    ctx.setScore(1, 0);

    const steerBike = (i, d) => { if (state && (phase === 'count' || phase === 'play')) turn(state, i, d); };

    // Touch: a four-way pad per player under the arena, player 1 on the left and player 2 on the right.
    if (ctx.coarse) {
      const bar = ctx.el('div', 'touchbar trails-bar');
      const sides = [ctx.el('div', 'side'), ctx.el('div', 'side')];
      bar.append(sides[0], sides[1]);
      ctx.stage.append(bar);
      for (let i = 0; i < (ctx.cpu ? 1 : 2); i++) {
        const pad = ctx.el('div', 'trails-dpad trails-p' + i);
        sides[i].append(pad);
        for (let d = 0; d < 4; d++) {
          const b = ctx.pad(pad, '', () => steerBike(i, d));
          b.el.classList.add('trails-' + DIR_NAME[d]);
          b.el.setAttribute('aria-label', ctx.names[i] + ' ' + DIR_NAME[d]);
          b.el.innerHTML = ARROW;
        }
      }
    }

    const helpOpen = () => !!document.querySelector('dialog[open]');
    ctx.on(window, 'keydown', (e) => {
      if (helpOpen() || e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      for (let i = 0; i < 2; i++) {
        // Against the computer both sets of keys steer your bike.
        if (e.code in KEY_DIR[i]) steerBike(ctx.cpu ? 0 : i, KEY_DIR[i][e.code]);
      }
    });

    function nextRound(replay) {
      if (!replay) round++;
      state = newRound(Math.random);
      phase = 'count';
      phaseT = COUNT * 3;
      clock = 0;
      acc = 0;
      sparks = [];
      ctx.setStatus('Round ' + round + ' · first to ' + target);
    }

    const cx = (cell) => ((cell % GW) + 0.5) * CS;
    const cy = (cell) => (Math.floor(cell / GW) + 0.5) * CS;

    function finishRound() {
      phase = 'crash';
      phaseT = 1.5;
      for (let i = 0; i < 2; i++) {
        if (!state.crashed[i]) continue;
        const b = state.bikes[i];
        // Burst at the edge of the cell the bike ran into.
        const bx = (b.x + 0.5 + DX[b.dir] * 0.5) * CS, by = (b.y + 0.5 + DY[b.dir] * 0.5) * CS;
        for (let n = 0; n < 34; n++) {
          const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 200;
          sparks.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.8, col: n % 3 ? col[i] : '#ffffff' });
        }
      }
      const w = state.winner;
      if (w != null) {
        score[w]++;
        ctx.setScore(w, score[w]);
        ctx.setStatus(ctx.names[1 - w] + (ctx.names[1 - w] === 'You' ? ' crash. ' : ' crashes. ') +
          ctx.names[w] + (ctx.names[w] === 'You' ? ' take' : ' takes') + ' round ' + round + '.');
      } else {
        ctx.setStatus('Both crashed at once. Nobody scores — replaying the round.');
      }
    }

    ctx.onFrame((dt) => {
      if (!helpOpen()) {
        if (phase === 'count') {
          phaseT -= dt;
          if (phaseT <= 0) phase = 'play';
        } else if (phase === 'play') {
          clock += dt;
          acc += dt * speedAt(clock);
          while (acc >= 1 && !state.over) {
            acc -= 1;
            if (ctx.cpu) {
              const b = state.bikes[1];
              b.queue.length = 0;
              const d = aiMove(state, 1, ctx.opt.level, Math.random);
              if (d !== b.dir) b.queue.push(d);
            }
            tick(state);
          }
          if (state.over) finishRound();
        } else if (phase === 'crash') {
          phaseT -= dt;
          if (phaseT <= 0) {
            const w = score[0] >= target ? 0 : score[1] >= target ? 1 : null;
            if (w != null) {
              phase = 'done';
              ctx.setStatus('Final score ' + score[0] + ' – ' + score[1] + '.');
              ctx.end({ winner: w });
            } else {
              nextRound(state.winner == null);
            }
          }
        }
        for (const p of sparks) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 1 - 2.5 * dt;
          p.vy *= 1 - 2.5 * dt;
          p.life -= dt;
        }
        sparks = sparks.filter((p) => p.life > 0);
      }
      draw();
    });

    // One bike's trail as a single stroked line; the newest segment grows smoothly between ticks.
    function tracePath(b, grow) {
      const p = b.path, n = p.length;
      g.beginPath();
      g.moveTo(cx(p[0]), cy(p[0]));
      for (let k = 1; k < n - 1; k++) g.lineTo(cx(p[k]), cy(p[k]));
      let hx = cx(p[n - 1]), hy = cy(p[n - 1]);
      if (n > 1) {
        const px = cx(p[n - 2]), py = cy(p[n - 2]);
        hx = px + (hx - px) * grow;
        hy = py + (hy - py) * grow;
      }
      g.lineTo(hx, hy);
      return { x: hx, y: hy };
    }

    function draw() {
      // The arena is dark in both themes so the trails can glow.
      g.fillStyle = '#0a0f1c';
      g.fillRect(0, 0, CW, CH);
      g.strokeStyle = 'rgba(126, 160, 255, .09)';
      g.lineWidth = 1;
      g.beginPath();
      for (let x = 1; x < GW; x++) { g.moveTo(x * CS, 0); g.lineTo(x * CS, CH); }
      for (let y = 1; y < GH; y++) { g.moveTo(0, y * CS); g.lineTo(CW, y * CS); }
      g.stroke();
      g.strokeStyle = 'rgba(160, 190, 255, .55)';
      g.lineWidth = 3;
      g.strokeRect(1.5, 1.5, CW - 3, CH - 3);

      const grow = phase === 'play' ? Math.min(1, acc) : 1;
      const blink = phase === 'crash' && Math.floor(phaseT * 8) % 2 === 0;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const b = state.bikes[i];
        const lost = phase !== 'play' && phase !== 'count' && state.crashed[i];
        g.globalAlpha = lost ? (blink ? 0.25 : 0.6) : 1;
        g.shadowColor = col[i];
        g.shadowBlur = 12;
        g.strokeStyle = col[i];
        g.lineWidth = CS * 0.56;
        const head = tracePath(b, grow);
        g.stroke();
        g.shadowBlur = 0;
        g.strokeStyle = 'rgba(255, 255, 255, .7)';
        g.lineWidth = CS * 0.14;
        tracePath(b, grow);
        g.stroke();
        if (!lost) {
          g.shadowColor = col[i];
          g.shadowBlur = 18;
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(head.x, head.y, CS * 0.36, 0, Math.PI * 2);
          g.fill();
          g.shadowBlur = 0;
        }
      }
      g.globalAlpha = 1;

      g.globalCompositeOperation = 'lighter';
      for (const p of sparks) {
        g.globalAlpha = Math.min(1, p.life * 2);
        g.fillStyle = p.col;
        g.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;

      if (phase === 'count') {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        // Name tags so each player can find their bike before it moves.
        g.font = '700 17px ' + font;
        for (let i = 0; i < 2; i++) {
          const b = state.bikes[i];
          g.fillStyle = col[i];
          g.fillText(ctx.names[i], (b.x + 0.5) * CS, (b.y + 0.5) * CS + (b.y < GH / 2 ? 26 : -24));
        }
        const n = Math.max(1, Math.ceil(phaseT / COUNT));
        const k = 1 - (phaseT / COUNT - (n - 1)); // 0 → 1 within each number
        g.font = '800 ' + Math.round(120 - k * 30) + 'px ' + font;
        g.globalAlpha = 1 - k * 0.7;
        g.fillStyle = '#ffffff';
        g.fillText(String(n), CW / 2, CH / 2 + 4);
        g.globalAlpha = 1;
      }
    }

    nextRound(false);
  }

  Duo.init({
    id: 'trails',
    title: 'Light Trails',
    accent: '#5b3fd6',
    accentDark: '#a391ff',
    players: ['Player 1', 'Player 2'],
    keys: true,
    logic,
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'target', label: 'First to', value: '5', choices: [['3', '3 rounds'], ['5', '5 rounds'], ['7', '7 rounds']] },
    ],
    help:
      '<p>Your bike never stops and leaves a solid trail of light behind it. Steer so the other rider runs out of room before you do.</p>' +
      '<ul>' +
      '<li>Hit the outer wall or any trail — yours or theirs — and you lose the round. First to the chosen number of rounds wins.</li>' +
      '<li>If both riders crash in the same instant nobody scores and the round is replayed.</li>' +
      '<li><b>Player 1:</b> <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>. <b>Player 2:</b> the arrow keys. ' +
      'Against the computer either set steers your bike.</li>' +
      '<li><b>Touch:</b> each player has a four-way pad under the arena, player 1 on the left and player 2 on the right.</li>' +
      '<li>Keys and pads point the bike up, down, left or right on the screen. You cannot turn straight back on yourself, ' +
      'but two quick taps make a tight U-turn.</li>' +
      '<li>Each round starts after a 3-2-1 countdown, and the bikes slowly speed up the longer it lasts.</li>' +
      '</ul>',
    start,
  });
})();
