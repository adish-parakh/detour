(() => {
  'use strict';

  // ---------- rules: scoring, when the shootout ends, and saves (no DOM, so node can test it) ----------

  // Goal coordinates: tx runs -1 (left post) to 1 (right post), ty runs 0 (grass) to 1 (crossbar).
  // Zones are numbered row * 3 + col; row 0 = high, row 1 = low; col 0 = left, 1 = centre, 2 = right.
  const ZONE_X = [-0.62, 0, 0.62];
  const ZONE_Y = [0.7, 0.24];
  const REACH_X = 0.31, REACH_Y = 0.26;
  const HALF_W = 210;      // half the goal mouth in canvas pixels
  const AIM_RISE = 225;    // pixels from the ball up to the middle of the goal
  const DIVE_TIME = 0.22;  // seconds a keeper needs for a full-stretch dive
  const STAND = 4;         // the zone a keeper covers when they never dive (centre low)

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const gauss = (rng) => {
    let u = 0;
    while (!u) u = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  };

  const newMatch = (first = 0) => ({ first, kicks: [[], []] });
  const goals = (m, i) => m.kicks[i].filter(Boolean).length;
  const kicker = (m) => (m.kicks[0].length === m.kicks[1].length ? m.first : 1 - m.first);
  const record = (m, scored) => { m.kicks[kicker(m)].push(!!scored); };
  const suddenDeath = (m) => m.kicks[0].length >= 5 && m.kicks[1].length >= 5;

  // Winner (0 or 1) once the shootout is decided, otherwise null.
  function verdict(m) {
    const a = goals(m, 0), b = goals(m, 1), na = m.kicks[0].length, nb = m.kicks[1].length;
    if (na <= 5 && nb <= 5) {
      // Best of five: over as soon as one side cannot be caught with the kicks the other has left.
      if (a > b + (5 - nb)) return 0;
      if (b > a + (5 - na)) return 1;
      return null;
    }
    // Sudden death: compare only after both have taken the same number of kicks.
    if (na === nb && a !== b) return a > b ? 0 : 1;
    return null;
  }

  // power 0..1 lifts the ball from the grass to the crossbar; any more and it sails over.
  // curve (-1..1, positive = swipe bowed out to the right) swings the ball back the other way.
  const makeShot = (aimTx, power, curve) => ({ tx: aimTx - curve * 0.12, ty: 0.04 + power, power, curve });
  const flightTime = (power) => 0.85 - 0.4 * clamp(power, 0, 1.2);

  function classify(shot) {
    if (shot.ty > 1.04) return 'over';
    if (Math.abs(shot.tx) > 1.04) return 'wide';
    if (shot.ty > 1) return 'bar';
    if (Math.abs(shot.tx) > 1) return 'post';
    return 'on';
  }

  const zoneOf = (tx, ty) => (ty >= 0.47 ? 0 : 3) + (tx < -0.31 ? 0 : tx > 0.31 ? 2 : 1);
  // Harder shots give the keeper less time, so they reach a little less far.
  const reachScale = (power) => 1.12 - 0.22 * clamp(power, 0, 1);
  // A dive started late covers only part of the distance.
  const diveScale = (secondsLeft) => clamp(secondsLeft / DIVE_TIME, 0, 1);

  // zone = where the keeper dived (null = nowhere); timing 0..1 scales the reach of a late dive.
  function resolve(shot, zone, timing = 1) {
    const where = classify(shot);
    if (where !== 'on') return { result: 'missed', detail: where };
    if (zone != null) {
      const s = reachScale(shot.power) * timing;
      const dx = Math.abs(shot.tx - ZONE_X[zone % 3]), dy = Math.abs(shot.ty - ZONE_Y[zone < 3 ? 0 : 1]);
      if (dx <= REACH_X * s && dy <= REACH_Y * s) return { result: 'saved', detail: 'saved' };
    }
    return { result: 'goal', detail: 'goal' };
  }

  // Turns a swipe (points with x, y in canvas pixels and t in ms) into a shot, or null if it was no kick.
  function swipeShot(pts) {
    if (!pts || pts.length < 2) return null;
    const a = pts[0], b = pts[pts.length - 1];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len < 24 || dy > -12) return null; // has to travel up the pitch
    const seconds = Math.max(0.06, (b.t - a.t) / 1000);
    const flick = clamp(0.8 + len / seconds / 3000, 0.8, 1.15); // a quick flick adds a bit of lift
    const power = clamp((len / 200) * flick, 0.05, 1.3);
    const aimTx = clamp((AIM_RISE * dx) / -dy / HALF_W, -1.6, 1.6);
    // Bend = how far the finger strayed from the straight line between start and end.
    let dev = 0;
    for (const p of pts) {
      const c = ((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
      if (Math.abs(c) > Math.abs(dev)) dev = c;
    }
    let curve = clamp((-dev / len) * 5, -1, 1);
    if (Math.abs(curve) < 0.15) curve = 0;
    return makeShot(aimTx, power, curve);
  }

  const KICK = {
    easy: { side: 0.5, spread: 0.2, centre: 0.25, low: [0.3, 0.1], high: [0.6, 0.1], sky: 0.08 },
    normal: { side: 0.66, spread: 0.15, centre: 0.2, low: [0.2, 0.08], high: [0.72, 0.1], sky: 0.05 },
    hard: { side: 0.8, spread: 0.09, centre: 0.15, low: [0.15, 0.06], high: [0.8, 0.07], sky: 0.03 },
  };
  function cpuShot(level, rng) {
    const k = KICK[level] || KICK.normal;
    const side = rng() < k.centre ? 0 : rng() < 0.5 ? -1 : 1;
    const tx = side * k.side + gauss(rng) * k.spread * (side ? 1 : 1.3);
    const h = rng() < 0.5 ? k.low : k.high;
    // Now and then even the computer leans back and skies it.
    const power = rng() < k.sky ? 1.03 + rng() * 0.15 : clamp(h[0] + gauss(rng) * h[1], 0.03, 1.2);
    return { tx, ty: 0.04 + power, power, curve: clamp(gauss(rng) * 0.25, -0.6, 0.6), side };
  }

  const READ = { easy: 0.04, normal: 0.14, hard: 0.2 };
  // history = how often the human has put the ball in each zone so far.
  function cpuKeeperZone(level, history, shot, rng) {
    const right = zoneOf(clamp(shot.tx, -1, 1), clamp(shot.ty, 0, 1));
    // A slow roller is easy to read, and sometimes the keeper simply guesses right.
    if (level !== 'easy' && shot.power < 0.22 && rng() < 0.8) return right;
    if (rng() < (READ[level] || 0)) return right;
    const weight = (z) => (level === 'hard' ? 0.6 + 2 * history[z] : level === 'normal' ? 1 + 0.5 * history[z] : 1);
    let total = 0;
    for (let z = 0; z < 6; z++) total += weight(z);
    let r = rng() * total;
    for (let z = 0; z < 6; z++) {
      r -= weight(z);
      if (r < 0) return z;
    }
    return 5;
  }

  const logic = {
    ZONE_X, ZONE_Y, REACH_X, REACH_Y, STAND, newMatch, goals, kicker, record, suddenDeath, verdict, makeShot, flightTime,
    classify, zoneOf, reachScale, diveScale, resolve, swipeShot, cpuShot, cpuKeeperZone,
  };

  // ---------- the game on screen ----------

  const W = 600, H = 440;
  const CX = 300, GX0 = CX - HALF_W, GX1 = CX + HALF_W, GTOP = 92, GBOT = 242, GH = GBOT - GTOP;
  const BALL = { x: CX, y: 392 };
  const TAU = Math.PI * 2;
  const ZONE_KEYS = { KeyQ: 0, KeyW: 1, KeyE: 2, KeyA: 3, KeyS: 4, KeyD: 5 };
  // Online, the second player's W A S D reach the game as arrow keys.
  const ZONE_KEYS_ONLINE = Object.assign({ ArrowUp: 1, ArrowLeft: 3, ArrowDown: 4, ArrowRight: 5 }, ZONE_KEYS);
  const DETAIL = { over: 'Over the bar', wide: 'Wide', bar: 'Off the crossbar', post: 'Off the post' };
  const toScreen = (tx, ty) => ({ x: CX + tx * HALF_W, y: GBOT - ty * GH });
  const ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
  // Remembered across games in this visit so the hard keeper can learn a player's favourite corner.
  const habits = [0, 0, 0, 0, 0, 0];

  Duo.init({
    id: 'shootout',
    title: 'Penalty Shootout',
    accent: '#2c8a4a',
    accentDark: '#52c47c',
    players: ['Rose', 'Blue'],
    keys: true,
    firstMove: true,
    options: [{ id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] }],
    logic,
    help:
      '<p>Take turns as kicker and keeper. Five kicks each; if it is still level, it goes to sudden death.</p>' +
      '<ul>' +
      '<li><b>Kick:</b> swipe from the ball toward the goal. Direction is your aim, a longer or quicker swipe lifts the ball higher, and too much sends it over the bar. Bend the swipe to curl the shot.</li>' +
      '<li><b>Keyboard kick:</b> press <kbd>Space</kbd> or <kbd>Enter</kbd> to start, again to stop the aim marker, and once more to stop the power bar.</li>' +
      '<li><b>Keeper, 2 players:</b> before the kick, the keeper secretly picks one of six dives (the device is passed over and back; online, the kicker\'s screen is covered meanwhile). The dive saves the shot if the ball ends up within reach.</li>' +
      '<li><b>Keeper, vs Computer:</b> tap or click where to dive as the computer shoots. Watch the run-up for a hint, and do not leave it too late.</li>' +
      '<li>Dive keys: <kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> high, <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> low.</li>' +
      '<li>Shots tight to a post or just under the bar are out of reach even for a keeper who guesses right.</li>' +
      '</ul>',
    start(ctx) {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      const col = [v('--p0'), v('--p1')];
      const ink = v('--ink'), card = v('--card'), line = v('--line'), muted = v('--muted');
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      const pal = dark
        ? { stand: ['#141b27', '#1d2635'], board: '#263246', grass: ['#246a3e', '#1f5f37'], chalk: 'rgba(235,240,235,.75)', frame: '#e6e6e0', net: 'rgba(230,235,240,.32)' }
        : { stand: ['#4d5d75', '#66768e'], board: '#39465a', grass: ['#43a05b', '#3a9351'], chalk: 'rgba(255,255,255,.9)', frame: '#fbfbf7', net: 'rgba(255,255,255,.55)' };
      const level = ctx.opt.level;

      const { canvas, g, point } = ctx.canvas(W, H);
      canvas.classList.add('shootout-canvas');
      canvas.setAttribute('aria-label', 'Penalty area');

      const m = logic.newMatch(ctx.first);
      const sc = { keeper: 1, kicker: 0, dive: null, ball: { mode: 'rest' }, ripple: null, msg: null, runner: null, pick: false, hint: false, swipe: null, kb: null };
      let now = 0, want = null, textScale = 1;
      const waiters = [];
      // Game-clock sleep, so the story and the animation can never drift apart.
      const sleep = (s) => new Promise((res) => waiters.push({ at: now + s, res }));
      const measure = () => { textScale = clamp(W / (canvas.clientWidth || W), 1, 1.9); };
      ctx.on(window, 'resize', measure);
      const font = (px, weight) => `${weight || 700} ${Math.round(px * textScale)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const crowd = Array.from({ length: 150 }, (_, i) => [Math.random() * W, 8 + Math.random() * 100, i % 5]);
      const who = (i, verb) => (ctx.names[i] === 'You' ? 'You ' + verb : ctx.names[i] + ' ' + verb + 's');

      // Online both players share this page: the host's own input is real, the guest's is replayed
      // (and their keys arrive as the arrows and Enter). Only the player whose move it is may make it.
      const zoneKeys = ctx.online ? ZONE_KEYS_ONLINE : ZONE_KEYS;
      const seatOf = (e) => (e.isTrusted || /^(Key[WASD]|Space)$/.test(e.code || '') ? 0 : 1);
      const mine = (e, i) => !ctx.online || seatOf(e) === i;

      function showScores() {
        [0, 1].forEach((i) => ctx.setScore(i, logic.goals(m, i)));
      }

      // ---------- one kick, start to finish ----------

      async function playKick() {
        const k = logic.kicker(m), kp = 1 - k;
        Object.assign(sc, { keeper: kp, kicker: k, dive: null, ball: { mode: 'rest' }, ripple: null, msg: null, runner: null, pick: false, hint: false, swipe: null, kb: null });
        ctx.setTurn(k);
        const round = logic.suddenDeath(m) ? 'Sudden death' : 'Kick ' + (m.kicks[k].length + 1) + ' of 5';
        let shot, zone = null, timing = 1;

        if (ctx.isCpu(k)) {
          // The player keeps goal in real time.
          shot = logic.cpuShot(level, Math.random);
          // An extra second before the opening kick, so a player who has just started is ready to dive.
          const opening = !m.kicks[0].length && !m.kicks[1].length;
          const delay = 0.6 + Math.random() * 0.7 + (opening ? 1 : 0), runUp = 0.9;
          const kickAt = now + delay + runUp, T = logic.flightTime(shot.power);
          // The tell: most of the time the kicker leans toward the side they are about to hit.
          sc.runner = { t0: now + delay, runUp, lean: Math.random() < 0.75 ? shot.side : 0 };
          sc.hint = true;
          ctx.setStatus(round + ' · Computer shoots. Tap where to dive!');
          let tap = null;
          want = {
            type: 'zone',
            fn(z) {
              if (tap || now >= kickAt + T - 0.03) return;
              tap = { zone: z, at: now };
              sc.dive = { zone: z, t0: Math.max(now, kickAt), dur: 0.26 };
            },
          };
          await sleep(delay + runUp);
          sc.ball = { mode: 'fly', t0: now, T, shot };
          await sleep(T);
          want = null;
          sc.hint = false;
          if (tap) {
            zone = tap.zone;
            timing = tap.at <= kickAt ? 1 : logic.diveScale(kickAt + T - tap.at);
          } else {
            // No dive: the keeper only stops what comes more or less straight at them.
            zone = logic.STAND;
            timing = 0.6;
          }
        } else {
          if (!ctx.cpu) {
            ctx.setStatus(round + ' · ' + ctx.names[kp] + ' picks a dive in secret.');
            // Online the text is read by the kicker, whose screen is covered while the keeper chooses.
            await ctx.handoff(kp, ctx.online ? round + ' · ' + ctx.names[kp] + ' is picking a dive in secret. You shoot as soon as they are set.'
              : 'You are in goal. Pick your dive in secret.');
            if (!ctx.alive) return;
            sc.pick = true;
            zone = await new Promise((res) => { want = { type: 'zone', fn: res }; });
            want = null;
            sc.pick = false;
            // The choice stays in `zone` and is not drawn until the dive, so online both can watch from here on.
            if (ctx.online) ctx.share();
            else await ctx.handoff(k, 'The keeper is set. Step up and take your kick.');
            if (!ctx.alive) return;
          }
          ctx.setStatus(round + ' · ' + (ctx.online ? ctx.names[kp] + ' is set. ' : '') + who(k, 'shoot') + ': swipe from the ball toward the goal.');
          shot = await new Promise((res) => { want = { type: 'kick', fn: res }; });
          want = null;
          sc.swipe = null;
          sc.kb = null;
          if (ctx.cpu) {
            zone = logic.cpuKeeperZone(level, habits, shot, Math.random);
            if (logic.classify(shot) === 'on') habits[logic.zoneOf(shot.tx, shot.ty)] += 1;
          }
          const T = logic.flightTime(shot.power);
          sc.ball = { mode: 'fly', t0: now, T, shot };
          sc.dive = { zone, t0: now + 0.05, dur: Math.min(0.3, T - 0.05) };
          await sleep(T);
        }
        if (!ctx.alive) return;

        const res = logic.resolve(shot, zone, timing);
        const hit = toScreen(shot.tx, shot.ty);
        sc.ball = { mode: 'after', t0: now, kind: res.detail, shot, side: Math.sign(shot.tx - (zone == null ? 0 : logic.ZONE_X[zone % 3])) || (Math.random() < 0.5 ? -1 : 1) };
        if (res.result === 'goal') sc.ripple = { x: hit.x, y: hit.y, t0: now };
        sc.msg = {
          text: res.result === 'goal' ? 'GOAL!' : res.result === 'saved' ? 'SAVED!' : 'MISSED!',
          sub: DETAIL[res.detail] || '',
          c: res.result === 'goal' ? col[k] : res.result === 'saved' ? col[kp] : card,
          t0: now,
        };
        logic.record(m, res.result === 'goal');
        showScores();
        ctx.setStatus(res.result === 'goal' ? who(k, 'score') + '!' : res.result === 'saved' ? who(kp, 'save') + ' it!' : (ctx.names[k] === 'You' ? 'You miss.' : ctx.names[k] + ' misses.'));
        await sleep(1.5);
        if (!ctx.alive) return;
        const winner = logic.verdict(m);
        if (winner != null) {
          ctx.setTurn(null);
          const score = logic.goals(m, winner) + '–' + logic.goals(m, 1 - winner);
          ctx.setStatus('Full time.');
          ctx.end({ winner, text: (ctx.names[winner] === 'You' ? 'You win' : ctx.names[winner] + ' wins') + ' the shootout ' + score + '!' });
          return;
        }
        playKick();
      }

      // ---------- input ----------

      // Any tap counts: thirds of the goal across, upper or lower half by height.
      const zoneAt = (p) => (p.y < (GTOP + GBOT) / 2 ? 0 : 3) + (p.x < GX0 + (HALF_W * 2) / 3 ? 0 : p.x > GX1 - (HALF_W * 2) / 3 ? 2 : 1);

      ctx.on(canvas, 'pointerdown', (e) => {
        if (!want) return;
        if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
        const p = point(e);
        e.preventDefault();
        if (want.type === 'zone') { if (mine(e, sc.keeper)) want.fn(zoneAt(p)); return; }
        if (!mine(e, sc.kicker)) return;
        sc.kb = null;
        sc.swipe = { id: e.pointerId, pts: [{ x: p.x, y: p.y, t: e.timeStamp }] };
        canvas.setPointerCapture(e.pointerId);
      });
      ctx.on(canvas, 'pointermove', (e) => {
        if (!sc.swipe || e.pointerId !== sc.swipe.id) return;
        const p = point(e);
        sc.swipe.pts.push({ x: p.x, y: p.y, t: e.timeStamp });
      });
      ctx.on(canvas, 'pointerup', (e) => {
        if (!sc.swipe || e.pointerId !== sc.swipe.id) return;
        const p = point(e);
        sc.swipe.pts.push({ x: p.x, y: p.y, t: e.timeStamp });
        const shot = logic.swipeShot(sc.swipe.pts);
        sc.swipe = null;
        if (shot && want && want.type === 'kick') want.fn(shot);
      });
      ctx.on(canvas, 'pointercancel', () => { sc.swipe = null; });

      ctx.on(window, 'keydown', (e) => {
        if (!want || e.repeat || document.querySelector('dialog[open]')) return;
        if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
        if (want.type === 'zone') {
          if (e.code in zoneKeys && mine(e, sc.keeper)) { want.fn(zoneKeys[e.code]); e.preventDefault(); }
          return;
        }
        if ((e.code !== 'Space' && e.code !== 'Enter') || !mine(e, sc.kicker)) return;
        e.preventDefault();
        if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
        if (sc.swipe) return;
        if (!sc.kb) sc.kb = { stage: 0, t0: now, tx: 0, power: 0 };
        else if (sc.kb.stage === 0) Object.assign(sc.kb, { stage: 1, t0: now });
        else want.fn(logic.makeShot(sc.kb.tx, sc.kb.power, 0));
      });

      // ---------- drawing ----------

      function drawScene() {
        const stand = g.createLinearGradient(0, 0, 0, 140);
        stand.addColorStop(0, pal.stand[0]);
        stand.addColorStop(1, pal.stand[1]);
        g.fillStyle = stand;
        g.fillRect(0, 0, W, 140);
        const tones = dark ? ['#3a4658', '#4a3f55', '#35505a', '#56503c', '#2f3b4c'] : ['#dfe5ee', '#f0c9d6', '#c5d6f5', '#f3e3b6', '#aab6c8'];
        crowd.forEach(([x, y, t]) => {
          g.fillStyle = tones[t];
          g.fillRect(x, y, 5, 5);
        });
        g.fillStyle = pal.board;
        g.fillRect(0, 118, W, 22);
        // Mown stripes, getting wider toward the camera.
        let y = 140, band = 14, i = 0;
        while (y < H) {
          g.fillStyle = pal.grass[i++ % 2];
          g.fillRect(0, y, W, band + 1);
          y += band;
          band *= 1.32;
        }
        g.strokeStyle = pal.chalk;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, GBOT);
        g.lineTo(W, GBOT);
        g.moveTo(GX0 - 50, GBOT);
        g.lineTo(GX0 - 120, GBOT + 58);
        g.lineTo(GX1 + 120, GBOT + 58);
        g.lineTo(GX1 + 50, GBOT);
        g.stroke();
        g.fillStyle = pal.chalk;
        g.beginPath();
        g.ellipse(BALL.x, BALL.y + 12, 9, 3.5, 0, 0, TAU);
        g.fill();
      }

      function drawNet() {
        // The back of the net is a smaller rectangle; a goal makes it bulge and settle.
        const bx0 = GX0 + 22, bx1 = GX1 - 22, by0 = GTOP + 16, by1 = GBOT - 12;
        const rp = sc.ripple;
        const tau = rp ? now - rp.t0 : 9;
        const amp = rp && tau < 1.6 ? 13 * Math.exp(-3 * tau) * Math.cos(15 * tau) : 0;
        const ix = rp ? bx0 + ((rp.x - GX0) / (GX1 - GX0)) * (bx1 - bx0) : 0;
        const iy = rp ? by0 + ((rp.y - GTOP) / GH) * (by1 - by0) : 0;
        const node = (c, r) => {
          const x = bx0 + ((bx1 - bx0) * c) / 16, y = by0 + ((by1 - by0) * r) / 7;
          if (!amp) return [x, y];
          const d2 = (x - ix) ** 2 + (y - iy) ** 2, wgt = amp * Math.exp(-d2 / 5200);
          return [x + Math.sign(x - ix) * wgt * 0.35, y - wgt * 0.7];
        };
        g.strokeStyle = pal.net;
        g.lineWidth = 1;
        g.beginPath();
        for (let c = 0; c <= 16; c++) for (let r = 0; r <= 7; r++) { const [x, y] = node(c, r); if (r) g.lineTo(x, y); else g.moveTo(x, y); }
        for (let r = 0; r <= 7; r++) for (let c = 0; c <= 16; c++) { const [x, y] = node(c, r); if (c) g.lineTo(x, y); else g.moveTo(x, y); }
        // Roof and side panels joining the frame to the back of the net.
        for (let c = 0; c <= 16; c += 2) { g.moveTo(GX0 + ((GX1 - GX0) * c) / 16, GTOP); g.lineTo(...node(c, 0)); }
        for (let r = 1; r <= 7; r += 2) {
          g.moveTo(GX0, GTOP + (GH * r) / 7);
          g.lineTo(...node(0, r));
          g.moveTo(GX1, GTOP + (GH * r) / 7);
          g.lineTo(...node(16, r));
        }
        g.stroke();
      }

      function drawFrame() {
        g.strokeStyle = pal.frame;
        g.lineWidth = 6;
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(GX0, GBOT);
        g.lineTo(GX0, GTOP);
        g.lineTo(GX1, GTOP);
        g.lineTo(GX1, GBOT);
        g.stroke();
      }

      function drawKeeper() {
        const z = sc.dive ? sc.dive.zone : null;
        const d = sc.dive ? ease((now - sc.dive.t0) / sc.dive.dur) : 0;
        const side = z == null ? 0 : (z % 3) - 1, high = z != null && z < 3;
        // Where the body ends up and how far it tips over for each kind of dive.
        const tx = side * HALF_W * (high ? 0.5 : 0.42);
        const ty = side ? (high ? -85 : -26) : high ? -76 : -40;
        const rot = side * (high ? 0.96 : 1.43);
        const sway = sc.dive ? 0 : Math.sin(now * 5) * 5;
        g.save();
        g.translate(CX + sway + tx * d, GBOT - 50 + (ty + 50) * d - Math.sin(Math.PI * d) * (side ? 14 : 0));
        g.rotate(rot * d);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        const c = col[sc.keeper];
        // Arms go from a ready stance to full stretch (or down low for a centre-low block).
        const reach = side || high ? [8, -58] : [22, 12];
        const hx = 24 + (reach[0] - 24) * d, hy = 0 + (reach[1] - 0) * d;
        const crouch = !side && !high ? 8 * d : 0;
        g.strokeStyle = ink;
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(-6, 14);
        g.lineTo(-10 - crouch, 32);
        g.lineTo(-9, 50 - crouch);
        g.moveTo(6, 14);
        g.lineTo(10 + crouch, 32);
        g.lineTo(9, 50 - crouch);
        g.stroke();
        g.strokeStyle = c;
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(-11, -18);
        g.lineTo(-hx, hy);
        g.moveTo(11, -18);
        g.lineTo(hx, hy);
        g.stroke();
        g.fillStyle = c;
        g.beginPath();
        g.roundRect(-12, -24, 24, 40, 7);
        g.fill();
        g.fillStyle = '#eacdac';
        g.beginPath();
        g.arc(0, -33, 9, 0, TAU);
        g.fill();
        g.fillStyle = '#f6f4ec';
        g.strokeStyle = ink;
        g.lineWidth = 1;
        [-hx, hx].forEach((x) => {
          g.beginPath();
          g.arc(x, hy, 5.5, 0, TAU);
          g.fill();
          g.stroke();
        });
        g.restore();
      }

      // Ball centre, radius and opacity for the current moment.
      function ballState() {
        const b = sc.ball;
        if (b.mode === 'rest') return { x: BALL.x, y: BALL.y, r: 15, a: 1, gx: BALL.x, gy: BALL.y + 12 };
        const end = toScreen(b.shot.tx, b.shot.ty);
        const dx = end.x - BALL.x, dy = end.y - BALL.y, len = Math.hypot(dx, dy);
        if (b.mode === 'fly') {
          const t = clamp((now - b.t0) / b.T, 0, 1), u = 1 - (1 - t) ** 1.5;
          // A bent swipe bows the flight out to one side before it comes back.
          const mx = (BALL.x + end.x) / 2 + b.shot.curve * 80, my = (BALL.y + end.y) / 2 - 16;
          const x = (1 - u) ** 2 * BALL.x + 2 * u * (1 - u) * mx + u * u * end.x;
          const y = (1 - u) ** 2 * BALL.y + 2 * u * (1 - u) * my + u * u * end.y;
          return { x, y, r: 15 - 8.5 * u ** 0.8, a: 1, gx: x, gy: BALL.y + 12 + (GBOT - BALL.y - 12) * u };
        }
        const tau = now - b.t0;
        if (b.kind === 'goal') {
          const s = Math.min(tau * 70, 12);
          return { x: end.x + (dx / len) * s, y: Math.min(GBOT - 12, end.y + (dy / len) * s + 260 * tau * tau), r: 6, a: 1 };
        }
        if (b.kind === 'saved') {
          return { x: end.x + b.side * 110 * tau, y: Math.min(GBOT + 14, end.y - 70 * tau + 330 * tau * tau), r: 6.5 + Math.min(tau, 1) * 2.5, a: 1 };
        }
        if (b.kind === 'over' || b.kind === 'wide') {
          return { x: end.x + (dx / len) * 190 * tau, y: end.y + (dy / len) * 190 * tau, r: Math.max(3, 6.5 - 4 * tau), a: clamp(1 - tau / 0.9, 0, 1) };
        }
        // Off the woodwork: it comes back out toward the camera.
        const out = b.kind === 'post' ? -Math.sign(b.shot.tx) : b.side * 0.4;
        return { x: end.x + out * 70 * tau, y: Math.min(GBOT + 40, end.y - 60 * tau + 420 * tau * tau), r: 6.5 + Math.min(tau, 1) * 4, a: 1 };
      }

      function drawBall() {
        const s = ballState();
        if (s.a <= 0) return;
        g.globalAlpha = s.a;
        if (s.gx != null) {
          g.fillStyle = 'rgba(0,0,0,.22)';
          g.beginPath();
          g.ellipse(s.gx, s.gy, s.r * 0.95, s.r * 0.3, 0, 0, TAU);
          g.fill();
        }
        g.fillStyle = '#fbfaf5';
        g.strokeStyle = '#1b222c';
        g.lineWidth = 1.4;
        g.beginPath();
        g.arc(s.x, s.y, s.r, 0, TAU);
        g.fill();
        g.stroke();
        // A few dark panels that turn while the ball is moving.
        const spin = sc.ball.mode === 'rest' ? 0.4 : now * 9;
        g.fillStyle = '#1b222c';
        for (let i = 0; i < 3; i++) {
          const a = spin + (i * TAU) / 3;
          g.beginPath();
          g.arc(s.x + Math.cos(a) * s.r * 0.5, s.y + Math.sin(a) * s.r * 0.5, s.r * 0.22, 0, TAU);
          g.fill();
        }
        g.globalAlpha = 1;
      }

      // The computer's kicker, seen from behind, running up to the ball.
      function drawRunner() {
        const r = sc.runner;
        if (!r) return;
        const t = clamp((now - r.t0) / r.runUp, 0, 1);
        const moving = t > 0 && t < 1;
        const x = CX - 78 + 50 * t, y = 478 - 44 * t - (moving ? Math.abs(Math.sin(now * 14)) * 5 : 0);
        const lean = r.lean * 0.1 * clamp((t - 0.6) / 0.3, 0, 1) * (sc.ball.mode === 'rest' ? 1 : 0.4);
        const stride = moving ? Math.sin(now * 14) * 12 : 0;
        const swing = t >= 1 ? clamp((now - r.t0 - r.runUp) / 0.12, 0, 1) : 0;
        g.save();
        g.translate(x, y);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.strokeStyle = ink;
        g.lineWidth = 13;
        g.beginPath();
        g.moveTo(-9, -72);
        g.lineTo(-11 - stride * 0.4, -4);
        g.moveTo(9, -72);
        g.lineTo(11 + stride * 0.4 + swing * 16, -4 - swing * 14);
        g.stroke();
        g.translate(0, -72);
        g.rotate(lean);
        g.fillStyle = col[sc.kicker];
        g.strokeStyle = col[sc.kicker];
        g.beginPath();
        g.roundRect(-20, -58, 40, 62, 10);
        g.fill();
        g.lineWidth = 10;
        g.beginPath();
        g.moveTo(-19, -50);
        g.lineTo(-30, -14 + stride);
        g.moveTo(19, -50);
        g.lineTo(30, -14 - stride);
        g.stroke();
        g.fillStyle = '#3a2f2a';
        g.beginPath();
        g.arc(0, -72, 13, 0, TAU);
        g.fill();
        g.restore();
      }

      function drawZones() {
        const names = ['High left', 'High centre', 'High right', 'Low left', 'Low centre', 'Low right'];
        const zw = (GX1 - GX0) / 3, zh = GH / 2;
        for (let z = 0; z < 6; z++) {
          const x = GX0 + (z % 3) * zw, y = GTOP + (z < 3 ? 0 : 1) * zh;
          if (sc.pick) {
            g.fillStyle = col[sc.keeper];
            g.globalAlpha = 0.3;
            g.beginPath();
            g.roundRect(x + 5, y + 5, zw - 10, zh - 10, 10);
            g.fill();
            g.globalAlpha = 1;
          }
          g.strokeStyle = 'rgba(255,255,255,' + (sc.pick ? 0.9 : 0.35) + ')';
          g.lineWidth = sc.pick ? 2 : 1.5;
          g.setLineDash(sc.pick ? [] : [6, 6]);
          g.beginPath();
          g.roundRect(x + 5, y + 5, zw - 10, zh - 10, 10);
          g.stroke();
          g.setLineDash([]);
          if (sc.pick && textScale < 1.5) {
            g.font = font(12);
            g.fillStyle = '#fff';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText(names[z], x + zw / 2, y + zh / 2);
          }
        }
        if (sc.pick) banner(ctx.names[sc.keeper] + ': tap where you will dive', 300);
      }

      function banner(text, y) {
        g.font = font(14);
        const tw = g.measureText(text).width + 26 * textScale, th = 30 * textScale;
        g.fillStyle = card;
        g.strokeStyle = line;
        g.lineWidth = 1;
        g.beginPath();
        g.roundRect(CX - tw / 2, y - th / 2, tw, th, th / 2);
        g.fill();
        g.stroke();
        g.fillStyle = ink;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text, CX, y + 1);
      }

      // Scored / missed dots for each player along the top.
      function drawDots() {
        const r = 6 * Math.min(textScale, 1.5), gap = r * 2.7;
        [0, 1].forEach((i) => {
          const all = m.kicks[i];
          const slots = Math.max(5, all.length + (logic.suddenDeath(m) && logic.verdict(m) == null && all.length <= m.kicks[1 - i].length ? 1 : 0));
          const from = Math.max(0, slots - 7), n = slots - from;
          const w = n * gap + r * 1.2, x0 = i ? W - 10 - w : 10, y = 12 + r * 1.6;
          g.fillStyle = card;
          g.strokeStyle = col[i];
          g.lineWidth = 2;
          g.beginPath();
          g.roundRect(x0, y - r * 1.6, w, r * 3.2, r * 1.6);
          g.fill();
          g.stroke();
          for (let k = 0; k < n; k++) {
            const x = x0 + r * 0.6 + gap * (k + 0.5), kick = all[from + k];
            g.beginPath();
            g.arc(x, y, r, 0, TAU);
            if (kick === true) {
              g.fillStyle = col[i];
              g.fill();
            } else {
              g.strokeStyle = kick === false ? muted : line;
              g.lineWidth = 1.6;
              g.stroke();
              if (kick === false) {
                g.beginPath();
                g.moveTo(x - r * 0.45, y - r * 0.45);
                g.lineTo(x + r * 0.45, y + r * 0.45);
                g.moveTo(x + r * 0.45, y - r * 0.45);
                g.lineTo(x - r * 0.45, y + r * 0.45);
                g.stroke();
              }
            }
          }
        });
      }

      function drawKickHelp() {
        const kicking = want && want.type === 'kick';
        if (!kicking) return;
        let power = null;
        if (sc.swipe && sc.swipe.pts.length > 1) {
          const pts = sc.swipe.pts, a = pts[0], b = pts[pts.length - 1];
          g.strokeStyle = 'rgba(255,255,255,.85)';
          g.lineWidth = 3;
          g.lineCap = 'round';
          g.lineJoin = 'round';
          g.beginPath();
          pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
          g.stroke();
          // Live reading, using "now" as the release time so it shows what letting go would do.
          const live = logic.swipeShot(pts.concat([{ x: b.x, y: b.y, t: Math.max(b.t, performance.now()) }]));
          if (live) power = live.power;
          else if (Math.hypot(b.x - a.x, b.y - a.y) > 4) power = 0;
        } else if (sc.kb) {
          const mark = toScreen(sc.kb.tx, 0.5);
          g.strokeStyle = '#fff';
          g.lineWidth = 3;
          g.beginPath();
          g.arc(mark.x, mark.y, 12, 0, TAU);
          g.moveTo(mark.x - 18, mark.y);
          g.lineTo(mark.x + 18, mark.y);
          g.moveTo(mark.x, mark.y - 18);
          g.lineTo(mark.x, mark.y + 18);
          g.stroke();
          g.setLineDash([4, 7]);
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(BALL.x, BALL.y - 16);
          g.lineTo(mark.x, mark.y + 14);
          g.stroke();
          g.setLineDash([]);
          if (sc.kb.stage === 1) power = sc.kb.power;
        } else if (!m.kicks[sc.kicker].length) {
          // First kick: a hint arrow from the ball.
          const bob = Math.sin(now * 4) * 5;
          g.strokeStyle = 'rgba(255,255,255,.75)';
          g.lineWidth = 3;
          g.lineCap = 'round';
          g.lineJoin = 'round';
          g.setLineDash([2, 9]);
          g.beginPath();
          g.moveTo(BALL.x, BALL.y - 24);
          g.lineTo(BALL.x, BALL.y - 92 + bob);
          g.stroke();
          g.setLineDash([]);
          g.beginPath();
          g.moveTo(BALL.x - 9, BALL.y - 84 + bob);
          g.lineTo(BALL.x, BALL.y - 96 + bob);
          g.lineTo(BALL.x + 9, BALL.y - 84 + bob);
          g.stroke();
        }
        if (power == null) return;
        // Power gauge: the red cap is "over the bar".
        const x = W - 30, y0 = H - 22, h = 150, full = 1.15, w = 14;
        g.fillStyle = card;
        g.strokeStyle = line;
        g.lineWidth = 1;
        g.beginPath();
        g.roundRect(x - 3, y0 - h - 3, w + 6, h + 6, 6);
        g.fill();
        g.stroke();
        const cap = (0.96 / full) * h;
        g.fillStyle = '#d9534f';
        g.fillRect(x, y0 - h, w, h - cap);
        g.fillStyle = line;
        g.fillRect(x, y0 - cap, w, cap);
        const fill = (clamp(power, 0, full) / full) * h;
        g.fillStyle = power > 0.96 ? '#a8322e' : col[sc.kicker];
        g.fillRect(x, y0 - fill, w, fill);
      }

      function drawMessage() {
        const msg = sc.msg;
        if (!msg) return;
        const t = now - msg.t0, pop = 1 + 0.35 * Math.max(0, 1 - t / 0.18);
        g.save();
        g.translate(CX, 318);
        g.scale(pop, pop);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = font(40, 900);
        g.lineJoin = 'round';
        g.lineWidth = 8;
        g.strokeStyle = '#141a22';
        g.strokeText(msg.text, 0, 0);
        g.fillStyle = msg.c;
        g.fillText(msg.text, 0, 0);
        if (msg.sub) {
          g.font = font(14);
          g.lineWidth = 4;
          g.strokeText(msg.sub, 0, 32 * textScale);
          g.fillStyle = '#fff';
          g.fillText(msg.sub, 0, 32 * textScale);
        }
        g.restore();
      }

      function draw() {
        drawScene();
        drawNet();
        const gone = sc.ball.mode === 'after' && (sc.ball.kind === 'over' || sc.ball.kind === 'wide');
        const inNet = sc.ball.mode === 'after' && sc.ball.kind === 'goal';
        if (gone || inNet) drawBall();
        drawKeeper();
        drawFrame();
        if (sc.pick || sc.hint) drawZones();
        if (!gone && !inNet) drawBall();
        drawRunner();
        drawKickHelp();
        drawMessage();
        drawDots();
      }

      ctx.onFrame((dt) => {
        now += dt;
        for (let i = waiters.length - 1; i >= 0; i--) {
          if (waiters[i].at <= now) waiters.splice(i, 1)[0].res();
        }
        if (sc.kb) {
          const t = now - sc.kb.t0;
          if (sc.kb.stage === 0) sc.kb.tx = 1.1 * Math.sin(t * 3.4);
          else sc.kb.power = 0.575 - 0.575 * Math.cos(t * 4.6); // 0 .. 1.15 and back
        }
        draw();
      });

      measure();
      showScores();
      playKick();
    },
  });
})();
