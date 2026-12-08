// Quick Draw: wait for the signal, then be the first to hit your button. Some rounds try to trick you.
(() => {
  'use strict';

  // ---------- round logic (no DOM; all times in milliseconds) ----------
  const SETTLE = 1200;   // after the first press, how long the slower player has to post a time
  const TIMEOUT = 3000;  // nobody reacts to the signal: replay the round
  const DECOY_MS = 520;  // how long a fake signal stays up
  const DECOYS = 4;      // number of different fake signals the page can draw

  function pickKind(round, rng) {
    if (round <= 1) return 'plain'; // first round is always straight, to learn the signal
    const r = rng();
    return r < 0.45 ? 'plain' : r < 0.75 ? 'decoy' : 'count';
  }

  // A plan is the list of things the page will show, with times measured from the start of the wait.
  function makePlan(kind, rng) {
    const events = [];
    let t;
    if (kind === 'count') {
      t = 900 + rng() * 1300;
      events.push({ t, type: 'dot', n: 1 });
      t += 650 + rng() * 1500;
      events.push({ t, type: 'dot', n: 2 });
      t += 650 + rng() * 1700;
    } else if (kind === 'decoy') {
      const n = 1 + Math.floor(rng() * 2.4);
      t = 1000 + rng() * 1200;
      for (let k = 0; k < n; k++) {
        events.push({ t, type: 'decoy', look: Math.floor(rng() * DECOYS) });
        t += DECOY_MS + 430 + rng() * 1300;
      }
    } else {
      t = 1500 + rng() * 3500;
    }
    events.push({ t, type: 'go' });
    return { kind, events, goAt: t };
  }

  function createMachine(plan) {
    return { kind: plan.kind, phase: 'wait', goT: null, lastFake: null, winner: null, rt: [null, null], until: 0, outcome: null };
  }

  function finish(m, reason, extra) {
    m.phase = 'done';
    m.outcome = Object.assign({ winner: m.winner, reason, rt: m.rt.slice() }, extra);
  }

  // The page reports each thing it actually showed, with the real time it showed it.
  function signal(m, ev, t) {
    if (m.phase !== 'wait') return;
    if (ev.type === 'go') { m.phase = 'go'; m.goT = t; } else m.lastFake = { type: ev.type, t };
  }

  function press(m, i, t) {
    if (m.phase === 'wait') {
      // Too soon: the round goes to the other player. Say what fooled them, if anything did.
      m.winner = 1 - i;
      const fake = m.lastFake && t - m.lastFake.t < 1000 ? m.lastFake.type : null;
      finish(m, 'false', { culprit: i, fell: fake === 'decoy' ? 'decoy' : m.kind === 'count' ? 'count' : 'early' });
    } else if (m.phase === 'go') {
      m.rt[i] = Math.max(0, t - m.goT);
      m.winner = i;
      m.phase = 'settle';
      m.until = t + SETTLE;
    } else if (m.phase === 'settle' && i !== m.winner && m.rt[i] === null) {
      m.rt[i] = Math.max(0, t - m.goT);
      finish(m, 'fast');
    }
  }

  function tick(m, t) {
    if (m.phase === 'go' && t - m.goT >= TIMEOUT) finish(m, 'timeout'); // winner stays null: explicit replay
    else if (m.phase === 'settle' && t >= m.until) finish(m, 'fast');
  }

  const LEVELS = {
    easy: { mean: 420, sd: 90, decoy: 0.14, count: 0.1 },
    normal: { mean: 320, sd: 60, decoy: 0.07, count: 0.05 },
    hard: { mean: 230, sd: 40, decoy: 0.025, count: 0.015 },
  };

  const gauss = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

  // Decides before the round what the computer will react to (index into plan.events) and how fast.
  function cpuPlan(plan, lv, rng) {
    const rt = Math.max(140, lv.mean + gauss(rng) * lv.sd);
    for (let k = 0; k < plan.events.length; k++) {
      const ev = plan.events[k];
      if (ev.type === 'decoy' && rng() < lv.decoy) return { trigger: k, rt };
      if (ev.type === 'dot' && ev.n === 2 && rng() < lv.count) return { trigger: k, rt };
    }
    return { trigger: plan.events.length - 1, rt };
  }

  const Core = { pickKind, makePlan, createMachine, signal, press, tick, cpuPlan, LEVELS, SETTLE, TIMEOUT, DECOY_MS };
  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Core;
    return;
  }

  // ---------- page ----------
  const SHAPE = {
    idle: '<circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="6 9" opacity=".3"/>',
    go: '<circle cx="50" cy="50" r="47" fill="#1faa55"/><text x="50" y="62" text-anchor="middle" font-size="34" font-weight="800" fill="#fff" font-family="system-ui, sans-serif">GO</text>',
    foul: '<path d="M22 22 78 78M78 22 22 78" stroke="currentColor" stroke-width="12" stroke-linecap="round" opacity=".55"/>',
    decoy: [
      '<circle cx="50" cy="50" r="47" fill="#d93a3a"/>',                    // right shape, wrong colour
      '<rect x="8" y="8" width="84" height="84" rx="8" fill="#1faa55"/>',   // right colour, wrong shape
      '<path d="M50 6 96 90H4Z" fill="#f08a24"/>',
      '<path d="M50 3 97 50 50 97 3 50Z" fill="#8e5bd6"/>',
    ],
  };

  Duo.init({
    id: 'reflex',
    title: 'Quick Draw',
    accent: '#c0392b',
    accentDark: '#ff7a59',
    players: ['Left hand', 'Right hand'],
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'target', label: 'First to', value: '5', choices: [['3', '3 rounds'], ['5', '5 rounds'], ['7', '7 rounds']] },
    ],
    help: '<p>Wait for the signal: the screen flashes green and a green circle says GO. First to hit their button takes the round.</p>'
      + '<ul><li>Player 1: <kbd>A</kbd> or tap the left half. Player 2: <kbd>L</kbd> or tap the right half. Against the computer you can tap anywhere.</li>'
      + '<li>Hit your button before the signal and it is a false start: the round goes to your opponent.</li>'
      + '<li><b>Decoy rounds</b> show fakes in the wrong colour or shape. Only the green circle counts.</li>'
      + '<li><b>Count rounds</b> light three dots one by one. Go on the third.</li></ul>',
    start(ctx) {
      const target = Number(ctx.opt.target) || 5;
      const lv = LEVELS[ctx.opt.level] || LEVELS.normal;
      const score = [0, 0];
      let round = 0;
      let token = 0;      // bumps every round so timers from an old round do nothing
      let phase = 'intro';
      let m = null;
      let t0 = 0;
      let bot = null;
      let firstShown = false;

      const arena = ctx.el('div', 'reflex-arena');
      const half = [0, 1].map((i) => {
        const h = ctx.el('div', 'reflex-half p' + i);
        const key = ctx.el('span', 'reflex-key', ctx.isCpu(i) ? 'Computer' : ctx.coarse ? 'Tap' : i === 0 ? 'A' : 'L');
        const time = ctx.el('b', 'reflex-time');
        h.append(key, time);
        arena.append(h);
        return { h, time };
      });
      const mid = ctx.el('div', 'reflex-mid');
      const twist = ctx.el('div', 'reflex-twist');
      const sig = ctx.el('div', 'reflex-signal');
      const dots = ctx.el('div', 'reflex-dots');
      const dot = [0, 1, 2].map(() => { const d = ctx.el('i'); dots.append(d); return d; });
      const msg = ctx.el('div', 'reflex-msg');
      mid.append(twist, sig, dots, msg);
      arena.append(mid);
      ctx.stage.append(arena);

      const show = (svg) => { sig.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + svg + '</svg>'; };
      const elapsed = () => performance.now() - t0;
      const verb = (i, a, b) => ctx.names[i] + ' ' + (ctx.names[i] === 'You' ? a : b);

      // Pointer events fire once per finger, so two players can hit at the same instant.
      ctx.on(arena, 'pointerdown', (e) => {
        e.preventDefault();
        const r = arena.getBoundingClientRect();
        hit(ctx.cpu || e.clientX < r.left + r.width / 2 ? 0 : 1);
      });
      ctx.on(arena, 'contextmenu', (e) => e.preventDefault());
      ctx.on(window, 'keydown', (e) => {
        if (e.repeat || document.querySelector('dialog[open]')) return;
        if (e.code === 'KeyA') hit(0);
        else if (e.code === 'KeyL' && !ctx.cpu) hit(1);
      });

      ctx.setScore(0, 0);
      ctx.setScore(1, 0);
      ctx.setTurn(null);

      function hit(i) {
        if (phase !== 'live') return;
        press(m, i, elapsed());
        half[i].h.classList.add('hit');
        update();
      }

      function update() {
        if (phase !== 'live') return;
        if (m.winner !== null && m.phase === 'settle' && !firstShown) {
          firstShown = true;
          half[m.winner].time.textContent = Math.round(m.rt[m.winner]) + ' ms';
          msg.textContent = verb(m.winner, 'were', 'was') + ' first!';
        }
        if (m.phase === 'done') endRound(m.outcome);
      }

      function startRound() {
        token += 1;
        const mine = token;
        round += 1;
        phase = 'intro';
        firstShown = false;
        const kind = pickKind(round, Math.random);
        const plan = makePlan(kind, Math.random);
        arena.dataset.state = 'intro';
        half.forEach((h) => { h.time.textContent = ''; h.h.classList.remove('hit', 'won'); });
        dot.forEach((d) => { d.className = ''; });
        dots.hidden = kind !== 'count';
        show(SHAPE.idle);
        ctx.setTurn(null);
        twist.textContent = kind === 'decoy' ? 'Decoy round' : kind === 'count' ? 'Count round' : 'Round ' + round;
        msg.textContent = kind === 'decoy' ? 'Ignore the fakes. Only the green circle counts.'
          : kind === 'count' ? 'Go when the third dot lights.' : 'Get ready…';
        ctx.setStatus('Round ' + round + ' · first to ' + target);

        ctx.after(kind === 'plain' ? 1100 : 2300, () => {
          if (mine !== token) return;
          phase = 'live';
          m = createMachine(plan);
          bot = ctx.cpu ? cpuPlan(plan, lv, Math.random) : null;
          t0 = performance.now();
          arena.dataset.state = 'wait';
          msg.textContent = 'Wait for it…';
          plan.events.forEach((ev, k) => ctx.after(ev.t, () => { if (mine === token) fire(ev, k, mine); }));
        });
      }

      function fire(ev, k, mine) {
        if (phase !== 'live' || m.phase !== 'wait') return;
        if (ev.type === 'decoy') {
          show(SHAPE.decoy[ev.look % SHAPE.decoy.length]);
          ctx.after(DECOY_MS, () => { if (mine === token && phase === 'live' && m.phase === 'wait') show(SHAPE.idle); });
        } else if (ev.type === 'dot') {
          dot[ev.n - 1].className = 'on';
        } else {
          if (m.kind === 'count') dot[2].className = 'on go';
          show(SHAPE.go);
          arena.dataset.state = 'go';
          msg.textContent = 'GO!';
        }
        signal(m, ev, elapsed()); // stamped after the DOM change, so reaction times start from what was shown
        if (bot && bot.trigger === k) ctx.after(bot.rt, () => { if (mine === token) hit(1); });
      }

      function endRound(o) {
        phase = 'result';
        token += 1; // cancels anything still scheduled for this round
        const mine = token;
        if (o.reason === 'timeout') {
          arena.dataset.state = 'intro';
          show(SHAPE.idle);
          msg.textContent = 'Nobody moved. Same round again.';
          round -= 1;
        } else {
          const w = o.winner;
          score[w] += 1;
          ctx.setScore(w, score[w]);
          ctx.setTurn(w);
          half[w].h.classList.add('won');
          if (o.reason === 'false') {
            arena.dataset.state = 'foul';
            show(SHAPE.foul);
            half[o.culprit].time.textContent = 'Too soon';
            const why = o.fell === 'decoy' ? 'fell for the decoy' : o.fell === 'count' ? 'jumped the count' : 'jumped the gun';
            msg.textContent = ctx.names[o.culprit] + ' ' + why + '. Round to ' + ctx.names[w] + '.';
          } else {
            arena.dataset.state = 'result';
            half.forEach((h, i) => { h.time.textContent = o.rt[i] === null ? '—' : Math.round(o.rt[i]) + ' ms'; });
            const gap = o.rt[1 - w] === null ? '' : ' by ' + Math.round(o.rt[1 - w] - o.rt[w]) + ' ms';
            msg.textContent = verb(w, 'win', 'wins') + ' the round' + gap + '.';
          }
        }
        if (score[0] >= target || score[1] >= target) {
          ctx.end({ winner: score[0] >= target ? 0 : 1 });
          return;
        }
        ctx.after(o.reason === 'timeout' ? 1500 : 2400, () => { if (mine === token) startRound(); });
      }

      ctx.onFrame(() => {
        if (phase !== 'live') return;
        tick(m, elapsed());
        update();
      });

      startRound();
    },
  });
})();
