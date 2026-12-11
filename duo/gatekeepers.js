// Gatekeepers: a tower-defence game. Clockwork bugs march down the garden lane towards the gate;
// you build and upgrade garden contraptions to stop them. The rules live in gatekeepers-sim.js
// and the tables in gatekeepers-data.js; this file is the page: menus, drawing, input and sound.
(() => {
  'use strict';
  if (typeof Duo === 'undefined') return;

  const D = window.GatekeepersData;
  const S = window.GatekeepersSim;
  const STORE = 'gatekeepers.v1.';
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(STORE + k)); return v == null ? d : v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(STORE + k, JSON.stringify(v)); } catch { /* private mode */ } };
  const TAU = Math.PI * 2;
  const W = D.W;
  const H = D.H;

  const ICON = {
    heart: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#d64545" d="M8 14S1.5 10 1.5 5.6A3.4 3.4 0 0 1 8 4a3.4 3.4 0 0 1 6.5 1.6C14.5 10 8 14 8 14z"/></svg>',
    coin: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="#e0b83a" stroke="#a97f14" stroke-width="1.5"/><path d="M8 4.5v7" stroke="#a97f14" stroke-width="1.6" stroke-linecap="round"/></svg>',
  };

  // ---------- sound: a few short blips, made on the spot ----------
  function makeAudio(prefs) {
    let ac = null;
    const last = {};
    const tone = (freq, dur, type, vol, slide) => {
      const t = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
      g.gain.setValueAtTime(vol || 0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    };
    const SOUNDS = {
      shot: () => tone(880, 0.04, 'triangle', 0.02, 0.7),
      boom: () => tone(140, 0.22, 'sawtooth', 0.05, 0.4),
      zap: () => tone(1500, 0.07, 'square', 0.02, 0.4),
      beam: () => tone(500, 0.1, 'triangle', 0.04, 0.3),
      die: () => tone(320, 0.05, 'square', 0.015, 0.6),
      leak: () => tone(110, 0.3, 'sawtooth', 0.06, 0.6),
      wave: () => { tone(392, 0.12, 'triangle', 0.05); setTimeout(() => ac && tone(523, 0.16, 'triangle', 0.05), 110); },
      place: () => tone(300, 0.08, 'triangle', 0.05, 1.5),
      up: () => { tone(520, 0.08, 'triangle', 0.05); setTimeout(() => ac && tone(780, 0.1, 'triangle', 0.05), 80); },
      sell: () => tone(600, 0.1, 'triangle', 0.04, 0.5),
      clear: () => tone(660, 0.14, 'triangle', 0.04, 1.3),
      lost: () => tone(200, 0.7, 'sawtooth', 0.06, 0.3),
    };
    return {
      // Browsers only allow sound after a tap or key press, so this is called from those.
      wake() {
        if (prefs.mute || ac) return;
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; }
      },
      play(name, gap) {
        if (prefs.mute || !ac || !SOUNDS[name]) return;
        const now = performance.now();
        if (now - (last[name] || 0) < (gap || 70)) return;
        last[name] = now;
        try { if (ac.state === 'suspended') ac.resume(); SOUNDS[name](); } catch { /* no sound, no problem */ }
      },
      close() { if (ac) { try { ac.close(); } catch { /* already closed */ } ac = null; } },
    };
  }

  // ---------- drawing: the garden ----------
  function lanePath(g, map) {
    g.beginPath();
    map.path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  }

  // The still part of a map: grass, lane, ponds, rocks, flower beds, burrow and gate.
  function paintMap(g, mapId) {
    const map = D.MAPS[mapId];
    const tr = S.track(mapId);
    const r = S.rng(mapId.length * 977 + 5);
    g.fillStyle = map.grass[0];
    g.fillRect(0, 0, W, H);
    g.fillStyle = map.grass[1];
    for (let i = 0; i < 90; i++) {
      g.beginPath();
      g.ellipse(r() * W, r() * H, 8 + r() * 22, 5 + r() * 12, r() * 3, 0, TAU);
      g.fill();
    }
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    lanePath(g, map);
    g.strokeStyle = 'rgba(40, 30, 10, .28)';
    g.lineWidth = S.LANE * 2 + 6;
    g.stroke();
    g.strokeStyle = map.lane;
    g.lineWidth = S.LANE * 2;
    g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, .22)';
    g.lineWidth = 2;
    g.setLineDash([3, 11]);
    g.stroke();
    g.setLineDash([]);
    // Pebbles on the lane and flowers in the grass.
    for (let i = 0; i < 60; i++) {
      const p = S.posAt(tr, r() * tr.len, (r() * 2 - 1) * 11, {});
      g.fillStyle = 'rgba(90, 70, 40, .25)';
      g.beginPath();
      g.arc(p.x, p.y, 0.8 + r() * 1.2, 0, TAU);
      g.fill();
    }
    const petals = ['#fff6d6', '#ffd1dc', '#fff', '#ffe37a'];
    for (let i = 0; i < 46; i++) {
      const x = r() * W;
      const y = r() * H;
      if (S.laneDist(tr, x, y) < S.LANE + 5) continue;
      g.fillStyle = petals[Math.floor(r() * petals.length)];
      g.beginPath();
      g.arc(x, y, 1.6, 0, TAU);
      g.fill();
    }
    for (const b of map.blocked) {
      if (b.kind === 'pond') {
        g.fillStyle = 'rgba(40, 60, 40, .3)';
        g.beginPath(); g.ellipse(b.x, b.y + 2, b.r + 2, b.r * 0.86 + 2, 0, 0, TAU); g.fill();
        g.fillStyle = '#4a9cc7';
        g.beginPath(); g.ellipse(b.x, b.y, b.r, b.r * 0.86, 0, 0, TAU); g.fill();
        g.fillStyle = '#7cc0e2';
        g.beginPath(); g.ellipse(b.x - b.r * 0.2, b.y - b.r * 0.2, b.r * 0.55, b.r * 0.4, 0, 0, TAU); g.fill();
        g.fillStyle = '#3f8f4a';
        g.beginPath(); g.arc(b.x + b.r * 0.4, b.y + b.r * 0.3, b.r * 0.22, 0.4, TAU); g.lineTo(b.x + b.r * 0.4, b.y + b.r * 0.3); g.fill();
      } else if (b.kind === 'rock') {
        g.fillStyle = 'rgba(30, 30, 30, .25)';
        g.beginPath(); g.ellipse(b.x + 2, b.y + 3, b.r, b.r * 0.8, 0, 0, TAU); g.fill();
        g.fillStyle = '#8d949c';
        g.beginPath(); g.ellipse(b.x, b.y, b.r, b.r * 0.8, 0.3, 0, TAU); g.fill();
        g.fillStyle = '#b3bac1';
        g.beginPath(); g.ellipse(b.x - b.r * 0.25, b.y - b.r * 0.25, b.r * 0.5, b.r * 0.35, 0.3, 0, TAU); g.fill();
      } else {
        g.fillStyle = '#6b4a2f';
        g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill();
        g.strokeStyle = '#8a6a4a';
        g.lineWidth = 2.5;
        g.stroke();
        for (let i = 0; i < 9; i++) {
          const a = r() * TAU;
          const d = r() * (b.r - 6);
          g.fillStyle = ['#e85d75', '#f2c14e', '#fff', '#c77dff'][i % 4];
          g.beginPath(); g.arc(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, 3, 0, TAU); g.fill();
          g.fillStyle = '#3f8f4a';
          g.beginPath(); g.arc(b.x + Math.cos(a) * d + 3, b.y + Math.sin(a) * d + 2, 1.6, 0, TAU); g.fill();
        }
      }
    }
    // The burrow the bugs come out of, and the gate they are heading for.
    const inside = (p) => p.x > 16 && p.y > 16 && p.x < W - 16 && p.y < H - 16;
    const a = {};
    let d = 0;
    while (d < tr.len && !inside(S.posAt(tr, d, 0, a))) d += 4;
    g.fillStyle = '#3a2a1a';
    g.beginPath(); g.ellipse(a.x, a.y, S.LANE + 1, S.LANE + 1, 0, 0, TAU); g.fill();
    g.fillStyle = '#1d140c';
    g.beginPath(); g.ellipse(a.x, a.y, S.LANE - 4, S.LANE - 4, 0, 0, TAU); g.fill();
    const z = {};
    d = tr.len;
    while (d > 0 && !inside(S.posAt(tr, d, 0, z))) d -= 4;
    g.save();
    g.translate(z.x, z.y);
    g.rotate(z.a);
    g.fillStyle = '#f4efe2';
    g.strokeStyle = '#7a6a55';
    g.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) { g.fillRect(-2, i * 7 - 2.5, 5, 5); g.strokeRect(-2, i * 7 - 2.5, 5, 5); }
    g.fillStyle = '#8a5a34';
    g.fillRect(-4, -S.LANE - 9, 9, 9);
    g.fillRect(-4, S.LANE, 9, 9);
    g.strokeRect(-4, -S.LANE - 9, 9, 9);
    g.strokeRect(-4, S.LANE, 9, 9);
    g.restore();
    return { gate: z, burrow: a };
  }

  // ---------- drawing: bugs ----------
  // Drawn facing right at the origin; t drives the legs and the wind-up key.
  function drawBug(g, def, t, b) {
    const r = def.r;
    const look = def.look;
    const dark = 'rgba(25, 20, 15, .85)';
    const step = Math.sin(t * (def.speed / 5) + (b ? b.id : 0));
    g.lineCap = 'round';
    if (look !== 'snail') {
      g.strokeStyle = dark;
      g.lineWidth = Math.max(1, r * 0.16);
      for (let i = -1; i <= 1; i++) {
        const lx = i * r * 0.55;
        const sw = (i === 0 ? -step : step) * r * 0.25;
        g.beginPath();
        g.moveTo(lx, -r * 0.5); g.lineTo(lx + sw, -r * 1.15);
        g.moveTo(lx, r * 0.5); g.lineTo(lx - sw, r * 1.15);
        g.stroke();
      }
    }
    if (look === 'moth' || look === 'hornet') {
      g.fillStyle = look === 'moth' ? 'rgba(235, 250, 255, .55)' : 'rgba(255, 255, 255, .5)';
      const flap = 0.75 + 0.25 * Math.sin(t * 30 + (b ? b.id : 0));
      for (const sgn of [-1, 1]) {
        g.beginPath();
        g.ellipse(-r * 0.1, sgn * r * 0.95, r * 0.75, r * 0.7 * flap, sgn * 0.5, 0, TAU);
        g.fill();
      }
    }
    g.fillStyle = def.col;
    g.strokeStyle = dark;
    g.lineWidth = 1.2;
    if (look === 'ant') {
      for (const [x, k] of [[-r * 0.9, 0.6], [0, 0.45], [r * 0.8, 0.5]]) { g.beginPath(); g.arc(x, 0, r * k, 0, TAU); g.fill(); g.stroke(); }
    } else if (look === 'snail') {
      g.fillStyle = '#b9a58a';
      g.beginPath(); g.ellipse(r * 0.35, 0, r * 1.15, r * 0.5, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(r * 1.3, -r * 0.2); g.lineTo(r * 1.7, -r * 0.5); g.moveTo(r * 1.3, r * 0.2); g.lineTo(r * 1.7, r * 0.5); g.stroke();
      g.fillStyle = def.col;
      g.beginPath(); g.arc(-r * 0.1, 0, r * 0.9, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.arc(-r * 0.1, 0, r * 0.55, 0.5, 5.2); g.stroke();
      g.beginPath(); g.arc(-r * 0.05, 0, r * 0.22, 1, 5.6); g.stroke();
    } else {
      const long = look === 'roach' || look === 'hornet' ? 1.3 : 1.12;
      g.beginPath(); g.ellipse(0, 0, r * long, r * 0.8, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = dark;
      g.beginPath(); g.arc(r * long * 0.92, 0, r * 0.42, 0, TAU); g.fill();
      g.strokeStyle = dark;
      if (look === 'beetle' || look === 'boss') { g.beginPath(); g.moveTo(-r * long, 0); g.lineTo(r * 0.5, 0); g.stroke(); }
      if (look === 'stag' || look === 'boss') {
        g.lineWidth = Math.max(1.4, r * 0.2);
        for (const sgn of [-1, 1]) { g.beginPath(); g.arc(r * 1.5, sgn * r * 0.45, r * 0.5, sgn > 0 ? 3.6 : 0.5, sgn > 0 ? 5.8 : 2.7); g.stroke(); }
        g.lineWidth = 1.2;
        g.strokeStyle = 'rgba(255, 255, 255, .55)';
        g.beginPath(); g.arc(0, 0, r * 0.5, 3.4, 4.6); g.stroke();
      }
      if (look === 'pill') {
        g.strokeStyle = 'rgba(25, 20, 15, .45)';
        for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * r * 0.45, -r * 0.7); g.lineTo(i * r * 0.45, r * 0.7); g.stroke(); }
      }
      if (look === 'hornet') {
        g.strokeStyle = dark;
        g.lineWidth = r * 0.22;
        for (const x of [-r * 0.6, -r * 0.1]) { g.beginPath(); g.moveTo(x, -r * 0.6); g.lineTo(x, r * 0.6); g.stroke(); }
      }
      if (look === 'roach') {
        g.strokeStyle = dark;
        g.lineWidth = 0.9;
        g.beginPath(); g.moveTo(r * 1.4, -r * 0.2); g.lineTo(r * 2.2, -r * 0.8); g.moveTo(r * 1.4, r * 0.2); g.lineTo(r * 2.2, r * 0.8); g.stroke();
      }
      if (look === 'oiler') {
        g.fillStyle = dark;
        for (const [x, y] of [[-r * 0.5, -r * 0.35], [-r * 0.5, r * 0.35], [r * 0.25, -r * 0.4], [r * 0.25, r * 0.4]]) { g.beginPath(); g.arc(x, y, r * 0.17, 0, TAU); g.fill(); }
        g.strokeStyle = '#fff';
        g.lineWidth = r * 0.22;
        g.beginPath(); g.moveTo(-r * 0.4, 0); g.lineTo(r * 0.1, 0); g.moveTo(-r * 0.15, -r * 0.25); g.lineTo(-r * 0.15, r * 0.25); g.stroke();
      }
      if (look === 'boss') {
        g.fillStyle = 'rgba(255, 230, 150, .8)';
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; g.beginPath(); g.arc(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.5, r * 0.08, 0, TAU); g.fill(); }
      }
    }
    // The wind-up key on its back, turning as it walks.
    if (look !== 'ant' && look !== 'moth') {
      const k = Math.cos(t * 5 + (b ? b.id : 0));
      const kx = look === 'snail' ? -r * 0.1 : -r * 0.35;
      g.strokeStyle = '#f3e3a0';
      g.lineWidth = Math.max(1.2, r * 0.17);
      g.beginPath(); g.moveTo(kx, -r * 0.42 * k); g.lineTo(kx, r * 0.42 * k); g.stroke();
      g.fillStyle = '#f3e3a0';
      g.beginPath(); g.arc(kx, 0, Math.max(1, r * 0.14), 0, TAU); g.fill();
    }
  }

  // ---------- drawing: towers ----------
  function drawTower(g, type, x, y, a, up, flash, t) {
    const def = D.TOWERS[type];
    g.save();
    g.translate(x, y);
    g.fillStyle = 'rgba(20, 30, 20, .28)';
    g.beginPath(); g.ellipse(1.5, 3, 13, 11.5, 0, 0, TAU); g.fill();
    g.fillStyle = '#d8d2c2';
    g.strokeStyle = '#6d6656';
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(0, 0, 12.5, 0, TAU); g.fill(); g.stroke();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (type === 'thorn') {
      g.fillStyle = def.col; g.strokeStyle = '#2f6a2c';
      g.beginPath(); g.arc(0, 0, 8.5, 0, TAU); g.fill(); g.stroke();
      g.rotate(a);
      g.strokeStyle = '#5a3d1e'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-5, 0); g.lineTo(9 - (flash > 0 ? 3 : 0), 0); g.stroke();
      g.fillStyle = '#2f3b22';
      g.beginPath(); g.moveTo(14, 0); g.lineTo(8, -3); g.lineTo(8, 3); g.closePath(); g.fill();
    } else if (type === 'mortar') {
      g.rotate(a);
      g.fillStyle = def.col; g.strokeStyle = '#6b3a10';
      g.beginPath(); g.roundRect(-7, -7, 17 - (flash > 0 ? 2 : 0), 14, 4); g.fill(); g.stroke();
      g.fillStyle = '#3a2410';
      g.beginPath(); g.ellipse(9 - (flash > 0 ? 2 : 0), 0, 2.5, 5, 0, 0, TAU); g.fill();
    } else if (type === 'frost') {
      g.fillStyle = '#e9f6fb'; g.strokeStyle = '#3f8fb3';
      g.beginPath(); g.arc(0, 0, 8.5, 0, TAU); g.fill(); g.stroke();
      g.rotate(t * 1.6);
      g.strokeStyle = def.col; g.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) { g.rotate(TAU / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(9, 0); g.stroke(); }
      g.fillStyle = '#3f8fb3';
      g.beginPath(); g.arc(0, 0, 3, 0, TAU); g.fill();
    } else if (type === 'scope') {
      g.rotate(a);
      g.strokeStyle = '#5a4026'; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(-9, 0); g.lineTo(10, 0); g.stroke();
      g.strokeStyle = def.col; g.lineWidth = 2.5;
      g.beginPath(); g.arc(-2, 0, 10, -1.05, 1.05); g.stroke();
      g.strokeStyle = '#efe7d2'; g.lineWidth = 0.9;
      g.beginPath(); g.moveTo(3, -8.6); g.lineTo(flash > 0 ? 3 : -5, 0); g.lineTo(3, 8.6); g.stroke();
      g.fillStyle = '#c7ccd1';
      g.beginPath(); g.moveTo(15, 0); g.lineTo(10, -2.5); g.lineTo(10, 2.5); g.closePath(); g.fill();
    } else if (type === 'acid') {
      g.fillStyle = def.col; g.strokeStyle = '#557a1c';
      g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255, 255, 255, .45)';
      g.beginPath(); g.arc(-2.5, -2.5, 2.8, 0, TAU); g.fill();
      g.rotate(a);
      g.strokeStyle = '#4a4f38'; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(6, 0); g.lineTo(13, 0); g.stroke();
    } else if (type === 'coil') {
      g.strokeStyle = '#b06a2c'; g.lineWidth = 2;
      for (const r of [9, 6.5, 4]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
      g.fillStyle = flash > 0 ? '#fff' : def.col;
      g.beginPath(); g.arc(0, 0, 3.2, 0, TAU); g.fill();
      if (flash > 0) { g.fillStyle = 'rgba(255, 245, 170, .45)'; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); }
    } else if (type === 'lantern') {
      const glow = 0.3 + 0.12 * Math.sin(t * 3 + x);
      g.fillStyle = `rgba(255, 226, 120, ${glow})`;
      g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill();
      g.fillStyle = '#4a4034';
      g.beginPath(); g.roundRect(-6, -8, 12, 16, 3); g.fill();
      g.fillStyle = def.col;
      g.beginPath(); g.roundRect(-4, -5.5, 8, 11, 2); g.fill();
      g.fillStyle = '#fff7d6';
      g.beginPath(); g.arc(0, 0, 2.4, 0, TAU); g.fill();
    } else {
      g.fillStyle = '#9aa3ad'; g.strokeStyle = '#5c646d';
      g.beginPath(); g.arc(0, 0, 9.5, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#3f8fc0';
      g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, .5)';
      g.beginPath(); g.arc(-1.5 + Math.sin(t * 2 + x) * 1.2, -1.5, 1.8, 0, TAU); g.fill();
      g.strokeStyle = '#8a5a34'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-9, -9); g.lineTo(9, -9); g.stroke();
    }
    g.restore();
    // Upgrade pips: branch one on the left in white, branch two on the right in gold.
    if (up) {
      for (let b = 0; b < 2; b++) {
        g.fillStyle = b ? '#f2c14e' : '#fff';
        g.strokeStyle = 'rgba(0, 0, 0, .55)';
        g.lineWidth = 0.8;
        for (let i = 0; i < up[b]; i++) {
          g.beginPath();
          g.arc(x + (b ? 1 : -1) * (4 + i * 4.5), y + 14.5, 1.9, 0, TAU);
          g.fill(); g.stroke();
        }
      }
    }
  }

  const plural = (n, name) => n + ' ' + name.toLowerCase() + (n === 1 ? '' : name.endsWith('s') ? 'es' : 's');
  const num = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));

  function statLine(tw) {
    const st = tw.st;
    const kind = tw.def.kind;
    const bits = [];
    if (kind === 'income') {
      bits.push('Pays ' + st.income + ' coins a wave');
      if (st.mend) bits.push('mends ' + st.mend + (st.mend === 1 ? ' life' : ' lives') + ' a wave');
      if (st.discount) bits.push('prices 10% lower');
      return bits.join(' · ');
    }
    if (kind === 'support') {
      bits.push('Towers in the glow fire ' + Math.round((st.buffRate - 1) * 100) + '% faster and spot hidden bugs');
      if (st.buffRange) bits.push('reach ' + Math.round((st.buffRange - 1) * 100) + '% further');
      if (st.buffDmg) bits.push('hit ' + Math.round((st.buffDmg - 1) * 100) + '% harder');
      if (st.slow) bits.push('bugs slowed to ' + Math.round(st.slow * 100) + '%');
      return bits.join(' · ');
    }
    if (kind === 'aura') {
      bits.push('Slows bugs to ' + Math.round(st.slow * 100) + '% speed');
      if (st.dmg) bits.push(num(st.dmg) + ' damage a pulse');
      if (st.brittle) bits.push('chilled bugs take ' + Math.round((st.brittle - 1) * 100) + '% more damage');
      if (st.stun) bits.push('freezes solid now and then');
    } else {
      bits.push('Damage ' + num(st.dmg), num(st.rate) + ' shots a second');
      if (st.dot) bits.push('juice ' + num(st.dot) + ' a second for ' + num(st.dotDur) + ' s');
      if (st.splash) bits.push('bursts');
      if (st.chain) bits.push('jumps to ' + st.chain + ' bugs');
      if (st.extra) bits.push('sticks ' + (st.extra + 1) + ' bugs');
      if (st.stun) bits.push('stuns');
      if (st.ap) bits.push('ignores armour');
      if (st.detect) bits.push('spots hidden bugs');
    }
    return bits.join(' · ');
  }

  Duo.init({
    id: 'gatekeepers',
    title: 'Gatekeepers',
    accent: '#3f7f3a',
    accentDark: '#86c96b',
    players: ['Player 1', 'Player 2'],
    cpu: false,     // one player, or two taking turns at the same run: there is no computer opponent
    online: false,
    keys: true,
    help: '<p>Clockwork bugs march down the garden lane. Every bug that reaches the gate costs you lives. Spend coins on garden contraptions to stop them: you earn coins for every bug broken and at the end of every wave.</p>'
      + '<ul><li><b>Build</b>: pick a contraption from the bar, then tap the grass. On a touch screen, tap once to see its reach and tap the same spot again to build. Not on the lane, ponds, rocks or flower beds.</li>'
      + '<li><b>Upgrade</b>: tap a tower. Each has two branches of three tiers. Both can take their first tier, but only one branch can go further. You can also choose which bug it aims at, or sell it for 70% of what you spent.</li>'
      + '<li><b>Bugs</b>: brass stags and iron snails are armoured, so thorns and sparks do little: use nettle juice, blasts or the crossbow. Glass moths and copper hornets are hidden from most towers: the crossbow spots them, and so does any tower in a lantern\'s glow.</li>'
      + '<li><b>Waves</b>: 40 waves with a boss every tenth, then it carries on for as long as you can hold. Send the next wave early for a bonus.</li>'
      + '<li><b>Keys</b>: <kbd>Space</kbd> next wave, <kbd>P</kbd> pause, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> speed, <kbd>Esc</kbd> cancel.</li>'
      + '<li><b>2-player race</b>: each player in turn plays the same map with the same waves. Most waves cleared wins; lives left break a tie.</li></ul>',
    start(ctx) {
      const el = ctx.el;
      const prefs = load('prefs', {});
      const savePrefs = () => save('prefs', prefs);
      if (!D.MAPS[prefs.map]) prefs.map = 'meadow';
      if (!D.DIFFS[prefs.diff]) prefs.diff = 'normal';
      if (![1, 2, 3].includes(prefs.speed)) prefs.speed = 1;
      const audio = makeAudio(prefs);
      ctx.cleanup(() => audio.close());
      const root = el('div', 'gk');
      ctx.stage.append(root);
      // The shell's two player chips only mean something in a race.
      const chips = (on) => document.body.classList.toggle('gk-solo', !on);
      ctx.cleanup(() => document.body.classList.remove('gk-solo'));
      const btn = (cls, text, fn) => {
        const b = el('button', cls, text);
        b.type = 'button';
        b.addEventListener('click', () => { audio.wake(); fn(b); });
        return b;
      };
      const seg = (label, items, current, pick) => {
        const box = el('div', 'gk-seg');
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', label);
        const paint = (v) => [...box.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
        items.forEach(([v, text]) => {
          const b = btn('', text, () => { paint(v); pick(v); });
          b.dataset.v = v;
          box.append(b);
        });
        paint(current);
        box.paint = paint;
        return box;
      };

      // ---------- menu ----------
      function showMenu() {
        root.textContent = '';
        chips(false);
        ctx.setStatus('');
        const best = load('best', {});
        const menu = el('div', 'gk-menu');
        const note = el('p', 'gk-note');
        const paintNote = () => {
          const d = D.DIFFS[prefs.diff];
          note.textContent = (prefs.race
            ? 'Player 1 plays the 40 waves, then Player 2 plays the same map and the same waves. Most waves cleared wins; lives left break a tie. '
            : 'Hold the gate for 40 waves, then carry on for as long as you can. ')
            + d.name + ': ' + d.lives + ' lives' + (prefs.diff === 'easy' ? ', weaker bugs, lower prices.' : prefs.diff === 'hard' ? ', tougher and faster bugs, higher prices.' : '.');
        };
        menu.append(seg('Players', [['solo', '1 player'], ['race', '2-player race']], prefs.race ? 'race' : 'solo', (v) => { prefs.race = v === 'race'; savePrefs(); paintNote(); }));
        const maps = el('div', 'gk-maps');
        const cards = {};
        D.MAP_ORDER.forEach((id) => {
          const m = D.MAPS[id];
          const card = btn('gk-map', '', () => { prefs.map = id; savePrefs(); paintMaps(); });
          const pv = el('canvas');
          pv.width = 240;
          pv.height = 200;
          const g = pv.getContext('2d');
          g.scale(0.5, 0.5);
          paintMap(g, id);
          const b = ['easy', 'normal', 'hard'].map((d) => (best[id + '.' + d] ? D.DIFFS[d].name + ' ' + best[id + '.' + d] : null)).filter(Boolean);
          card.append(pv, el('strong', '', m.name), el('em', '', m.level), el('span', '', m.text), el('small', '', b.length ? 'Best wave: ' + b.join(' · ') : 'Not played yet'));
          cards[id] = card;
          maps.append(card);
        });
        const paintMaps = () => D.MAP_ORDER.forEach((id) => cards[id].setAttribute('aria-pressed', String(id === prefs.map)));
        paintMaps();
        menu.append(maps);
        const row = el('div', 'gk-row');
        row.append(seg('Difficulty', Object.keys(D.DIFFS).map((d) => [d, D.DIFFS[d].name]), prefs.diff, (v) => { prefs.diff = v; savePrefs(); paintNote(); }),
          btn('primary gk-start', 'Start', () => startMatch()));
        menu.append(row, note);
        paintNote();
        root.append(menu);
      }

      // ---------- a match: one run, or two in a race ----------
      function startMatch() {
        const seed = (Math.random() * 0xffffffff) >>> 0;
        const race = !!prefs.race;
        const results = [];
        chips(race);
        if (race) { ctx.setNames('Player 1', 'Player 2'); ctx.setScore(0, ''); ctx.setScore(1, ''); }
        const play = (who) => {
          if (race) ctx.setTurn(who);
          run({ seed, race, who }, (res) => {
            if (!race) return;
            results[who] = res;
            if (who === 0) {
              ctx.handoff(1, 'Player 1 cleared ' + plural(res.cleared, 'wave') + ' with ' + plural(res.lives, 'life').replace('lifes', 'lives') + ' left. Same map, same waves: your turn.').then(() => play(1));
              return;
            }
            const [a, b] = results;
            const winner = a.cleared !== b.cleared ? (a.cleared > b.cleared ? 0 : 1) : a.lives !== b.lives ? (a.lives > b.lives ? 0 : 1) : null;
            const line = 'Player 1: ' + plural(a.cleared, 'wave') + ', Player 2: ' + plural(b.cleared, 'wave') + '.';
            ctx.end({ winner, text: winner == null ? 'A dead heat. ' + line : 'Player ' + (winner + 1) + ' wins. ' + line });
          });
        };
        play(0);
      }

      function run(o, done) {
        root.textContent = '';
        const s = S.create({ map: prefs.map, diff: prefs.diff, seed: o.seed, fx: true, auto: !!prefs.auto, endAt: o.race ? D.LAST_WAVE : 0 });
        const bestKey = s.mapId + '.' + s.diffId;
        let speed = prefs.speed;
        let paused = false;
        let hold = false;    // the "you held the gate" card is up
        let finished = false;
        let acc = 0;
        let time = 0;
        let shop = null;     // tower type picked from the bar, waiting for a spot
        let ghost = null;    // where it would go: { x, y, ok }
        let picked = null;   // a built tower being looked at
        let fx = [];
        let shake = 0;
        const seen = new Set();

        ctx.setStatus(o.race ? ctx.names[o.who] + ', hold the gate.' : '');
        const game = el('div', 'gk-game');
        // ----- top line: lives, coins, wave, speed, pause, sound -----
        const hud = el('div', 'gk-hud');
        const stat = (icon, label) => {
          const box = el('span', 'gk-stat');
          box.innerHTML = icon;
          box.title = label;
          const v = el('b');
          box.append(v);
          const sr = el('span', 'gk-sr', label);
          box.append(sr);
          hud.append(box);
          return v;
        };
        const livesEl = stat(ICON.heart, 'Lives');
        const coinEl = stat(ICON.coin, 'Coins');
        const waveEl = el('span', 'gk-stat gk-wave');
        hud.append(waveEl);
        const tools = el('span', 'gk-tools');
        const speedBtn = btn('ghost', '', () => setSpeed((speed % 3) + 1));
        speedBtn.title = 'Speed (keys 1, 2, 3)';
        const pauseBtn = btn('ghost', 'Pause', () => setPaused(!paused));
        pauseBtn.title = 'Pause (P)';
        const soundBtn = btn('ghost', '', () => {
          prefs.mute = !prefs.mute;
          savePrefs();
          if (prefs.mute) audio.close(); else audio.wake();
          soundBtn.textContent = prefs.mute ? 'Sound off' : 'Sound on';
        });
        soundBtn.textContent = prefs.mute ? 'Sound off' : 'Sound on';
        tools.append(speedBtn, pauseBtn, soundBtn);
        hud.append(tools);

        // ----- the field -----
        const field = el('div', 'gk-field');
        const cv = ctx.canvas(W, H);
        field.append(cv.canvas);
        cv.canvas.setAttribute('role', 'img');
        cv.canvas.setAttribute('aria-label', 'The garden: ' + s.map.name);
        const g = cv.g;
        const bg = document.createElement('canvas');
        bg.width = cv.canvas.width;
        bg.height = cv.canvas.height;
        const bgG = bg.getContext('2d');
        bgG.scale(bg.width / W, bg.height / H);
        const marks = paintMap(bgG, s.mapId);
        const card = el('div', 'gk-card');
        card.hidden = true;
        field.append(card);

        // ----- wave line -----
        const waveBar = el('div', 'gk-wavebar');
        const sendBtn = btn('primary', '', () => send());
        const autoLab = el('label', 'gk-auto');
        const autoBox = el('input');
        autoBox.type = 'checkbox';
        autoBox.checked = !!prefs.auto;
        autoBox.addEventListener('change', () => { prefs.auto = s.auto = autoBox.checked; s.autoT = 0; savePrefs(); });
        autoLab.append(autoBox, el('span', '', 'Auto-start'));
        const nextEl = el('span', 'gk-next');
        waveBar.append(sendBtn, autoLab, nextEl);

        // ----- shop and tower panel -----
        const panel = el('div', 'gk-panel');
        const shopBar = el('div', 'gk-shop');
        const shopBtns = {};
        D.TOWER_ORDER.forEach((type) => {
          const def = D.TOWERS[type];
          const b = btn('gk-buy', '', () => pickShop(shop === type ? null : type));
          const ic = el('canvas');
          ic.width = 72;
          ic.height = 72;
          const ig = ic.getContext('2d');
          ig.scale(2, 2);
          drawTower(ig, type, 18, 18, -0.6, null, 0, 0);
          const cost = el('small');
          b.append(ic, el('span', '', def.short), cost);
          b.title = def.name + ': ' + def.text;
          b.setAttribute('aria-label', def.name);
          shopBtns[type] = { b, cost };
          shopBar.append(b);
        });
        const info = el('div', 'gk-info');
        const towerBox = el('div', 'gk-tw');
        towerBox.hidden = true;
        panel.append(shopBar, info, towerBox);
        game.append(hud, field, waveBar, panel);
        root.append(game);

        const HINT = 'Pick a contraption, then tap the grass to build it. Tap a tower to upgrade or sell it.';
        const setInfo = (title, text) => {
          info.textContent = '';
          if (title) info.append(el('b', '', title + ' '));
          info.append(text);
        };
        setInfo('', HINT);

        // ----- shop -----
        function pickShop(type) {
          shop = type;
          ghost = null;
          if (type) selectTower(null);
          D.TOWER_ORDER.forEach((t) => shopBtns[t].b.setAttribute('aria-pressed', String(t === shop)));
          if (type) {
            const def = D.TOWERS[type];
            setInfo(def.name + '.', def.text + (ctx.coarse ? ' Tap the grass to see its reach, then tap the same spot again to build.' : ' Click the grass to build. Esc cancels.'));
          } else if (!picked) setInfo('', HINT);
        }

        let lastMoney = -1;
        let lastDiscount = 0;
        function paintAfford() {
          if (s.discount !== lastDiscount) {
            lastDiscount = s.discount;
            D.TOWER_ORDER.forEach((t) => { shopBtns[t].cost.textContent = S.towerCost(s, t); });
            lastMoney = -1;
          }
          if (s.money === lastMoney) return;
          lastMoney = s.money;
          D.TOWER_ORDER.forEach((t) => shopBtns[t].b.classList.toggle('gk-poor', s.money < S.towerCost(s, t)));
          if (picked) upBtns.forEach((ub, b) => { const u = S.upgradeInfo(s, picked, b); ub.disabled = !u.ok; });
        }

        // ----- tower panel -----
        function selectTower(tw) {
          picked = tw;
          towerBox.hidden = !tw;
          shopBar.hidden = !!tw;
          info.hidden = !!tw;
          if (tw) { shop = null; ghost = null; D.TOWER_ORDER.forEach((t) => shopBtns[t].b.setAttribute('aria-pressed', 'false')); paintTower(); } else setInfo('', HINT);
        }

        let upBtns = [];
        function paintTower() {
          const tw = picked;
          upBtns = [];
          towerBox.textContent = '';
          const head = el('div', 'gk-tw-head');
          const name = el('div');
          name.append(el('b', '', tw.def.name), el('span', '', statLine(tw) + (tw.def.kind === 'income' || tw.def.kind === 'support' ? '' : ' · ' + plural(tw.kills, 'bug') + ' broken') + (tw.lit ? ' · in a lantern\'s glow' : '')));
          head.append(name, btn('ghost', 'Done', () => selectTower(null)));
          towerBox.append(head);
          // Aiming choice (for towers that aim) and the sell button share one line.
          const row = el('div', 'gk-row gk-tw-row');
          if (['shot', 'beam', 'chain'].includes(tw.def.kind)) {
            row.append(seg('Aims at', [['first', 'First'], ['last', 'Last'], ['strong', 'Strong'], ['close', 'Close']], tw.mode, (v) => { tw.mode = v; }));
          }
          row.append(btn('ghost gk-sell', 'Sell for ' + S.sellValue(tw), () => { if (S.sell(s, tw)) { drain(); selectTower(null); } }));
          towerBox.append(row);
          const ups = el('div', 'gk-ups');
          [0, 1].forEach((b) => {
            const u = S.upgradeInfo(s, tw, b);
            const ub = btn('gk-up', '', () => { if (S.upgrade(s, tw, b)) { drain(); paintTower(); } });
            const pips = el('span', 'gk-pips');
            for (let i = 0; i < 3; i++) pips.append(el('i', i < tw.up[b] ? 'on' : ''));
            const top = el('span', 'gk-up-top');
            top.append(el('em', '', u.branch), pips);
            ub.append(top);
            if (u.max) { ub.append(el('strong', '', 'Complete')); ub.disabled = true; }
            else if (u.locked) { ub.append(el('strong', '', u.name), el('span', '', 'Locked: the other branch was taken further.')); ub.disabled = true; }
            else {
              const cost = el('small', '', u.cost + ' coins');
              ub.append(el('strong', '', u.name), el('span', '', u.text), cost);
              ub.disabled = !u.ok;
            }
            upBtns.push(ub);
            ups.append(ub);
          });
          towerBox.append(ups);
        }

        // ----- waves -----
        function describe(w) {
          const count = {};
          S.waveGroups(s, w).forEach(([type, n]) => { count[type] = (count[type] || 0) + n; });
          return Object.keys(count).map((t) => plural(count[t], D.BUGS[t].name)).join(', ');
        }

        let lastSend = '';
        function paintWave() {
          const w = s.wave + 1;
          const early = S.isEarly(s);
          const can = S.canSend(s) && !hold && !finished;
          const key = w + '|' + early + '|' + can + '|' + s.over + '|' + s.cleared;
          if (key === lastSend) return;
          lastSend = key;
          sendBtn.disabled = !can;
          sendBtn.textContent = !S.canSend(s) && !s.over ? 'Wave ' + s.wave + ' is coming' : early ? 'Send wave ' + w + ' early (+' + S.earlyBonus(w) + ')' : 'Start wave ' + w;
          nextEl.textContent = (o.race && w > D.LAST_WAVE) ? '' : 'Next: ' + describe(w) + '.';
          waveEl.textContent = 'Wave ' + Math.max(1, s.wave) + (s.wave <= D.LAST_WAVE ? ' of ' + D.LAST_WAVE : '');
        }

        function send() {
          if (hold || finished) return;
          if (!S.sendWave(s)) return;
          const fresh = [];
          S.waveGroups(s, s.wave).forEach(([type]) => { if (!seen.has(type)) { seen.add(type); fresh.push(type); } });
          // Say what a new kind of bug does the first time it turns up.
          const worth = fresh.filter((t) => t !== 'beetle');
          if (worth.length) ctx.setStatus('New: ' + worth.map((t) => D.BUGS[t].name.toLowerCase() + '. ' + D.BUGS[t].note).join(' '));
          else if (s.wave === 1) ctx.setStatus('Here they come.');
          drain();
        }

        function setSpeed(v) {
          speed = prefs.speed = v;
          savePrefs();
          speedBtn.textContent = 'Speed ' + v + '×';
        }
        setSpeed(speed);
        function setPaused(v) {
          paused = v;
          pauseBtn.textContent = paused ? 'Resume' : 'Pause';
          pauseBtn.setAttribute('aria-pressed', String(paused));
        }

        // ----- what the rules report back: sparks, sounds, endings -----
        function drain() {
          for (const e of s.events) {
            if (e.k === 'die') {
              const def = D.BUGS[e.type];
              for (let i = 0; i < (def.boss ? 14 : 4); i++) {
                const a = Math.random() * TAU;
                const v = 20 + Math.random() * (def.boss ? 70 : 40);
                fx.push({ k: 'bit', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.35 + Math.random() * 0.25, col: i % 2 ? def.col : '#f3e3a0' });
              }
              audio.play(def.boss ? 'boom' : 'die', 90);
            } else if (e.k === 'boom') { fx.push({ k: 'boom', x: e.x, y: e.y, r: e.r, t: 0, life: 0.3, col: e.type === 'acid' ? '150, 200, 60' : '240, 170, 80' }); if (e.type !== 'acid') audio.play('boom', 120); }
            else if (e.k === 'zap') { fx.push({ k: 'zap', pts: e.pts, t: 0, life: 0.14 }); audio.play('zap', 110); }
            else if (e.k === 'beam') { fx.push({ k: 'beam', x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, t: 0, life: 0.18 }); audio.play('beam', 90); }
            else if (e.k === 'pulse') fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r, t: 0, life: 0.45, col: '170, 225, 245' });
            else if (e.k === 'heal') fx.push({ k: 'ring', x: e.x, y: e.y, r: 52, t: 0, life: 0.4, col: '120, 220, 120' });
            else if (e.k === 'hit') fx.push({ k: 'bit', x: e.x, y: e.y, vx: 0, vy: -12, t: 0, life: 0.15, col: '#fff' });
            else if (e.k === 'shot') audio.play('shot', 90);
            else if (e.k === 'leak') { shake = 0.3; audio.play('leak', 150); }
            else if (e.k === 'coin') fx.push({ k: 'text', x: marks.gate.x, y: marks.gate.y, text: '+' + e.n, t: 0, life: 1.1 });
            else if (e.k === 'wave') audio.play('wave');
            else if (e.k === 'place' || e.k === 'up' || e.k === 'sell') { fx.push({ k: 'ring', x: e.x, y: e.y, r: 22, t: 0, life: 0.3, col: '255, 255, 255' }); audio.play(e.k); }
            else if (e.k === 'clear') {
              const gain = S.waveBonus(e.w) + e.pay;
              ctx.setStatus('Wave ' + e.w + ' cleared. +' + gain + ' coins.');
              audio.play('clear');
              const best = load('best', {});
              if ((best[bestKey] || 0) < s.cleared) { best[bestKey] = s.cleared; save('best', best); }
            } else if (e.k === 'won' && !o.race) showWon();
            else if (e.k === 'lost') audio.play('lost');
          }
          s.events.length = 0;
          if (s.over && !finished) finish();
        }

        function bestLine() {
          const best = load('best', {})[bestKey] || 0;
          return best ? ' Best on this map: wave ' + best + '.' : '';
        }

        function showWon() {
          hold = true;
          card.textContent = '';
          card.append(el('h2', '', 'The gate held'),
            el('p', '', 'All ' + D.LAST_WAVE + ' waves cleared with ' + s.lives + (s.lives === 1 ? ' life' : ' lives') + ' left. The bugs keep coming, tougher every wave.'));
          const row = el('div', 'gk-row');
          row.append(btn('primary', 'Keep going', () => { hold = false; card.hidden = true; lastSend = ''; }),
            btn('ghost', 'Finish here', () => { card.hidden = true; finish(); }));
          card.append(row);
          card.hidden = false;
        }

        function finish() {
          if (finished) return;
          finished = true;
          hold = false;
          pickShop(null);
          selectTower(null);
          lastSend = '';
          const res = { cleared: s.cleared, lives: s.lives };
          if (o.race) {
            ctx.setScore(o.who, plural(s.cleared, 'wave'));
            ctx.setStatus(ctx.names[o.who] + (s.lost ? ': the gate fell on wave ' + s.wave + '.' : ': all ' + D.LAST_WAVE + ' waves cleared with ' + s.lives + ' lives left.'));
            // Leave the last frame up for a moment before the device changes hands.
            ctx.after(o.who === 0 ? 1400 : 600, () => done(res));
            return;
          }
          ctx.end({ winner: null, text: (s.lost ? 'The gate fell on wave ' + s.wave + '. You cleared ' + plural(s.cleared, 'wave') + '.' : 'You held the gate for ' + plural(s.cleared, 'wave') + '.') + bestLine() });
          done(res);
        }

        // ----- pointer: build, pick a tower -----
        const towerAt = (p, reach) => {
          let best = null;
          let bd = reach;
          for (const tw of s.towers) {
            const d = Math.hypot(tw.x - p.x, tw.y - p.y);
            if (d < bd) { bd = d; best = tw; }
          }
          return best;
        };
        const clampSpot = (p) => ({ x: Math.max(S.TOWER_R + 1, Math.min(W - S.TOWER_R - 1, p.x)), y: Math.max(S.TOWER_R + 1, Math.min(H - S.TOWER_R - 1, p.y)) });
        const setGhost = (p) => { const q = clampSpot(p); ghost = { x: q.x, y: q.y, ok: S.canPlace(s, q.x, q.y) }; };
        function build(touch) {
          if (!ghost || !shop) return;
          if (!ghost.ok) { setInfo('', 'Nothing can be built there: keep off the lane, the ponds, rocks and flower beds, and other towers.'); return; }
          if (s.money < S.towerCost(s, shop)) { setInfo('', 'Not enough coins for a ' + D.TOWERS[shop].name.toLowerCase() + ' yet.'); return; }
          const type = shop;
          if (S.place(s, type, ghost.x, ghost.y)) {
            drain();
            // With a mouse, keep building the same thing while there is money for another.
            // On a touch screen the next tap is more likely meant for the new tower, so let go.
            if (!touch && s.money >= S.towerCost(s, type)) ghost = null; else pickShop(null);
          }
        }
        let dragging = false;
        ctx.on(cv.canvas, 'pointerdown', (e) => {
          audio.wake();
          if (finished || hold) return;
          const p = cv.point(e);
          if (shop) {
            if (e.pointerType === 'mouse') { setGhost(p); build(); return; }
            // Touch: the first tap shows the spot and its reach, a second tap on it builds.
            if (ghost && Math.hypot(p.x - ghost.x, p.y - ghost.y) < 20) { build(true); return; }
            setGhost(p);
            dragging = true;
            return;
          }
          selectTower(towerAt(p, e.pointerType === 'mouse' ? 15 : 22));
        });
        ctx.on(cv.canvas, 'pointermove', (e) => {
          if (!shop || finished) return;
          if (e.pointerType === 'mouse' || dragging) setGhost(cv.point(e));
        });
        ctx.on(window, 'pointerup', () => { dragging = false; });
        ctx.on(window, 'pointercancel', () => { dragging = false; });
        ctx.on(cv.canvas, 'pointerleave', (e) => { if (e.pointerType === 'mouse') ghost = null; });

        ctx.on(window, 'keydown', (e) => {
          if (!ctx.alive || finished || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
          const t = e.target;
          if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
          audio.wake();
          if (e.code === 'Space' || e.code === 'KeyN') { e.preventDefault(); send(); }
          else if (e.code === 'KeyP') setPaused(!paused);
          else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') setSpeed(Number(e.code.slice(5)));
          else if (e.code === 'Escape') { if (shop) pickShop(null); else if (picked) selectTower(null); }
        });

        // Space always means "next wave", even when the last button clicked still has the focus:
        // stop it from also pressing that button (Enter still presses buttons as usual).
        ctx.on(window, 'keyup', (e) => { if (e.code === 'Space' && e.target instanceof HTMLButtonElement && !finished) e.preventDefault(); });

        // ----- drawing -----
        function ring(x, y, r, ok) {
          g.fillStyle = ok ? 'rgba(255, 255, 255, .14)' : 'rgba(220, 60, 60, .16)';
          g.strokeStyle = ok ? 'rgba(255, 255, 255, .75)' : 'rgba(220, 60, 60, .85)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(x, y, r, 0, TAU);
          g.fill();
          g.stroke();
        }

        function draw(dt) {
          g.save();
          if (shake > 0) { shake -= dt; g.translate((Math.random() - 0.5) * 5 * (shake / 0.3), (Math.random() - 0.5) * 5 * (shake / 0.3)); }
          g.drawImage(bg, 0, 0, W, H);

          if (picked && picked.st.range) ring(picked.x, picked.y, picked.st.range, true);
          for (const tw of s.towers) {
            if (tw === picked) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(tw.x, tw.y, 15, 0, TAU); g.stroke(); }
            drawTower(g, tw.type, tw.x, tw.y, tw.a, tw.up, tw.flash, time);
          }

          for (const b of s.bugs) {
            const def = b.def;
            g.save();
            g.translate(b.x, b.y);
            // Hidden bugs are drawn faint, so you can see why most towers ignore them.
            if (def.hidden) g.globalAlpha = 0.5 + 0.12 * Math.sin(time * 6 + b.id);
            g.rotate(b.a);
            drawBug(g, def, b.stunT > 0 ? 0 : time, b);
            g.restore();
            if (b.hitT > 0) { g.fillStyle = 'rgba(255, 255, 255, .5)'; g.beginPath(); g.arc(b.x, b.y, def.r, 0, TAU); g.fill(); }
            if (b.slowT > 0 || b.stunT > 0) {
              g.strokeStyle = b.stunT > 0 ? 'rgba(255, 255, 255, .95)' : 'rgba(150, 220, 250, .9)';
              g.lineWidth = b.stunT > 0 ? 2 : 1.4;
              g.beginPath(); g.arc(b.x, b.y, def.r + 2.5, 0, TAU); g.stroke();
            }
            if (b.burnT > 0) {
              g.fillStyle = 'rgba(160, 215, 60, .95)';
              for (let i = 0; i < 3; i++) {
                const a = time * 4 + i * 2.1 + b.id;
                g.beginPath(); g.arc(b.x + Math.cos(a) * def.r * 0.7, b.y + Math.sin(a) * def.r * 0.7, 1.7, 0, TAU); g.fill();
              }
            }
            if (b.hp < b.max || def.boss) {
              const w = Math.max(12, def.r * 2.2);
              const y = b.y - def.r - 7;
              g.fillStyle = 'rgba(20, 20, 20, .6)';
              g.fillRect(b.x - w / 2 - 1, y - 1, w + 2, def.boss ? 6 : 4.5);
              g.fillStyle = def.boss ? '#e0b83a' : '#6fd36a';
              g.fillRect(b.x - w / 2, y, w * Math.max(0, b.hp / b.max), def.boss ? 4 : 2.5);
            }
          }

          for (const p of s.shots) {
            if (p.look === 'thorn') {
              const a = Math.atan2(p.ty - p.y, p.tx - p.x);
              g.strokeStyle = '#2f3b22'; g.lineWidth = 2; g.lineCap = 'round';
              g.beginPath(); g.moveTo(p.x - Math.cos(a) * 4, p.y - Math.sin(a) * 4); g.lineTo(p.x + Math.cos(a) * 3, p.y + Math.sin(a) * 3); g.stroke();
            } else {
              g.fillStyle = p.look === 'acid' ? '#a8d84a' : '#6b4a2f';
              g.strokeStyle = 'rgba(0, 0, 0, .4)'; g.lineWidth = 1;
              g.beginPath(); g.arc(p.x, p.y, p.look === 'acid' ? 3 : 4, 0, TAU); g.fill(); g.stroke();
            }
          }

          for (let i = fx.length - 1; i >= 0; i--) {
            const f = fx[i];
            f.t += dt;
            const k = f.t / f.life;
            if (k >= 1) { fx.splice(i, 1); continue; }
            if (f.k === 'bit') {
              g.fillStyle = f.col;
              g.globalAlpha = 1 - k;
              g.fillRect(f.x + f.vx * f.t - 1.2, f.y + f.vy * f.t - 1.2, 2.4, 2.4);
              g.globalAlpha = 1;
            } else if (f.k === 'boom') {
              g.fillStyle = `rgba(${f.col}, ${0.55 * (1 - k)})`;
              g.beginPath(); g.arc(f.x, f.y, f.r * (0.4 + 0.6 * k), 0, TAU); g.fill();
              g.strokeStyle = `rgba(255, 255, 255, ${0.8 * (1 - k)})`; g.lineWidth = 1.5; g.stroke();
            } else if (f.k === 'ring') {
              g.strokeStyle = `rgba(${f.col}, ${0.7 * (1 - k)})`; g.lineWidth = 2;
              g.beginPath(); g.arc(f.x, f.y, f.r * (0.3 + 0.7 * k), 0, TAU); g.stroke();
            } else if (f.k === 'zap') {
              g.strokeStyle = `rgba(255, 250, 190, ${1 - k})`; g.lineWidth = 2; g.lineJoin = 'round';
              g.beginPath(); g.moveTo(f.pts[0], f.pts[1]);
              for (let j = 2; j < f.pts.length; j += 2) {
                const mx = (f.pts[j - 2] + f.pts[j]) / 2 + (Math.random() - 0.5) * 9;
                const my = (f.pts[j - 1] + f.pts[j + 1]) / 2 + (Math.random() - 0.5) * 9;
                g.lineTo(mx, my); g.lineTo(f.pts[j], f.pts[j + 1]);
              }
              g.stroke();
            } else if (f.k === 'beam') {
              g.strokeStyle = `rgba(255, 255, 255, ${0.9 * (1 - k)})`; g.lineWidth = 1.6;
              g.beginPath(); g.moveTo(f.x0, f.y0); g.lineTo(f.x1, f.y1); g.stroke();
            } else if (f.k === 'text') {
              g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'center';
              g.fillStyle = `rgba(30, 30, 20, ${1 - k})`; g.fillText(f.text, f.x + 1, f.y - 14 - k * 16 + 1);
              g.fillStyle = `rgba(255, 228, 120, ${1 - k})`; g.fillText(f.text, f.x, f.y - 14 - k * 16);
            }
          }

          if (shop && ghost) {
            const st = D.TOWERS[shop].base;
            const ok = ghost.ok && s.money >= S.towerCost(s, shop);
            if (st.range) ring(ghost.x, ghost.y, st.range, ok);
            g.globalAlpha = 0.75;
            drawTower(g, shop, ghost.x, ghost.y, -Math.PI / 2, null, 0, time);
            g.globalAlpha = 1;
            if (!ok) { g.strokeStyle = 'rgba(220, 60, 60, .95)'; g.lineWidth = 2.5; g.beginPath(); g.arc(ghost.x, ghost.y, 14, 0, TAU); g.moveTo(ghost.x - 9, ghost.y - 9); g.lineTo(ghost.x + 9, ghost.y + 9); g.stroke(); }
          }
          g.restore();

          if (s.lives <= s.diff.lives * 0.25 && !s.over) {
            g.strokeStyle = `rgba(214, 69, 69, ${0.25 + 0.15 * Math.sin(time * 5)})`;
            g.lineWidth = 8;
            g.strokeRect(0, 0, W, H);
          }
          if (paused && !finished) {
            g.fillStyle = 'rgba(15, 20, 27, .45)';
            g.fillRect(0, 0, W, H);
            g.fillStyle = '#fff';
            g.font = '800 26px system-ui, sans-serif';
            g.textAlign = 'center';
            g.fillText('Paused', W / 2, H / 2);
            g.font = '600 13px system-ui, sans-serif';
            g.fillText('You can still build and upgrade.', W / 2, H / 2 + 22);
          }
        }

        let lastLives = -1;
        let lastCoins = -1;
        ctx.onFrame((dt) => {
          if (!game.isConnected) return; // this run was replaced by the next player's
          if (!paused && !hold && !finished) {
            acc += dt * speed;
            let n = 0;
            while (acc >= S.DT && n < 12 && !s.over) { S.step(s); acc -= S.DT; n++; }
            if (n === 12) acc = 0;
          }
          if (s.events.length || (s.over && !finished)) drain();
          time += dt;
          draw(dt);
          if (s.lives !== lastLives) { lastLives = s.lives; livesEl.textContent = s.lives; }
          if (s.money !== lastCoins) { lastCoins = s.money; coinEl.textContent = s.money; }
          paintAfford();
          paintWave();
        });
      }

      showMenu();
    },
  });
})();
