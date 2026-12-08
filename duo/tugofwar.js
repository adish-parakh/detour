// Tug of War: tap in time with your pulse to heave the rope; drag the flag over your line.
(() => {
  'use strict';

  // ---------- model (no DOM) ----------
  // pos runs from -1 (player 1's line, on the left) to +1 (player 2's line).
  const LIMIT = 20;     // seconds; after that whoever has the flag on their side takes the round
  const HEAVE = 0.07;   // timing windows, as a fraction of one pulse either side of the peak
  const GOOD = 0.19;
  const FORCE = { heave: 1, pull: 0.45, slip: 0.03 };
  const KICK = 0.62;
  const DAMP = 4;       // one clean heave moves the flag about KICK / DAMP of the way
  const DEAD = 0.03;    // closer to the middle than this at the bell is a replay

  // The pulse quickens as the round goes on.
  const period = (t) => Math.max(0.6, 1 - t * 0.02);

  function createTug(rng) {
    return {
      t: 0, pos: 0, vel: 0, result: null,
      ph: [rng() * 0.3, 0.35 + rng() * 0.3], // different phases so players cannot copy each other
      cyc: [0, 0], used: [false, false], slip: [false, false],
    };
  }

  // result: null while pulling, 0/1 = winner, -1 = dead heat (replay).
  function tugStep(s, dt) {
    if (s.result !== null) return s.result;
    s.t += dt;
    const p = period(s.t);
    for (let i = 0; i < 2; i++) {
      s.ph[i] += dt / p;
      if (s.ph[i] >= 1) { s.ph[i] -= 1; s.cyc[i] += 1; s.used[i] = false; }
    }
    s.vel *= Math.exp(-DAMP * dt);
    s.pos += s.vel * dt;
    if (s.pos <= -1) s.result = 0;
    else if (s.pos >= 1) s.result = 1;
    else if (s.t >= LIMIT) s.result = Math.abs(s.pos) < DEAD ? -1 : s.pos < 0 ? 0 : 1;
    return s.result;
  }

  // One timed pull per pulse. Anything else is a slip: a feeble tug that also weakens your next real pull.
  function tugTap(s, i) {
    if (s.result !== null) return null;
    const err = Math.abs(s.ph[i] - 0.5);
    let kind = 'slip';
    if (!s.used[i] && err <= GOOD) {
      kind = err <= HEAVE ? 'heave' : 'pull';
      s.used[i] = true;
    }
    let force = FORCE[kind];
    if (kind === 'slip') s.slip[i] = true;
    else if (s.slip[i]) { force *= 0.3; s.slip[i] = false; }
    force *= 1 + s.t / 8; // tired arms: later pulls move the rope further, so rounds finish
    s.vel += (i === 0 ? -1 : 1) * force * KICK;
    return { kind, force };
  }

  const LEVELS = {
    easy: { sd: 0.16, skip: 0.25 },
    normal: { sd: 0.1, skip: 0.08 },
    hard: { sd: 0.055, skip: 0.03 },
  };

  const gauss = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const newMem = () => ({ cyc: -1, at: null });

  // Call every step; true means "the computer taps now". It aims at the peak and misses by a level-sized amount.
  function tugCpu(s, i, lv, mem, rng) {
    if (mem.cyc !== s.cyc[i]) {
      mem.cyc = s.cyc[i];
      mem.at = rng() < lv.skip ? null : Math.min(0.95, Math.max(0.08, 0.5 + gauss(rng) * lv.sd));
    }
    if (mem.at !== null && s.ph[i] >= mem.at) { mem.at = null; return true; }
    return false;
  }

  const Core = { createTug, tugStep, tugTap, tugCpu, newMem, LEVELS, LIMIT, HEAVE, GOOD, period };
  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined') module.exports = Core;
    return;
  }

  // ---------- page ----------
  const W = 640;
  const H = 280;
  const CX = W / 2;
  const SPAN = 90;   // pixels from the middle to either winning line
  const GY = 222;    // ground level
  const ROPE_Y = 176;

  Duo.init({
    id: 'tugofwar',
    title: 'Tug of War',
    accent: '#2f7d4f',
    accentDark: '#58c07f',
    players: ['Left crew', 'Right crew'],
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'target', label: 'First to', value: '3', choices: [['3', '3 rounds'], ['5', '5 rounds'], ['7', '7 rounds']] },
    ],
    help: '<p>Drag the flag on the rope over the line on your side before the other crew drags it over theirs.</p>'
      + '<ul><li>Player 1 pulls with the left button or <kbd>A</kbd>; player 2 with the right button or <kbd>L</kbd>.</li>'
      + '<li>Watch your own pulsing circle. Tap just as it fills the dashed ring for a big <b>HEAVE!</b> A little early or late is a normal pull.</li>'
      + '<li>Only one tap per pulse counts. Mashing just slips on the rope and weakens your next pull.</li>'
      + '<li>The pulse gets faster. After 20 seconds, whoever has the flag on their side takes the round.</li></ul>',
    start(ctx) {
      const cv = ctx.canvas(W, H);
      const g = cv.g;
      const css = getComputedStyle(document.documentElement);
      const col = [css.getPropertyValue('--p0').trim() || '#d1478b', css.getPropertyValue('--p1').trim() || '#3566e0'];
      const target = Number(ctx.opt.target) || 3;
      const lv = LEVELS[ctx.opt.level] || LEVELS.normal;
      const score = [0, 0];
      const kick = [0, 0];                 // crew lean animation after a pull
      const shout = [{ text: '', t: 9 }, { text: '', t: 9 }];
      let s = createTug(Math.random);
      let mem = newMem();
      let phase = 'ready';
      let phaseT = 0;
      let round = 1;
      let banner = '';
      let loser = null;

      const pads = ctx.el('div', 'tug-pads');
      const pad = [0, 1].map((i) => {
        const b = ctx.el('button', 'tug-pad p' + i);
        b.type = 'button';
        const ring = ctx.el('i', 'tug-ring');
        const label = ctx.el('span', 'tug-label');
        b.append(ctx.el('span', 'tug-target'), ring, label);
        b.setAttribute('aria-label', ctx.names[i] + ' pull');
        if (ctx.isCpu(i)) b.disabled = true;
        // pointerdown per button, so two thumbs at once both count
        else b.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(i); });
        b.addEventListener('contextmenu', (e) => e.preventDefault());
        pads.append(b);
        return { b, ring, label, idle: ctx.isCpu(i) ? 'Computer' : ctx.coarse ? 'Tap' : i === 0 ? 'A' : 'L' };
      });
      ctx.stage.append(pads);

      ctx.on(window, 'keydown', (e) => {
        if (e.repeat || document.querySelector('dialog[open]')) return;
        if (e.code === 'KeyA') tap(0);
        else if (e.code === 'KeyL' && !ctx.cpu) tap(1);
      });

      ctx.setScore(0, 0);
      ctx.setScore(1, 0);
      ctx.setTurn(null);
      const baseStatus = 'First to ' + target + ' rounds. Tap when your circle fills the ring.';
      ctx.setStatus(baseStatus);

      function tap(i) {
        if (phase !== 'play') return;
        const r = tugTap(s, i);
        if (!r) return;
        if (r.kind !== 'slip') kick[i] = r.kind === 'heave' ? 1 : 0.5;
        shout[i] = { text: r.kind === 'heave' ? 'HEAVE!' : r.kind === 'pull' ? 'pull' : 'slip', t: 0, kind: r.kind };
      }

      function endRound(r) {
        phase = 'over';
        phaseT = 0;
        if (r === -1) {
          loser = null;
          banner = 'Dead heat! Pull again';
        } else {
          loser = 1 - r;
          score[r] += 1;
          ctx.setScore(r, score[r]);
          ctx.setTurn(r);
          banner = ctx.names[r] + (ctx.names[r] === 'You' ? ' take' : ' takes') + ' the round';
        }
        ctx.setStatus(banner + '.');
      }

      function nextRound() {
        const w = score[0] >= target ? 0 : score[1] >= target ? 1 : null;
        if (w !== null) {
          phase = 'done';
          ctx.end({ winner: w });
          return;
        }
        if (loser !== null) round += 1;
        s = createTug(Math.random);
        mem = newMem();
        loser = null;
        phase = 'ready';
        phaseT = 0;
        ctx.setTurn(null);
        ctx.setStatus(baseStatus);
      }

      ctx.onFrame((dt, now) => {
        phaseT += dt;
        if (phase === 'ready') {
          if (phaseT > 1.4) { phase = 'play'; phaseT = 0; }
        } else if (phase === 'play') {
          tugStep(s, dt);
          if (ctx.cpu && s.result === null && tugCpu(s, 1, lv, mem, Math.random)) tap(1);
          if (s.result !== null) endRound(s.result);
        } else if (phase === 'over' && phaseT > 1.9) nextRound();

        for (let i = 0; i < 2; i++) {
          kick[i] = Math.max(0, kick[i] - dt * 3);
          shout[i].t += dt;
          const live = phase === 'play';
          const tri = live ? 1 - Math.abs(s.ph[i] - 0.5) * 2 : 0; // 0 at the trough, 1 at the peak
          pad[i].ring.style.transform = 'scale(' + (0.12 + 0.88 * tri).toFixed(3) + ')';
          pad[i].b.classList.toggle('peak', live && tri >= 1 - HEAVE * 2);
          const fresh = shout[i].t < 0.35;
          pad[i].b.dataset.fb = fresh ? shout[i].kind : '';
          pad[i].label.textContent = fresh ? shout[i].text : pad[i].idle;
        }
        draw(now);
      });

      function line(x1, y1, x2, y2) {
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }

      // One crew member, feet at fx, leaning away from the middle (side = -1 left crew, +1 right crew).
      function person(fx, side, lean, colour, handX) {
        const sn = Math.sin(lean) * side;
        const cs = Math.cos(lean);
        const hipX = fx + sn * 24;
        const hipY = GY - cs * 24;
        const shX = hipX + sn * 24;
        const shY = hipY - cs * 24;
        g.lineCap = 'round';
        g.strokeStyle = '#2b3440';
        g.lineWidth = 7;
        line(fx, GY, hipX, hipY);
        line(fx - side * 14, GY, hipX, hipY);
        g.strokeStyle = colour;
        g.lineWidth = 12;
        line(hipX, hipY, shX, shY);
        g.strokeStyle = '#f1c9a2';
        g.lineWidth = 5;
        line(shX, shY + 4, handX, ROPE_Y);
        g.fillStyle = '#f1c9a2';
        g.beginPath();
        g.arc(shX + sn * 10, shY - cs * 10 - 1, 8.5, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = colour;
        g.lineWidth = 3;
        line(shX + sn * 10 - 8, shY - cs * 10 - 4, shX + sn * 10 + 8, shY - cs * 10 - 4);
      }

      function draw(now) {
        // sky, hills and grass
        g.fillStyle = '#bfe3f2';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#a9d6a0';
        g.beginPath();
        g.ellipse(130, GY - 4, 220, 60, 0, Math.PI, 0);
        g.ellipse(520, GY - 4, 240, 44, 0, Math.PI, 0);
        g.fill();
        g.fillStyle = '#7fbf6a';
        g.fillRect(0, GY - 6, W, H - GY + 6);
        // mud pit
        g.fillStyle = '#7a5230';
        g.beginPath();
        g.ellipse(CX, GY + 12, 62, 15, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#5f3e22';
        g.beginPath();
        g.ellipse(CX - 14, GY + 10, 22, 5, 0, 0, Math.PI * 2);
        g.ellipse(CX + 22, GY + 16, 16, 4, 0, 0, Math.PI * 2);
        g.fill();
        // winning lines, each in its crew's colour
        [0, 1].forEach((i) => {
          const x = CX + (i === 0 ? -SPAN : SPAN);
          g.strokeStyle = col[i];
          g.lineWidth = 4;
          g.setLineDash([7, 6]);
          line(x, ROPE_Y - 44, x, GY + 34);
          g.setLineDash([]);
          g.fillStyle = col[i];
          g.beginPath();
          g.arc(x, ROPE_Y - 48, 6, 0, Math.PI * 2);
          g.fill();
        });

        const shift = s.pos * SPAN;
        const mx = CX + shift;
        const fall = phase === 'over' || phase === 'done' ? Math.min(1, phaseT / 0.6) : 0;
        // rope
        const far = 110 + 2 * 38 + 30;
        const wob = phase === 'play' ? 1.2 : 0.3;
        g.lineCap = 'round';
        g.strokeStyle = '#c9a45c';
        g.lineWidth = 5;
        g.beginPath();
        for (let x = -far; x <= far; x += 12) {
          const y = ROPE_Y + Math.sin(x * 0.06 + now / 60) * wob;
          if (x === -far) g.moveTo(mx + x, y); else g.lineTo(mx + x, y);
        }
        g.stroke();
        g.strokeStyle = 'rgba(110, 78, 22, .6)';
        g.setLineDash([2, 7]);
        g.stroke();
        g.setLineDash([]);
        // crews
        [0, 1].forEach((i) => {
          const side = i === 0 ? -1 : 1;
          for (let k = 0; k < 3; k++) {
            const fx = mx + side * (110 + k * 38);
            const strain = 0.42 + 0.3 * kick[i] + Math.sin(now / 240 + k + i) * 0.03;
            // the beaten crew is hauled forward off its feet
            const lean = loser === i ? strain - fall * 1.1 : strain;
            person(fx, side, lean, col[i], fx - side * 12);
          }
        });
        // flag
        g.fillStyle = '#f4c531';
        g.strokeStyle = '#7a5a10';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(mx - 9, ROPE_Y);
        g.lineTo(mx + 9, ROPE_Y);
        g.lineTo(mx, ROPE_Y + 26);
        g.closePath();
        g.fill();
        g.stroke();

        // time left
        const left = Math.max(0, 1 - s.t / LIMIT);
        g.fillStyle = 'rgba(24, 32, 43, .15)';
        g.fillRect(20, 14, W - 40, 6);
        g.fillStyle = left < 0.25 ? '#d9483b' : '#2b3440';
        g.fillRect(20, 14, (W - 40) * left, 6);

        // shouts above each crew
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        [0, 1].forEach((i) => {
          const sh = shout[i];
          if (sh.t > 0.6 || !sh.text || phase !== 'play') return;
          const big = sh.kind === 'heave';
          g.globalAlpha = 1 - sh.t / 0.6;
          g.font = '800 ' + (big ? 26 : 17) + 'px system-ui, sans-serif';
          g.fillStyle = sh.kind === 'slip' ? '#5b6470' : col[i];
          g.fillText(sh.text, mx + (i === 0 ? -150 : 150), 96 - sh.t * 30);
          g.globalAlpha = 1;
        });

        let text = '';
        if (phase === 'ready') text = phaseT < 0.9 ? 'Round ' + round : 'Pull!';
        else if (phase === 'over' || phase === 'done') text = banner;
        if (text) {
          g.font = '800 ' + (text.length > 14 ? 28 : 38) + 'px system-ui, sans-serif';
          g.lineJoin = 'round';
          g.lineWidth = 6;
          g.strokeStyle = 'rgba(255, 255, 255, .9)';
          g.strokeText(text, CX, 58);
          g.fillStyle = '#18202b';
          g.fillText(text, CX, 58);
        }
      }
    },
  });
})();
