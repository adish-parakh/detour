// High Roller: a play-chips duel made of five quick mini-games. Pretend chips only.
(() => {
  'use strict';

  // ---------- rules: no DOM in here, so node can simulate it ----------
  const L = (() => {
    const MIN = 10;
    const START = 1000;
    const EDGE = 0.97; // every mini-game returns about 97% of the stake on average
    const ORDER = ['mines', 'crash', 'plinko', 'dice', 'blackjack'];

    // first: the player who takes turn 0 (the computer may open in vs Computer).
    const newMatch = (turnsEach, game, first = 0) => ({
      stacks: [START, START], turn: 0, first, turnsEach, game, history: [[], []], over: false, winner: null, bust: null,
    });
    const mover = (m) => (m.turn + m.first) % 2;
    // In a mix the game changes once per pair of turns, so both players face the same one.
    const gameFor = (m) => (m.game === 'mix' ? ORDER[Math.floor(m.turn / 2) % ORDER.length] : m.game);
    const payout = (stake, mult) => Math.round(stake * mult);
    const clampStake = (v, stack) => Math.max(MIN, Math.min(stack, Math.round(v)));
    // The stake leaves the stack when a round starts; the payout comes back when it ends.
    const commit = (m, p, amount) => {
      if (!Number.isInteger(amount) || amount < 1 || amount > m.stacks[p]) throw new Error('bad stake');
      m.stacks[p] -= amount;
    };
    const settle = (m, p, staked, pay) => {
      const game = gameFor(m);
      m.stacks[p] += pay;
      m.history[p].push({ game, net: pay - staked });
      m.turn += 1;
      if (m.stacks[p] < MIN) {
        m.over = true; m.bust = p; m.winner = 1 - p;
      } else if (m.turn >= m.turnsEach * 2) {
        m.over = true;
        m.winner = m.stacks[0] === m.stacks[1] ? null : m.stacks[0] > m.stacks[1] ? 0 : 1;
      }
    };

    // ----- mines -----
    const mines = {
      start(rng, count) {
        const mine = new Array(25).fill(false);
        let placed = 0;
        while (placed < count) {
          const i = Math.floor(rng() * 25);
          if (!mine[i]) { mine[i] = true; placed += 1; }
        }
        return { mine, open: new Array(25).fill(false), count, picks: 0, raw: 1, mult: 0, dead: false, done: false };
      },
      // Multiplier the next safe pick would reach.
      next(st) {
        const left = 25 - st.picks;
        return Math.floor(st.raw * (left / (left - st.count)) * EDGE * 100) / 100;
      },
      pick(st, i) {
        if (st.done || st.open[i]) throw new Error('bad pick');
        st.open[i] = true;
        if (st.mine[i]) { st.dead = true; st.done = true; st.mult = 0; return false; }
        const left = 25 - st.picks;
        st.raw *= left / (left - st.count); // fair odds: tiles left / safe tiles left
        st.picks += 1;
        st.mult = Math.floor(st.raw * EDGE * 100) / 100;
        if (st.picks === 25 - st.count) st.done = true; // board cleared
        return true;
      },
    };

    // ----- crash -----
    const crash = {
      RATE: 0.22,
      point(rng) {
        const c = Math.max(1, EDGE / (1 - rng()));
        return Math.min(100, Math.floor(c * 100) / 100);
      },
      at(t) { return Math.exp(crash.RATE * t); },
      // Multiplier won by a fixed cash-out target.
      result(point, target) { return target <= point ? target : 0; },
    };

    // ----- plinko -----
    const plinko = {
      ROWS: 12,
      MULT: [33, 9, 3, 1.4, 1.2, 0.7, 0.4, 0.7, 1.2, 1.4, 3, 9, 33],
      drop(rng) {
        const path = [];
        let slot = 0;
        for (let r = 0; r < plinko.ROWS; r++) {
          const right = rng() < 0.5 ? 0 : 1;
          path.push(right);
          slot += right;
        }
        return { path, slot, mult: plinko.MULT[slot] };
      },
    };

    // ----- dice -----
    const dice = {
      roll(rng) { return Math.floor(rng() * 10000) / 100; },
      mult(n) { return Math.round((EDGE * 10000) / n) / 100; },
    };

    // ----- blackjack -----
    const cardValue = (c) => (c.r === 0 ? 11 : c.r >= 9 ? 10 : c.r + 1);
    const bj = {
      draw(rng) { const i = Math.floor(rng() * 52); return { r: i % 13, s: Math.floor(i / 13) }; },
      total(hand) {
        let total = 0;
        let aces = 0;
        hand.forEach((c) => { total += cardValue(c); if (c.r === 0) aces += 1; });
        while (total > 21 && aces) { total -= 10; aces -= 1; }
        return { total, soft: aces > 0 };
      },
      start(rng) {
        const st = { player: [bj.draw(rng), bj.draw(rng)], dealer: [bj.draw(rng), bj.draw(rng)], factor: 1, mult: 0, done: false, outcome: '' };
        const pb = bj.total(st.player).total === 21;
        const db = bj.total(st.dealer).total === 21;
        // The dealer peeks, so a dealer blackjack ends the hand before any double.
        if (pb || db) {
          st.done = true;
          st.outcome = pb && db ? 'push' : pb ? 'blackjack' : 'dealer blackjack';
          st.mult = pb && db ? 1 : pb ? 2.5 : 0;
        }
        return st;
      },
      hit(st, rng) {
        st.player.push(bj.draw(rng));
        const t = bj.total(st.player).total;
        if (t > 21) { st.done = true; st.outcome = 'bust'; st.mult = 0; } else if (t === 21) bj.stand(st, rng);
      },
      stand(st, rng) {
        while (bj.total(st.dealer).total < 17) st.dealer.push(bj.draw(rng)); // stands on all 17s
        const p = bj.total(st.player).total;
        const d = bj.total(st.dealer).total;
        st.done = true;
        if (d > 21) { st.outcome = 'dealer bust'; st.mult = 2; } else if (p > d) { st.outcome = 'win'; st.mult = 2; } else if (p === d) { st.outcome = 'push'; st.mult = 1; } else { st.outcome = 'lose'; st.mult = 0; }
      },
      double(st, rng) {
        st.factor = 2;
        st.player.push(bj.draw(rng));
        if (bj.total(st.player).total > 21) { st.done = true; st.outcome = 'bust'; st.mult = 0; } else bj.stand(st, rng);
      },
      // What the computer does: 'easy' plays by feel, 'normal' a rule of thumb, 'hard' basic strategy.
      advice(st, level, canDouble) {
        const { total, soft } = bj.total(st.player);
        const up = cardValue(st.dealer[0]);
        const weak = up >= 2 && up <= 6;
        if (level === 'easy') return total < (soft ? 17 : 15) ? 'hit' : 'stand';
        if (level === 'normal') {
          if (soft) return total <= 17 ? 'hit' : 'stand';
          if (canDouble && (total === 10 || total === 11) && up <= 9) return 'double';
          if (total < 12) return 'hit';
          if (total >= 17) return 'stand';
          return weak ? 'stand' : 'hit';
        }
        if (soft) {
          if (total >= 19) return 'stand';
          if (total === 18) {
            if (canDouble && up >= 3 && up <= 6) return 'double';
            return up >= 9 ? 'hit' : 'stand';
          }
          const from = total === 17 ? 3 : total >= 15 ? 4 : 5;
          if (canDouble && total >= 13 && up >= from && up <= 6) return 'double';
          return 'hit';
        }
        if (total >= 17) return 'stand';
        if (total >= 13) return weak ? 'stand' : 'hit';
        if (total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
        if (canDouble) {
          if (total === 11 && up <= 10) return 'double';
          if (total === 10 && up <= 9) return 'double';
          if (total === 9 && up >= 3 && up <= 6) return 'double';
        }
        return 'hit';
      },
    };

    // ----- the computer's plan for one turn: stake plus how much risk to take -----
    function cpuPlan(m, p, game, level, rng) {
      const stack = m.stacks[p];
      const deficit = m.stacks[1 - p] - stack;
      const left = m.turnsEach - Math.floor(m.turn / 2); // this player's turns left, this one included
      const easy = level === 'easy';
      const plan = { level, safe: false, target: 0 };
      let frac = easy ? 0.05 + rng() * 0.3 : level === 'normal' ? 0.08 + rng() * 0.08 : 0.06 + rng() * 0.05;
      let tm = 2; // multiplier a win is expected to pay
      if (game === 'mines') {
        plan.mines = easy ? [3, 5, 8][Math.floor(rng() * 3)] : level === 'normal' && rng() < 0.3 ? 5 : 3;
        plan.picks = easy ? 1 + Math.floor(rng() * 6) : level === 'normal' ? 2 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 2);
        tm = EDGE;
        for (let k = 0; k < plan.picks; k++) tm *= (25 - k) / (25 - k - plan.mines);
      } else if (game === 'crash') {
        const c = easy ? 1.2 + rng() * 4.8 : level === 'normal' ? 1.5 + rng() * 1.5 : 1.5 + rng() * 0.7;
        plan.cash = Math.round(c * 100) / 100;
        tm = plan.cash;
      } else if (game === 'dice') {
        plan.n = easy ? 10 + Math.floor(rng() * 81) : level === 'normal' ? 45 + Math.floor(rng() * 21) : 50 + Math.floor(rng() * 21);
        tm = dice.mult(plan.n);
      }
      let stake = stack * frac;
      if (easy) {
        if (deficit > 0 && left <= 2) stake *= 2; // behind late: just bets bigger
        stake = Math.round(stake / 10) * 10;
      } else if (deficit > 0 && left <= 3) {
        // Behind near the end: stake enough to claw the gap back, and raise the target if that is not enough.
        const want = left === 1 ? deficit + 2 : deficit / left;
        const cap = left === 1 ? stack : stack * 0.5;
        stake = Math.min(cap, Math.max(stake, want / (tm - 1)));
        stake = Math.max(MIN, Math.min(stack, Math.ceil(stake / 10) * 10));
        const need = 1 + want / stake;
        if (need > tm) {
          if (game === 'mines') { plan.picks = 1; plan.target = need; }
          if (game === 'crash') plan.cash = Math.min(100, Math.ceil(need * 100) / 100);
          if (game === 'dice') plan.n = Math.max(5, Math.min(95, Math.floor((EDGE * 100) / need)));
        }
      } else if (deficit < 0 && m.turn === m.turnsEach * 2 - 1) {
        stake = MIN; // the match's very last turn and already ahead: risk as little as the rules allow
        plan.safe = true;
      } else {
        stake = Math.round(stake / 10) * 10;
      }
      plan.stake = clampStake(stake, stack);
      return plan;
    }
    const cpuMinesCash = (st, plan) => st.picks >= plan.picks && st.mult >= plan.target;
    const cpuMinesTile = (st, rng) => {
      const free = [];
      st.open.forEach((o, i) => { if (!o) free.push(i); });
      return free[Math.floor(rng() * free.length)];
    };

    // Plays a whole round from a plan with no animation (used by the node simulation).
    function autoRound(game, stake, plan, rng, spare) {
      if (game === 'mines') {
        const st = mines.start(rng, plan.mines);
        while (!st.done && !(st.picks > 0 && cpuMinesCash(st, plan))) mines.pick(st, cpuMinesTile(st, rng));
        return { staked: stake, pay: payout(stake, st.mult) };
      }
      if (game === 'crash') return { staked: stake, pay: payout(stake, crash.result(crash.point(rng), plan.cash)) };
      if (game === 'plinko') return { staked: stake, pay: payout(stake, plinko.drop(rng).mult) };
      if (game === 'dice') return { staked: stake, pay: dice.roll(rng) < plan.n ? payout(stake, dice.mult(plan.n)) : 0 };
      const st = bj.start(rng);
      while (!st.done) {
        const can = st.player.length === 2 && spare >= stake && !plan.safe;
        bj[bj.advice(st, plan.level, can)](st, rng);
      }
      return { staked: stake * st.factor, pay: payout(stake * st.factor, st.mult) };
    }

    return { MIN, START, EDGE, ORDER, newMatch, mover, gameFor, payout, clampStake, commit, settle, mines, crash, plinko, dice, bj, cpuPlan, cpuMinesCash, cpuMinesTile, autoRound };
  })();

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  if (typeof Duo === 'undefined') return;

  // ---------- page ----------
  const NAMES = { mines: 'Mines', crash: 'Crash', plinko: 'Peg Drop', dice: 'Dice', blackjack: 'Blackjack' };
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const SUITS = ['♠︎', '♥︎', '♦︎', '♣︎'];
  const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
  const x2 = (v) => v.toFixed(2) + '×';
  const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');

  Duo.init({
    id: 'highroller',
    title: 'High Roller',
    accent: '#a86a12',
    accentDark: '#e3b04b',
    players: ['Player 1', 'Player 2'],
    firstMove: true,
    options: [
      { id: 'game', label: 'Game', value: 'mix', choices: [['mix', 'Mix'], ['mines', 'Mines'], ['crash', 'Crash'], ['plinko', 'Peg Drop'], ['dice', 'Dice'], ['blackjack', 'Blackjack']] },
      { id: 'turns', label: 'Turns each', value: '10', choices: [['6', '6'], ['10', '10'], ['15', '15']] },
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    help: '<p>A duel with <strong>play chips — just for fun</strong>. Nothing here is worth anything and nothing can be bought.</p>'
      + '<p>Both players start with 1000 chips and take turns. On your turn pick a stake (at least 10) and play one round. '
      + 'After the last turn the bigger stack wins. Drop below 10 chips and you are out at once.</p>'
      + '<ul>'
      + '<li><strong>Mines</strong>: 25 tiles hide 3, 5 or 8 mines. Every safe tile raises the multiplier; cash out any time after the first, or lose the stake on a mine.</li>'
      + '<li><strong>Crash</strong>: the multiplier climbs until it crashes. Cash out first (<kbd>Space</kbd> works) or set an auto cash-out.</li>'
      + '<li><strong>Peg Drop</strong>: a ball bounces down 12 rows of pegs. Edge slots pay big, middle slots pay less than the stake.</li>'
      + '<li><strong>Dice</strong>: choose a number and win if the roll (0 to 99.99) lands under it. Safer numbers pay less.</li>'
      + '<li><strong>Blackjack</strong>: one hand against the dealer. Hit, stand or double; the dealer stands on 17; blackjack pays 3 to 2; a tie returns the stake.</li>'
      + '</ul>'
      + '<p>Every game pays back about 97% on average, so the skill is in sizing your stakes. Tap or click, or use <kbd>Tab</kbd> and <kbd>Enter</kbd>.</p>',

    start(ctx) {
      const el = ctx.el;
      const rng = Math.random; // the one source of randomness
      const m = L.newMatch(Number(ctx.opt.turns), ctx.opt.game, ctx.first);
      const css = getComputedStyle(document.documentElement);
      const v = (n) => css.getPropertyValue(n).trim();
      const colors = { ink: v('--ink'), muted: v('--muted'), line: v('--line'), card: v('--card'), accent: v('--accent'), p: [v('--p0'), v('--p1')], win: '#1f9d63', lose: '#d24545' };
      const btn = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };
      const youAre = (i) => ctx.names[i] === 'You';

      // One frame loop for the whole match; each animation plugs itself into `tick`.
      let tick = null;
      ctx.onFrame((dt) => { if (tick) tick(dt); });
      const animate = (dur, fn) => new Promise((res) => {
        let t = 0;
        tick = (dt) => {
          t += dt;
          const u = Math.min(1, t / dur);
          fn(u);
          if (u >= 1) { tick = null; res(); }
        };
      });
      // Resolves with the index of the first of these buttons to be pressed.
      const press = (...buttons) => new Promise((res) => {
        buttons.forEach((b, i) => {
          b.onclick = () => { buttons.forEach((o) => { o.onclick = null; }); res(i); };
        });
      });

      // ----- layout -----
      const info = el('div', 'highroller-info');
      const infoTurn = el('strong');
      const infoGames = el('div', 'highroller-rota');
      info.append(infoTurn, infoGames);
      const panel = el('div', 'highroller-panel');

      const stakeBox = el('div', 'highroller-stake');
      const stakeTop = el('div', 'highroller-row');
      const stakeLabel = el('span', 'highroller-label', 'Stake');
      const stakeVal = el('strong', 'highroller-stakeval', '10');
      const quick = el('div', 'highroller-quick');
      const QUICK = [['10', () => 10], ['50', () => 50], ['100', () => 100], ['½', (s) => Math.floor(s / 2)], ['Max', (s) => s]];
      const quickBtns = QUICK.map(([text, fn]) => {
        const b = btn('ghost', text);
        b.addEventListener('click', () => setStake(fn(m.stacks[L.mover(m)])));
        quick.append(b);
        return b;
      });
      quickBtns[3].setAttribute('aria-label', 'Half your chips');
      stakeTop.append(stakeLabel, stakeVal, quick);
      const stakeBottom = el('div', 'highroller-row');
      const slider = el('input', 'highroller-slider');
      slider.type = 'range';
      slider.min = String(L.MIN);
      slider.step = '10';
      slider.setAttribute('aria-label', 'Stake');
      const go = btn('primary highroller-go', 'Play');
      stakeBottom.append(slider, go);
      stakeBox.append(stakeTop, stakeBottom);

      const hist = el('div', 'highroller-hist');
      const histRows = [0, 1].map((i) => {
        const row = el('div', 'highroller-histrow p' + i);
        const pills = el('div', 'highroller-pills');
        row.append(el('i', 'dot'), el('span', 'who', ctx.names[i]), pills);
        hist.append(row);
        return pills;
      });
      ctx.stage.append(info, panel, stakeBox, hist);

      let stake = L.MIN;
      const lastStake = [50, 50];
      function setStake(value) {
        const stack = m.stacks[L.mover(m)];
        stake = L.clampStake(value, stack);
        slider.value = String(stake);
        stakeVal.textContent = String(stake);
      }
      slider.addEventListener('input', () => {
        const stack = m.stacks[L.mover(m)];
        const s = Number(slider.value);
        setStake(s + 10 > stack ? stack : s); // the top of the slider means everything
      });
      function lockStake(locked) {
        slider.disabled = locked;
        go.disabled = locked;
        quickBtns.forEach((b) => { b.disabled = locked; });
      }
      function paintScores() { ctx.setScore(0, m.stacks[0]); ctx.setScore(1, m.stacks[1]); }
      function paintHistory() {
        histRows.forEach((pills, i) => {
          pills.textContent = '';
          if (!m.history[i].length) pills.append(el('span', 'none', 'no rounds yet'));
          m.history[i].forEach((h) => {
            const pill = el('span', 'pill ' + (h.net > 0 ? 'up' : h.net < 0 ? 'down' : 'flat'), signed(h.net));
            pill.title = NAMES[h.game];
            pills.append(pill);
          });
        });
      }
      function paintInfo(game) {
        infoTurn.textContent = 'Turn ' + (Math.floor(m.turn / 2) + 1) + ' of ' + m.turnsEach + ' · ' + NAMES[game];
        infoGames.textContent = '';
        if (m.game !== 'mix') return;
        L.ORDER.forEach((g) => infoGames.append(el('span', g === game ? 'on' : '', NAMES[g])));
      }

      // ----- mines -----
      function minesView(p, bot) {
        let count = 3;
        const head = el('div', 'highroller-row');
        const seg = el('div', 'seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', 'Number of mines');
        const hint = el('span', 'highroller-hint');
        const countBtns = [3, 5, 8].map((n) => {
          const b = btn('', n + ' mines');
          b.disabled = bot;
          b.addEventListener('click', () => setCount(n));
          seg.append(b);
          return b;
        });
        function setCount(n) {
          count = n;
          countBtns.forEach((b, i) => b.setAttribute('aria-pressed', String([3, 5, 8][i] === n)));
          hint.textContent = 'First safe tile pays ' + x2(Math.floor((25 / (25 - n)) * L.EDGE * 100) / 100);
        }
        head.append(seg, hint);
        const grid = el('div', 'highroller-grid');
        const tiles = [];
        for (let i = 0; i < 25; i++) {
          const b = btn('highroller-tile', '');
          b.disabled = true;
          b.setAttribute('aria-label', 'Tile ' + (i + 1));
          tiles.push(b);
          grid.append(b);
        }
        const foot = el('div', 'highroller-row');
        const meter = el('strong', 'highroller-big', x2(1));
        const cash = btn('primary', 'Cash out');
        cash.disabled = true;
        foot.append(meter, cash);
        panel.append(head, grid, foot);
        setCount(3);

        return {
          go: 'Start round',
          show(plan) { setCount(plan.mines); },
          async play(amount, plan) {
            countBtns.forEach((b) => { b.disabled = true; });
            const st = L.mines.start(rng, count);
            const paintTile = (i, picked) => {
              tiles[i].classList.add(st.mine[i] ? 'mine' : 'gem');
              if (!picked) tiles[i].classList.add('ghost');
              tiles[i].setAttribute('aria-label', 'Tile ' + (i + 1) + (st.mine[i] ? ': mine' : ': safe'));
              tiles[i].disabled = true;
            };
            let waiting = null;
            const answer = (value) => { const w = waiting; waiting = null; if (w) w(value); };
            tiles.forEach((b, i) => { b.onclick = () => { if (!st.open[i]) answer(i); }; });
            cash.onclick = () => { if (st.picks > 0) answer(-1); };
            if (!bot) tiles.forEach((b) => { b.disabled = false; });
            ctx.setStatus(bot ? 'Computer is picking tiles…' : ctx.names[p] + ': pick a tile. ' + count + ' of the 25 hide mines.');
            while (!st.done) {
              let choice;
              if (bot) {
                await ctx.wait(750);
                choice = st.picks > 0 && L.cpuMinesCash(st, plan) ? -1 : L.cpuMinesTile(st, rng);
              } else {
                choice = await new Promise((res) => { waiting = res; });
              }
              if (!ctx.alive) return null;
              if (choice === -1) break;
              const safe = L.mines.pick(st, choice);
              paintTile(choice, true);
              if (safe) {
                meter.textContent = x2(st.mult);
                cash.textContent = 'Cash out ' + L.payout(amount, st.mult);
                cash.disabled = bot;
                if (!bot && !st.done) ctx.setStatus('Safe! Next tile would make it ' + x2(L.mines.next(st)) + '. Pick again or cash out.');
              }
            }
            cash.disabled = true;
            for (let i = 0; i < 25; i++) if (!st.open[i]) paintTile(i, false); // show where everything was
            const pay = L.payout(amount, st.mult);
            meter.textContent = st.dead ? 'Boom' : x2(st.mult);
            meter.classList.add(st.dead ? 'lose' : 'win');
            return { staked: amount, pay, note: st.dead ? 'hit a mine after ' + st.picks + ' safe ' + (st.picks === 1 ? 'tile' : 'tiles') : 'cashed out at ' + x2(st.mult) };
          },
        };
      }

      // ----- crash -----
      function crashView(p, bot) {
        const view = ctx.canvas(640, 300);
        const { g, w, h } = view;
        const foot = el('div', 'highroller-row');
        const autoLabel = el('label', 'highroller-auto');
        const auto = el('input');
        auto.type = 'number';
        auto.min = '1.01';
        auto.max = '100';
        auto.step = '0.1';
        auto.placeholder = 'off';
        auto.inputMode = 'decimal';
        auto.disabled = bot;
        autoLabel.append(el('span', '', 'Auto cash-out at'), auto, el('span', '', '×'));
        const cash = btn('primary highroller-cash', 'Cash out');
        cash.disabled = true;
        foot.append(autoLabel, cash);
        panel.append(view.canvas, foot);

        const STEPS = [0.25, 0.5, 1, 2, 5, 10, 20, 50];
        function draw(t, mult, phase, sub) {
          const padL = 46;
          const padR = 16;
          const padT = 16;
          const padB = 18;
          const tMax = Math.max(6, t * 1.15);
          const mMax = Math.max(2, mult * 1.25);
          const X = (s) => padL + (s / tMax) * (w - padL - padR);
          const Y = (q) => h - padB - ((q - 1) / (mMax - 1)) * (h - padT - padB);
          g.clearRect(0, 0, w, h);
          g.fillStyle = colors.card;
          g.fillRect(0, 0, w, h);
          const step = STEPS.find((s) => s >= (mMax - 1) / 4) || 50;
          g.font = '600 12px system-ui, sans-serif';
          g.textAlign = 'right';
          g.textBaseline = 'middle';
          g.lineWidth = 1;
          for (let q = 1; q <= mMax; q += step) {
            g.strokeStyle = colors.line;
            g.beginPath();
            g.moveTo(padL, Y(q));
            g.lineTo(w - padR, Y(q));
            g.stroke();
            g.fillStyle = colors.muted;
            g.fillText((step < 1 ? q.toFixed(2) : q.toFixed(0)) + '×', padL - 6, Y(q));
          }
          const tone = phase === 'lost' ? colors.lose : phase === 'won' ? colors.win : colors.p[p];
          if (t > 0) {
            g.beginPath();
            g.moveTo(X(0), Y(1));
            for (let i = 1; i <= 60; i++) g.lineTo(X((t * i) / 60), Y(L.crash.at((t * i) / 60)));
            g.strokeStyle = tone;
            g.lineWidth = 4;
            g.lineJoin = 'round';
            g.stroke();
            g.lineTo(X(t), Y(1));
            g.closePath();
            g.globalAlpha = 0.14;
            g.fillStyle = tone;
            g.fill();
            g.globalAlpha = 1;
            g.beginPath();
            g.arc(X(t), Y(L.crash.at(t)), 7, 0, Math.PI * 2);
            g.fillStyle = tone;
            g.fill();
          }
          g.textAlign = 'center';
          g.fillStyle = phase === 'idle' ? colors.muted : phase === 'run' ? colors.ink : tone;
          g.font = '800 58px system-ui, sans-serif';
          g.fillText(x2(mult), w / 2, h * 0.36);
          if (sub) {
            g.font = '700 17px system-ui, sans-serif';
            g.fillText(sub, w / 2, h * 0.36 + 44);
          }
        }
        draw(0, 1, 'idle', 'Waiting for launch');

        return {
          go: 'Launch',
          show(plan) { auto.value = plan.cash.toFixed(2); },
          play(amount, plan) {
            const typed = parseFloat(auto.value);
            const target = bot ? plan.cash : typed >= 1.01 ? Math.min(100, Math.round(typed * 100) / 100) : null;
            auto.disabled = true;
            const point = L.crash.point(rng);
            ctx.setStatus(bot ? 'Computer is riding it' + (target ? ' to ' + x2(target) : '') + '…' : ctx.names[p] + ': cash out before it crashes!');
            return new Promise((res) => {
              let t = -0.6; // short hold at 1.00x so an instant crash is readable
              let shown = 1;
              const finish = (mult) => {
                tick = null;
                cash.disabled = true;
                cash.onclick = null;
                const at = Math.max(0, t);
                if (mult) draw(at, mult, 'won', 'Cashed out · it crashed at ' + x2(point));
                else draw(at, point, 'lost', 'Crashed');
                res({ staked: amount, pay: L.payout(amount, mult), note: mult ? 'cashed out at ' + x2(mult) + ' (crash came at ' + x2(point) + ')' : 'crashed at ' + x2(point) });
              };
              cash.onclick = () => { if (shown > 1 && shown < point) finish(shown); };
              if (!bot) cash.focus({ preventScroll: true });
              tick = (dt) => {
                t += dt;
                if (t < 0) { draw(0, 1, 'run', 'Launching…'); return; }
                shown = Math.floor(L.crash.at(t) * 100) / 100;
                if (target && target <= point && shown >= target) { t = Math.log(target) / L.crash.RATE; finish(target); return; }
                if (shown >= point) { t = Math.log(point) / L.crash.RATE; finish(0); return; }
                if (!bot) {
                  cash.disabled = shown <= 1;
                  cash.textContent = 'Cash out ' + L.payout(amount, shown);
                }
                draw(t, shown, 'run', target ? 'Auto cash-out at ' + x2(target) : '');
              };
            });
          },
        };
      }

      // ----- plinko -----
      function plinkoView(p) {
        const view = ctx.canvas(480, 400);
        const { g, w } = view;
        panel.append(view.canvas);
        const ROWS = L.plinko.ROWS;
        const DX = 34;
        const DY = 26;
        const TOP = 46;
        const PEG = 3.5;
        const BALL = 7;
        const SLOT_Y = TOP + ROWS * DY - 6;
        const SLOT_H = 34;
        const pegX = (r, i) => w / 2 + (i - r / 2) * DX;
        const pegY = (r) => TOP + r * DY;
        const slotX = (k) => w / 2 + (k - ROWS / 2) * DX;
        function draw(ball, lit) {
          g.clearRect(0, 0, w, view.h);
          g.fillStyle = colors.card;
          g.fillRect(0, 0, w, view.h);
          g.fillStyle = colors.muted;
          for (let r = 0; r < ROWS; r++) {
            for (let i = 0; i <= r; i++) {
              g.beginPath();
              g.arc(pegX(r, i), pegY(r), PEG, 0, Math.PI * 2);
              g.fill();
            }
          }
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.font = '800 13px system-ui, sans-serif';
          L.plinko.MULT.forEach((mult, k) => {
            const edge = Math.abs(k - ROWS / 2) / (ROWS / 2); // 0 in the middle, 1 at the rim
            const on = lit === k;
            g.globalAlpha = on ? 1 : 0.2 + edge * 0.65;
            g.fillStyle = mult >= 1 ? colors.accent : colors.muted;
            g.beginPath();
            if (g.roundRect) g.roundRect(slotX(k) - DX / 2 + 2, SLOT_Y, DX - 4, SLOT_H, 6);
            else g.rect(slotX(k) - DX / 2 + 2, SLOT_Y, DX - 4, SLOT_H); // older browsers
            g.fill();
            g.globalAlpha = 1;
            if (on) {
              g.lineWidth = 3;
              g.strokeStyle = colors.ink;
              g.stroke();
            }
            g.fillStyle = colors.ink;
            g.fillText(mult < 1 ? String(mult).slice(1) : String(mult), slotX(k), SLOT_Y + SLOT_H / 2 + 1);
          });
          if (ball) {
            g.beginPath();
            g.arc(ball.x, ball.y, BALL, 0, Math.PI * 2);
            g.fillStyle = colors.p[p];
            g.fill();
            g.lineWidth = 2;
            g.strokeStyle = colors.card;
            g.stroke();
          }
        }
        draw(null, -1);

        return {
          go: 'Drop ball',
          show() {},
          async play(amount) {
            const drop = L.plinko.drop(rng);
            ctx.setStatus((youAre(p) ? 'Your' : ctx.names[p] + "'s") + ' ball is falling…');
            // Way-points: above the board, on top of each peg it meets, then the slot.
            const rest = PEG + BALL;
            const pts = [{ x: w / 2, y: 8 }, { x: pegX(0, 0), y: pegY(0) - rest }];
            let k = 0;
            drop.path.forEach((right, r) => {
              k += right;
              pts.push(r < ROWS - 1 ? { x: pegX(r + 1, k), y: pegY(r + 1) - rest } : { x: slotX(k), y: SLOT_Y - BALL });
            });
            const segs = pts.length - 1;
            await animate(0.3 + segs * 0.17, (u) => {
              const f = Math.min(segs - 1e-6, u * segs);
              const i = Math.floor(f);
              const s = f - i;
              const a = pts[i];
              const b = pts[i + 1];
              // falls faster as it goes, with a little hop off each peg
              const hop = i === 0 ? 0 : Math.sin(Math.PI * s) * 7;
              draw({ x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s * s - hop * (1 - s) }, u >= 1 ? drop.slot : -1);
            });
            if (!ctx.alive) return null;
            draw({ x: slotX(drop.slot), y: SLOT_Y - BALL }, drop.slot);
            return { staked: amount, pay: L.payout(amount, drop.mult), note: 'landed on ' + drop.mult + '×' };
          },
        };
      }

      // ----- dice -----
      function diceView(p, bot) {
        let n = 50;
        const read = el('strong', 'highroller-big highroller-roll', '00.00');
        const track = el('div', 'highroller-track');
        const zone = el('i', 'zone');
        const mark = el('i', 'mark');
        mark.hidden = true;
        track.append(zone, mark);
        const pickRow = el('div', 'highroller-row');
        const pick = el('input', 'highroller-slider');
        pick.type = 'range';
        pick.min = '5';
        pick.max = '95';
        pick.step = '1';
        pick.value = '50';
        pick.disabled = bot;
        pick.setAttribute('aria-label', 'Roll under');
        const line = el('span', 'highroller-hint');
        function setN(value) {
          n = value;
          pick.value = String(n);
          zone.style.width = n + '%';
          line.textContent = 'Roll under ' + n + ' · pays ' + x2(L.dice.mult(n)) + ' · ' + n + '% chance';
        }
        pick.addEventListener('input', () => setN(Number(pick.value)));
        pickRow.append(pick);
        panel.append(read, track, pickRow, line);
        setN(50);

        return {
          go: 'Roll',
          show(plan) { setN(plan.n); },
          async play(amount) {
            pick.disabled = true;
            const roll = L.dice.roll(rng);
            ctx.setStatus('Rolling…');
            await animate(0.9, () => { read.textContent = (Math.floor(rng() * 10000) / 100).toFixed(2).padStart(5, '0'); });
            if (!ctx.alive) return null;
            const won = roll < n;
            read.textContent = roll.toFixed(2).padStart(5, '0');
            read.classList.add(won ? 'win' : 'lose');
            mark.hidden = false;
            mark.style.left = roll + '%';
            mark.classList.add(won ? 'win' : 'lose');
            return { staked: amount, pay: won ? L.payout(amount, L.dice.mult(n)) : 0, note: 'rolled ' + roll.toFixed(2) + (won ? ' under ' : ', needed under ') + n };
          },
        };
      }

      // ----- blackjack -----
      function blackjackView(p, bot) {
        const felt = el('div', 'highroller-felt');
        const dealerTag = el('div', 'highroller-tag', 'Dealer');
        const dealerRow = el('div', 'highroller-hand');
        const playerTag = el('div', 'highroller-tag', ctx.names[p]);
        const playerRow = el('div', 'highroller-hand');
        felt.append(dealerTag, dealerRow, playerRow, playerTag);
        const foot = el('div', 'highroller-row highroller-moves');
        const hit = btn('primary', 'Hit');
        const stand = btn('primary', 'Stand');
        const dbl = btn('ghost', 'Double');
        const moves = [hit, stand, dbl];
        moves.forEach((b) => { b.disabled = true; });
        foot.append(hit, stand, dbl);
        panel.append(felt, foot);
        const cardEl = (c, hidden) => {
          const d = el('div', 'highroller-pc' + (hidden ? ' back' : c.s === 1 || c.s === 2 ? ' red' : ''));
          if (hidden) { d.setAttribute('aria-label', 'Face-down card'); return d; }
          d.append(el('b', '', RANKS[c.r]), el('span', '', SUITS[c.s]));
          d.setAttribute('aria-label', RANKS[c.r] + ' of ' + SUIT_NAMES[c.s]);
          return d;
        };

        return {
          go: 'Deal',
          show() {},
          async play(amount, plan, bank) {
            const st = L.bj.start(rng);
            let seenP = 0;
            let seenD = 0;
            let holeUp = false;
            const paint = () => {
              const dealer = st.dealer.slice(0, seenD);
              const mine = st.player.slice(0, seenP);
              dealerRow.textContent = '';
              dealer.forEach((c, i) => dealerRow.append(cardEl(c, i === 1 && !holeUp)));
              playerRow.textContent = '';
              mine.forEach((c) => playerRow.append(cardEl(c, false)));
              const open = holeUp ? dealer : dealer.slice(0, 1);
              dealerTag.textContent = 'Dealer' + (open.length ? ' · ' + L.bj.total(open).total : '');
              playerTag.textContent = ctx.names[p] + (mine.length ? ' · ' + L.bj.total(mine).total : '');
            };
            ctx.setStatus('Dealing…');
            for (const side of ['p', 'd', 'p', 'd']) {
              if (side === 'p') seenP += 1; else seenD += 1;
              paint();
              await ctx.wait(260);
              if (!ctx.alive) return null;
            }
            while (!st.done) {
              const canDouble = st.player.length === 2 && bank.can(amount);
              let move;
              if (bot) {
                ctx.setStatus('Computer is thinking…');
                await ctx.wait(900);
                move = L.bj.advice(st, plan.level, canDouble && !plan.safe);
              } else {
                ctx.setStatus(ctx.names[p] + ': hit, stand' + (canDouble ? ' or double' : '') + '?');
                hit.disabled = stand.disabled = false;
                dbl.disabled = !canDouble;
                move = ['hit', 'stand', 'double'][await press(hit, stand, dbl)];
                moves.forEach((b) => { b.disabled = true; });
              }
              if (!ctx.alive) return null;
              if (move === 'double') bank.add(amount);
              L.bj[move](st, rng);
              seenP = st.player.length;
              paint();
            }
            // Turn the hole card, then show the dealer's draws one at a time.
            await ctx.wait(450);
            if (!ctx.alive) return null;
            holeUp = true;
            paint();
            while (seenD < st.dealer.length) {
              await ctx.wait(550);
              if (!ctx.alive) return null;
              seenD += 1;
              paint();
            }
            const staked = amount * st.factor;
            const words = { blackjack: 'blackjack!', 'dealer blackjack': 'dealer has blackjack', bust: 'bust', 'dealer bust': 'dealer bust', win: 'beat the dealer', lose: 'dealer wins the hand', push: 'push, stake returned' };
            return { staked, pay: L.payout(staked, st.mult), note: words[st.outcome] + (st.factor === 2 ? ' (doubled)' : '') };
          },
        };
      }

      const VIEWS = { mines: minesView, crash: crashView, plinko: plinkoView, dice: diceView, blackjack: blackjackView };

      // ----- match loop -----
      async function run() {
        while (!m.over) {
          const p = L.mover(m);
          const game = L.gameFor(m);
          const bot = ctx.isCpu(p);
          ctx.setTurn(p);
          paintInfo(game);
          panel.textContent = '';
          panel.dataset.game = game;
          const view = VIEWS[game](p, bot);
          go.textContent = view.go;
          slider.max = String(m.stacks[p]);
          setStake(lastStake[p]);
          lockStake(bot);
          let plan = null;
          if (bot) {
            ctx.setStatus('Computer is choosing a stake for ' + NAMES[game] + '…');
            await ctx.wait(900);
            if (!ctx.alive) return;
            plan = L.cpuPlan(m, p, game, ctx.opt.level, rng);
            setStake(plan.stake);
            view.show(plan);
            ctx.setStatus('Computer stakes ' + stake + ' on ' + NAMES[game] + '.');
            await ctx.wait(1000);
          } else {
            ctx.setStatus(ctx.names[p] + ': set ' + (youAre(p) ? 'your' : 'a') + ' stake for ' + NAMES[game] + ', then press ' + view.go + '.');
            await press(go);
          }
          if (!ctx.alive) return;
          lockStake(true);
          lastStake[p] = stake;
          L.commit(m, p, stake);
          paintScores();
          const bank = {
            can: (amount) => m.stacks[p] >= amount,
            add: (amount) => { L.commit(m, p, amount); paintScores(); },
          };
          const r = await view.play(stake, plan, bank);
          if (!r || !ctx.alive) return;
          L.settle(m, p, r.staked, r.pay);
          paintScores();
          paintHistory();
          const net = r.pay - r.staked;
          ctx.setStatus(ctx.names[p] + ': ' + signed(net) + ' chips · ' + r.note + '.');
          await ctx.wait(2200);
          if (!ctx.alive) return;
        }
        const w = m.winner;
        const verb = (i) => (youAre(i) ? ' win' : ' wins');
        if (m.bust != null) {
          ctx.end({ winner: w, text: ctx.names[m.bust] + (youAre(m.bust) ? ' are' : ' is') + ' out of chips — ' + ctx.names[w] + verb(w) + '!' });
        } else if (w == null) {
          ctx.end({ winner: null, text: 'Both finish on ' + m.stacks[0] + ' chips — a draw.' });
        } else {
          ctx.end({ winner: w, text: ctx.names[w] + verb(w) + ', ' + m.stacks[w] + ' chips to ' + m.stacks[1 - w] + '.' });
        }
      }

      // Space cashes out in Crash even when the button has lost focus.
      ctx.on(window, 'keydown', (e) => {
        if (e.code !== 'Space' || e.repeat || e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
        const cash = panel.querySelector('.highroller-cash');
        if (cash && !cash.disabled) { e.preventDefault(); cash.click(); }
      });

      paintScores();
      paintHistory();
      run();
    },
  });
})();
