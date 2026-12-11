// The match on screen, shared by Cricket and Super Over. All the rules and the simulation live in
// cricket-core.js; this file draws the two views (from behind the batter, and the field from above),
// reads the bowler's and the batter's input, and keeps the scoreboard and scorecard up to date.
(() => {
  'use strict';

  const C = window.CricketCore;
  const W = 600, H = 440, TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  // Camera behind and above the batter, looking up the pitch.
  const CAM = { back: 8, h: 3.6, f: 560, hor: 118, cx: W / 2 };
  const proj = (x, y, z) => {
    const s = CAM.f / Math.max(0.6, y + CAM.back);
    return { x: CAM.cx + x * s, y: CAM.hor + (CAM.h - (z || 0)) * s, s };
  };
  const unproj = (sx, sy) => {
    const depth = (CAM.f * CAM.h) / Math.max(1, sy - CAM.hor);
    return { x: ((sx - CAM.cx) * depth) / CAM.f, y: depth - CAM.back };
  };
  // The field from above: bowler's end at the top.
  const FV = { cx: W / 2, cy: H / 2 + 2, k: 3.15 };
  const fpt = (x, y) => ({ x: FV.cx + x * FV.k, y: FV.cy - (y - C.FC.y) * FV.k });

  const METER_PERIOD = 1.2;
  const STYLE_KEYS = { KeyA: 'defend', KeyS: 'ground', KeyD: 'loft' };
  const SWING_KEYS = { KeyQ: 'in', KeyW: 'none', KeyE: 'out' };
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  function help(superOver) {
    return (superOver
      ? '<p>Six balls each and two wickets in hand. The higher total wins; if the scores are level you play another super over.</p>'
      : '<p>A limited-overs match between the Harbour Kites and the Marsh Lanterns. One side bats, the other bowls, then they swap and the second side chases the target. A tie is settled by a super over.</p>')
      + '<ul>'
      + '<li><b>Bowling:</b> pick a delivery (and swing for a pace bowler), drag the marker to where the ball should pitch, then press <b>Bowl</b> and stop the meter in the green band. Miss the band and the ball strays, which can mean a wide; run the meter into the red and it is a no-ball, with a free hit to follow.</li>'
      + '<li><b>Batting:</b> choose <b>Defend</b>, <b>Stroke</b> or <b>Loft</b>, then tap the wheel in the direction you want to hit as the ball reaches the bat. Up is straight back past the bowler, right is the off side, left is the leg side, down is behind you. Timing decides whether you middle it, mistime it, edge it or miss.</li>'
      + '<li>Play to the ball: drive full ones, cut and pull short ones, and hit with the line rather than across it.</li>'
      + '<li><b>Running:</b> once the ball is in the field, press <b>Run</b> for each run you want. If the throw beats you home you are run out.</li>'
      + '<li>Before each over the bowling side picks a bowler (nobody bowls two overs in a row, or more than a fifth of the overs) and a field: attacking, balanced or defensive.'
      + (superOver ? '' : ' In matches of five overs or more the first few overs are a powerplay with only two fielders allowed deep.') + '</li>'
      + '<li>Keys, bowling: <kbd>1</kbd>–<kbd>4</kbd> delivery, <kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> swing, arrows move the marker, <kbd>Space</kbd> bowls and stops the meter.</li>'
      + '<li>Keys, batting: <kbd>A</kbd> defend, <kbd>S</kbd> stroke, <kbd>D</kbd> loft; hold arrow keys for the direction and press <kbd>Space</kbd> to swing. <kbd>Space</kbd> also calls a run.</li>'
      + '<li>With two players on one device the bowler sets the ball up first, then the batter takes over. Online, each of you controls your own side.</li>'
      + '</ul>';
  }

  function start(ctx, cfg) {
    const css = getComputedStyle(document.documentElement);
    const v = (name, fb) => css.getPropertyValue(name).trim() || fb;
    const col = [v('--p0', '#d1478b'), v('--p1', '#3566e0')];
    const ink = v('--ink', '#18202b'), card = v('--card', '#fffdf8'), line = v('--line', '#dbd5c5');
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    const pal = dark
      ? { sky: ['#0d1420', '#1b2a3f'], stand: '#1a2230', grass: ['#1f5f37', '#1b5631'], field: '#174a2b', pitch: '#8f7f57', pitch2: '#7d6f4b', chalk: 'rgba(235,240,235,.8)', rope: '#d9d5c6' }
      : { sky: ['#8fc4ee', '#d5ecfb'], stand: '#5d6c84', grass: ['#46a35d', '#3d9753'], field: '#2f8149', pitch: '#d9c594', pitch2: '#cdb680', chalk: 'rgba(255,255,255,.92)', rope: '#fbfbf7' };
    const T = C.TEAMS;
    const human = (seat) => !ctx.isCpu(seat);
    // On a shared device the batter needs a moment to take over from the bowler.
    const RUNUP = ctx.cpu ? 1.05 : 1.5;
    // People get a wider timing window than the simulated batters; a tougher computer narrows it.
    const ASSIST = ctx.cpu ? ({ easy: 1.5, normal: 1.3, hard: 1.12 }[cfg.level] || 1.3) : 1.3;
    const who = (i) => (ctx.cpu ? (i === 0 ? 'You' : 'The computer') : T[i].short);
    if (!ctx.cpu) ctx.setNames(T[0].short, T[1].short);

    // Online both players share this page: the host's input is real, the guest's is replayed.
    const seatOf = (e) => (e && e.isTrusted === false ? 1 : 0);
    const mine = (e, seat) => !ctx.online || seatOf(e) === seat;
    // The guest sees and answers a little late; their own swings tell us roughly how late.
    const lagLog = [];
    let guestLag = 0.12;
    const lagOf = (e) => (ctx.online && seatOf(e) === 1 ? guestLag : 0);
    function learnLag(raw) {
      if (Math.abs(raw - guestLag) > 0.3) return;
      lagLog.push(clamp(raw, -0.05, 0.5));
      if (lagLog.length > 7) lagLog.shift();
      const s = lagLog.slice().sort((a, b) => a - b);
      guestLag = clamp(0.5 * guestLag + 0.5 * s[s.length >> 1], 0, 0.45);
    }

    // ---------- page ----------
    const board = ctx.el('div', 'ck-board');
    ctx.stage.append(board);
    const { canvas, g, point } = ctx.canvas(W, H);
    canvas.classList.add('ck-canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Cricket ground');
    const panel = ctx.el('div', 'ck-panel');
    const cardBox = ctx.el('details', 'ck-card');
    const cardBody = ctx.el('div', 'ck-card-body');
    cardBox.append(ctx.el('summary', '', 'Scorecard'), cardBody);
    ctx.stage.append(panel, cardBox);

    const btn = (cls, label, fn) => {
      const b = ctx.el('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', (e) => { if (ctx.alive) fn(e); });
      return b;
    };
    const press = (group, value) => group.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === value)));

    // Bowling panel
    const pBowl = ctx.el('div', 'ck-pane');
    const rowDel = ctx.el('div', 'ck-row'), rowSwing = ctx.el('div', 'ck-row'), rowGo = ctx.el('div', 'ck-row');
    const fieldSel = ctx.el('select', 'ck-field');
    Object.entries(C.FIELDS).forEach(([id, f]) => { const o = ctx.el('option', '', f.name + ' field'); o.value = id; fieldSel.append(o); });
    fieldSel.setAttribute('aria-label', 'Field setting');
    // Timing buttons answer on the press, not the release.
    const hot = (cls, label, fn) => {
      const b = ctx.el('button', cls, label);
      b.type = 'button';
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (ctx.alive) fn(e); });
      return b;
    };
    const bowlBtn = hot('primary ck-go', 'Bowl', (e) => { if (want && want.go && mine(e, want.seat)) want.go(e); });
    let fieldValue = 'balanced';
    fieldSel.addEventListener('change', (e) => {
      // Only the bowling side sets the field, and only before the meter starts.
      if (!m || !want || want.type !== 'aim' || !mine(e, m.inn.bowl)) { fieldSel.value = fieldValue; return; }
      fieldValue = fieldSel.value;
      C.setField(m, fieldValue);
      sc.field = C.fielders(m);
      paintBoard();
    });
    rowGo.append(fieldSel, bowlBtn);
    pBowl.append(rowDel, rowSwing, rowGo);
    let delBtns = [], swingBtns = [];

    // Batting panel
    const pBat = ctx.el('div', 'ck-pane ck-bat');
    const styleCol = ctx.el('div', 'ck-styles');
    const styleBtns = Object.entries(C.STYLES).map(([id, s]) => {
      const b = btn('ck-btn', s.name, (e) => setStyle(id, e));
      b.dataset.v = id;
      styleCol.append(b);
      return b;
    });
    const wheel = ctx.el('div', 'ck-wheel');
    wheel.innerHTML = '<svg viewBox="-64 -64 128 128" aria-label="Shot direction: tap to swing">'
      + '<circle r="60" class="rim"/><circle r="27" class="ring"/>'
      + [0, 45, 90, 135].map((a) => `<line class="spoke" x1="${-60 * Math.sin(a * Math.PI / 180)}" y1="${60 * Math.cos(a * Math.PI / 180)}" x2="${60 * Math.sin(a * Math.PI / 180)}" y2="${-60 * Math.cos(a * Math.PI / 180)}" transform="rotate(22.5)"/>`).join('')
      + '<rect x="-4" y="-13" width="8" height="26" rx="1.5" class="strip"/>'
      + '<text y="-43">Straight</text><text x="42" y="3">Off</text><text x="-42" y="3">Leg</text><text y="50">Fine</text>'
      + '<line class="aim" x1="0" y1="0" x2="0" y2="-58"/><circle class="aimdot" cx="0" cy="-58" r="5"/></svg>';
    const aimLine = wheel.querySelector('.aim'), aimDot = wheel.querySelector('.aimdot');
    const batHint = ctx.el('p', 'ck-hint', 'Tap the wheel where you want to hit, as the ball arrives.');
    pBat.append(styleCol, wheel, batHint);

    // Running, choosing and waiting
    const pRun = ctx.el('div', 'ck-pane ck-center');
    const runBtn = hot('primary ck-run', 'Run', (e) => { if (want && want.type === 'run' && mine(e, want.seat)) want.fn(); });
    pRun.append(runBtn, ctx.el('p', 'ck-hint', 'One press, one run. Beat the throw home.'));
    const pPick = ctx.el('div', 'ck-pane ck-pick');
    const pInfo = ctx.el('div', 'ck-pane ck-center');
    const pWatch = ctx.el('div', 'ck-pane ck-center');
    const watchText = ctx.el('p', 'ck-hint');
    pWatch.append(watchText);
    const panes = { bowl: pBowl, bat: pBat, run: pRun, pick: pPick, info: pInfo, watch: pWatch };
    Object.values(panes).forEach((p) => { p.hidden = true; panel.append(p); });
    function show(name, text) {
      Object.entries(panes).forEach(([k, p]) => { p.hidden = k !== name; });
      if (name === 'watch') watchText.textContent = text || '';
    }

    // ---------- state ----------
    let m = null;
    const played = [];      // every match of this game: the main one and any super overs
    let now = 0, want = null, textScale = 1;
    const sc = { view: 'pitch', ball: null, marker: null, meter: null, swing: null, cpuShot: null, stumps: 0, msg: null, reveal: '', run: null, runWant: false, runup: null, field: [], band: null, kind: 'pace', intro: null };
    const style = ['ground', 'ground'];   // each side's last chosen stroke
    const dir = [0, 0];                   // and last chosen direction
    const sel = [{}, {}];                 // last delivery per side and bowler kind
    const held = [new Set(), new Set()];
    const waiters = [];
    const sleep = (s) => new Promise((res) => waiters.push({ at: now + s, res }));
    const until = (fn) => new Promise((res) => waiters.push({ fn, res }));
    const measure = () => { textScale = clamp(W / (canvas.clientWidth || W), 1, 1.9); };
    ctx.on(window, 'resize', measure);
    const font = (px, weight) => `${weight || 700} ${Math.round(px * textScale)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const crowd = Array.from({ length: 170 }, (_, i) => [Math.random() * W, CAM.hor - 54 + Math.random() * 44, i % 5]);

    function setStyle(id, e) {
      const seat = m ? m.inn.bat : 0;
      if (e && !mine(e, seat)) return;
      style[seat] = id;
      press(styleBtns, id);
    }
    function setDir(seat, a) {
      dir[seat] = a;
      const x = (58 * Math.sin(a)).toFixed(1), y = (-58 * Math.cos(a)).toFixed(1);
      if (aimLine.getAttribute('x2') === x && aimLine.getAttribute('y2') === y) return;
      aimLine.setAttribute('x2', x); aimLine.setAttribute('y2', y);
      aimDot.setAttribute('cx', x); aimDot.setAttribute('cy', y);
    }
    const keyDir = (seat) => {
      const h = held[ctx.online ? seat : 0];
      const dx = (h.has('ArrowRight') ? 1 : 0) - (h.has('ArrowLeft') ? 1 : 0), dy = (h.has('ArrowUp') ? 1 : 0) - (h.has('ArrowDown') ? 1 : 0);
      return dx || dy ? Math.atan2(dx, dy) : null;
    };

    // ---------- scoreboard and scorecard ----------
    const sr = (runs, balls) => (balls ? ((runs / balls) * 6).toFixed(2) : '0.00');
    const lastName = (n) => n.replace(/^\S+\s/, '');
    const markClass = (s) => (s.includes('W') && s !== 'Wd' ? 'out' : s === '4' ? 'four' : s === '6' ? 'six' : /^(Wd|Nb)/.test(s) ? 'extra' : '');

    function paintBoard() {
      if (!m) return;
      const inn = m.inn, bt = T[inn.bat], bw = T[inn.bowl];
      const tags = [];
      if (m.superOver) tags.push('Super over');
      if (C.inPowerplay(m) && !inn.done) tags.push('Powerplay');
      if (inn.freeHit && !inn.done) tags.push('Free hit');
      let chase = '';
      if (inn.target != null) {
        const need = inn.target - inn.runs, left = C.ballsLeft(m);
        chase = inn.done ? '' : `<span class="ck-need">Need ${need} off ${left} · RRR ${sr(need, left)}</span>`;
      } else if (m.innings.length === 1 && !inn.done && inn.balls) {
        chase = `<span class="ck-need">Projected ${Math.round((inn.runs / inn.balls) * m.overs * 6)}</span>`;
      }
      const bat = (i) => {
        if (i == null || i < 0) return '';
        const b = inn.batters[i];
        return `<span class="ck-who${i === inn.striker ? ' on' : ''}">${esc(lastName(bt.players[i].name))}${i === inn.striker ? '*' : ''} <b>${b.runs}</b> (${b.balls})</span>`;
      };
      const bo = inn.bowler >= 0 ? inn.bowlers[inn.bowler] : null;
      board.innerHTML =
        `<div class="ck-line ck-score"><span class="ck-team" style="--c:${col[inn.bat]}">${esc(bt.short)}</span><b class="ck-total">${inn.runs}/${inn.wkts}</b>`
        + `<span>${C.oversText(inn.balls)}/${m.overs} ov</span><span>RR ${sr(inn.runs, inn.balls)}</span>${chase}</div>`
        + `<div class="ck-line ck-over"><span class="ck-lab">This over</span>${inn.over.map((s) => `<i class="ck-b ${markClass(s)}">${esc(s)}</i>`).join('') || '<i class="ck-b ghost">·</i>'}`
        + tags.map((t) => `<em class="ck-tag">${t}</em>`).join('') + '</div>'
        + `<div class="ck-line">${bat(inn.striker)}${bat(inn.non)}<span class="ck-dim">P'ship ${inn.part.runs} (${inn.part.balls})</span></div>`
        + `<div class="ck-line"><span class="ck-team" style="--c:${col[inn.bowl]}">${esc(bw.short)}</span>`
        + (bo ? `<span class="ck-who">${esc(lastName(bw.players[inn.bowler].name))} <b>${bo.wkts}/${bo.runs}</b> (${C.oversText(bo.balls)})</span><span class="ck-dim">${bw.players[inn.bowler].kind === 'pace' ? 'Pace' : 'Spin'} · ${C.FIELDS[inn.field].name} field</span>` : '<span class="ck-dim">choosing a bowler</span>')
        + '</div>';
      m.innings.forEach((n) => ctx.setScore(n.bat, n.runs + '/' + n.wkts));
      paintCard();
    }

    function inningsHTML(mm, inn) {
      const bt = T[inn.bat], bw = T[inn.bowl];
      const rows = inn.batters.filter((b) => b.came).map((b) => {
        const notOut = !b.out;
        return `<tr><th>${esc(bt.players[b.i].name)}</th><td class="how">${notOut ? 'not out' : esc(b.out)}</td><td><b>${b.runs}</b></td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td></tr>`;
      }).join('');
      const yet = inn.batters.filter((b) => !b.came).map((b) => lastName(bt.players[b.i].name));
      const bowl = inn.bowlers.filter((b) => b.balls || b.runs).map((b) =>
        `<tr><th>${esc(bw.players[b.i].name)}</th><td>${C.oversText(b.balls)}</td><td>${b.maidens}</td><td>${b.runs}</td><td><b>${b.wkts}</b></td><td>${sr(b.runs, b.balls)}</td></tr>`).join('');
      const best = inn.parts.slice().sort((a, b) => b.runs - a.runs)[0];
      return `<section><h3><span class="ck-team" style="--c:${col[inn.bat]}">${esc(bt.name)}</span> ${inn.runs}/${inn.wkts} <small>(${C.oversText(inn.balls)} ov${mm.superOver ? ', super over' : ''})</small></h3>`
        + `<table><thead><tr><th>Batting</th><td></td><td>R</td><td>B</td><td>4s</td><td>6s</td></tr></thead><tbody>${rows}</tbody></table>`
        + `<p>Extras ${inn.wides + inn.noBalls} (w ${inn.wides}, nb ${inn.noBalls})${yet.length ? ' · Did not bat: ' + esc(yet.join(', ')) : ''}</p>`
        + (inn.fow.length ? `<p>Fall of wickets: ${inn.fow.map((f) => `${f.wkt}-${f.runs} (${esc(lastName(f.name))}, ${C.oversText(f.balls)})`).join(', ')}</p>` : '')
        + (best && best.runs ? `<p>Best partnership: ${best.runs} off ${best.balls}</p>` : '')
        + (bowl ? `<table><thead><tr><th>Bowling</th><td>O</td><td>M</td><td>R</td><td>W</td><td>Econ</td></tr></thead><tbody>${bowl}</tbody></table>` : '')
        + '</section>';
    }
    function paintCard() {
      cardBody.innerHTML = played.map((mm) => mm.innings.map((inn) => inningsHTML(mm, inn)).join('')).join('');
    }

    // ---------- the flow of a match ----------
    function continueButton(text, label, seat) {
      return new Promise((res) => {
        pInfo.textContent = '';
        pInfo.append(ctx.el('p', 'ck-say', text), btn('primary', label || 'Continue', (e) => { if (seat == null || mine(e, seat)) res(); }));
        show('info');
        want = { type: 'info', seat, fn: res };
      }).then(() => { want = null; });
    }

    async function toss() {
      const winner = Math.random() < 0.5 ? 0 : 1;
      if (ctx.isCpu(winner)) {
        const bat = Math.random() < 0.5;
        await continueButton(`The computer's ${T[winner].name} win the toss and choose to ${bat ? 'bat' : 'bowl'} first.`, 'Start');
        return bat ? winner : 1 - winner;
      }
      ctx.setTurn(winner);
      return new Promise((res) => {
        pInfo.textContent = '';
        const row = ctx.el('div', 'ck-row');
        row.append(
          btn('primary', 'Bat first', (e) => { if (mine(e, winner)) res(winner); }),
          btn('primary', 'Bowl first', (e) => { if (mine(e, winner)) res(1 - winner); }),
        );
        pInfo.append(ctx.el('p', 'ck-say', `${ctx.cpu ? 'You' : T[winner].name} won the toss${ctx.cpu ? ' with the ' + T[winner].name : ''}. Bat or bowl?`), row);
        show('info');
      });
    }

    async function chooseBowler() {
      const inn = m.inn, seat = inn.bowl, team = T[seat].players;
      const list = C.eligibleBowlers(m);
      const over = Math.floor(inn.balls / 6) + 1;
      if (ctx.isCpu(seat)) {
        C.setBowler(m, C.cpuPickBowler(m));
        C.setField(m, C.cpuField(m));
      } else {
        ctx.setTurn(seat);
        ctx.setStatus(`${who(seat)}: choose who bowls over ${over}.`);
        const i = await new Promise((res) => {
          pPick.textContent = '';
          pPick.append(ctx.el('p', 'ck-hint', `Over ${over} of ${m.overs}: who bowls?`));
          const grid = ctx.el('div', 'ck-grid');
          list.slice(0, 6).forEach((pi) => {
            const p = team[pi], b = inn.bowlers[pi];
            const el = btn('ck-btn ck-bowler', '', (e) => { if (mine(e, seat)) res(pi); });
            el.append(ctx.el('b', '', lastName(p.name)), ctx.el('span', '', `${p.kind === 'pace' ? 'Pace' : 'Spin'} ${p.bowl} · ${b.wkts}/${b.runs} (${C.oversText(b.balls)})`));
            grid.append(el);
          });
          pPick.append(grid);
          show('pick');
          want = { type: 'pick', seat, fn: res, list };
        });
        want = null;
        if (!ctx.alive) return;
        C.setBowler(m, i);
      }
      fieldValue = fieldSel.value = inn.field;
      paintBoard();
    }

    // The bowler's three steps: delivery, marker, meter.
    function bowlerInput(seat, bw) {
      const kind = bw.kind, list = C.DELIVERIES[kind];
      const mem = sel[seat][kind] || (sel[seat][kind] = { type: list[0].id, swing: 'none', x: 0, y: 0 });
      const band = () => C.spec(kind, mem.type).len;
      const fit = () => { mem.x = clamp(mem.x, C.LINE[0], C.LINE[1]); mem.y = clamp(mem.y || (band()[0] + band()[1]) / 2, band()[0], band()[1]); sc.marker = { x: mem.x, y: mem.y }; sc.band = band(); };
      const pickType = (id, e) => { if (e && !mine(e, seat)) return; if (!want || want.type !== 'aim') return; mem.type = id; mem.y = 0; fit(); press(delBtns, id); };
      const pickSwing = (id, e) => { if (e && !mine(e, seat)) return; if (!want || want.type !== 'aim') return; mem.swing = id; press(swingBtns, id); };
      rowDel.textContent = '';
      delBtns = list.map((d) => { const b = btn('ck-btn', d.name, (e) => pickType(d.id, e)); b.dataset.v = d.id; rowDel.append(b); return b; });
      rowSwing.textContent = '';
      swingBtns = kind === 'pace' ? C.SWINGS.map(([id, name]) => { const b = btn('ck-btn', name, (e) => pickSwing(id, e)); b.dataset.v = id; rowSwing.append(b); return b; }) : [];
      rowSwing.hidden = kind !== 'pace';
      press(delBtns, mem.type);
      press(swingBtns, mem.swing);
      bowlBtn.textContent = 'Bowl';
      fieldSel.disabled = false;
      sc.meter = null;
      sc.kind = kind;
      fit();
      show('bowl');
      ctx.setTurn(seat);
      ctx.setStatus(`${who(seat)}: ${lastName(bw.name)} to bowl. Pick a delivery, drag the marker, then Bowl.`);
      return new Promise((res) => {
        want = {
          type: 'aim', seat, pickType, pickSwing,
          move(x, y) { mem.x = x; mem.y = y; fit(); },
          nudge(dx, dy) { mem.x += dx; mem.y += dy; fit(); },
          go(e) {
            if (want.type === 'aim') {
              want.type = 'meter';
              sc.meter = { t0: now, skill: bw.bowl / 100, stopped: null };
              bowlBtn.textContent = 'Stop';
              fieldSel.disabled = true;
              return;
            }
            const t = Math.max(0, now - sc.meter.t0 - lagOf(e));
            const ph = (t / METER_PERIOD) % 2, value = ph < 1 ? ph : 2 - ph;
            sc.meter.stopped = value;
            sc.band = null;
            want = null;
            res({ type: mem.type, swing: mem.swing, x: mem.x, y: mem.y, meter: value });
          },
        };
      });
    }

    async function playBall() {
      const inn = m.inn, bowlSeat = inn.bowl, batSeat = inn.bat;
      const bw = T[bowlSeat].players[inn.bowler], striker = T[batSeat].players[inn.striker];
      Object.assign(sc, { view: 'pitch', ball: null, marker: null, meter: null, swing: null, cpuShot: null, stumps: 0, msg: null, reveal: '', run: null, runWant: false, runup: null, band: null, kind: bw.kind });
      sc.field = C.fielders(m);
      press(styleBtns, style[batSeat]);
      setDir(batSeat, dir[batSeat]);
      paintBoard();
      let choice;
      if (ctx.isCpu(bowlSeat)) {
        ctx.setTurn(batSeat);
        show(human(batSeat) ? 'bat' : 'watch');
        ctx.setStatus(`${lastName(bw.name)} to ${lastName(striker.name)}${inn.freeHit ? ' · free hit' : ''}. Tap the wheel as the ball arrives.`);
        choice = C.cpuBowl(m);
        await sleep(0.7);
      } else {
        choice = await bowlerInput(bowlSeat, bw);
      }
      if (!ctx.alive) return;
      const d = C.makeDelivery(m, choice);
      paintBoard();
      sc.marker = { x: clamp(choice.x, C.LINE[0], C.LINE[1]), y: clamp(choice.y, C.spec(bw.kind, choice.type).len[0], C.spec(bw.kind, choice.type).len[1]) };

      // Run-up, then the ball is on its way.
      ctx.setTurn(batSeat);
      const t0 = now + RUNUP;
      sc.runup = { t0: now };
      sc.ball = { d, t0 };
      let shot = null;
      if (ctx.isCpu(batSeat)) {
        show('watch', `${lastName(striker.name)} is on strike.`);
        shot = C.cpuShot(m, d);
        sc.cpuShot = shot;
      } else {
        show('bat');
        ctx.setStatus(`${who(batSeat)}: ${lastName(striker.name)} on strike${inn.freeHit ? ' · free hit' : ''}. Tap the wheel as the ball arrives.`);
        want = {
          type: 'swing', seat: batSeat,
          fn(angle, e) {
            if (sc.swing || now < t0 + 0.1) return;
            const raw = now - t0 - d.tHit, lag = lagOf(e);
            if (lag || (ctx.online && seatOf(e) === 1)) learnLag(raw);
            setDir(batSeat, angle);
            sc.swing = { t: now - t0 - lag, angle, style: style[batSeat], at: now };
          },
        };
      }
      await until(() => now >= t0 + d.tHit);
      if (!ctx.alive) return;
      if (human(batSeat)) {
        if (!sc.swing) await until(() => sc.swing || now >= t0 + d.tStumps);
        want = null;
        shot = sc.swing ? { angle: sc.swing.angle, style: sc.swing.style, t: sc.swing.t, assist: ASSIST } : null;
      } else if (shot && shot.t > d.tHit) {
        await until(() => now >= t0 + Math.min(shot.t, d.tStumps));
      }
      if (!ctx.alive) return;
      const c = C.playShot(m, d, shot);
      let run = null;
      if (c.inPlay) {
        run = C.newRun(m, C.planField(m, d, c));
        sc.run = run;
        sc.view = 'field';
        if (human(batSeat)) {
          show('run');
          ctx.setStatus(`${C.shotName(shot.angle, shot.style, d.hz)}, ${c.label.toLowerCase()}. Press Run for each run.`);
          want = { type: 'run', seat: batSeat, fn() { sc.runWant = true; } };
        } else show('watch', 'The fielders are after it.');
        await until(() => run.done);
        want = null;
        if (!ctx.alive) return;
        await sleep(0.35);
      } else {
        const bowled = c.out === 'bowled' || c.voided === 'bowled' || c.out === 'lbw' || c.voided === 'lbw';
        await until(() => now >= t0 + (bowled ? d.tStumps : d.tEnd));
        if (c.out === 'bowled' || c.voided === 'bowled') sc.stumps = now;
        if (bowled) sc.ball = null;
        await sleep(0.2);
      }
      if (!ctx.alive) return;
      const sum = C.finishBall(m, d, c, run);
      const outSide = sum.r.out ? bowlSeat : batSeat;
      sc.msg = { text: sum.big, sub: sum.sub, c: sum.r.out ? col[outSide] : sum.r.boundary ? col[batSeat] : card, t0: now };
      sc.reveal = `${d.name}${d.swing ? (d.kind === 'spin' ? '' : d.swing < 0 ? ', swinging in' : ', swinging away') : ''} · ${d.kph} km/h`;
      paintBoard();
      ctx.setStatus(sum.text);
      show('watch', sc.reveal);
      await sleep(sum.r.out ? 2.3 : 1.6);
      if (sum.events.includes('over') && !inn.done && ctx.alive) {
        ctx.setStatus(`End of over ${inn.balls / 6}: ${T[batSeat].short} ${inn.runs}/${inn.wkts}.`);
      }
    }

    async function playMatch(overs, wickets, first, superOver) {
      m = C.createMatch({ overs, wickets, levels: [cfg.level, cfg.level], seed: (Math.random() * 2 ** 31) | 0, first, superOver });
      played.push(m);
      [0, 1].forEach((i) => ctx.setScore(i, null));
      for (let k = 0; k < 2; k++) {
        const inn = m.inn;
        sc.view = 'pitch';
        sc.field = [];
        sc.msg = null;
        paintBoard();
        if (k === 1) {
          const first1 = m.innings[0];
          ctx.setStatus(`${T[inn.bat].short} need ${inn.target} to win.`);
          await continueButton(`${T[first1.bat].name} made ${first1.runs}/${first1.wkts}. ${T[inn.bat].name} need ${inn.target} from ${overs * 6} balls.`, 'Start the chase');
        } else if (superOver && played.length > 1) {
          await continueButton(`Scores level. Super over: six balls each, two wickets. ${T[inn.bat].name} bat first.`, 'Start the super over');
        }
        if (!ctx.alive) return null;
        while (!m.inn.done && ctx.alive) {
          if (m.inn.needBowler) await chooseBowler();
          if (!ctx.alive) return null;
          await playBall();
        }
        if (!ctx.alive) return null;
        if (k === 0) C.nextInnings(m);
      }
      return m;
    }

    async function game() {
      paintIdle();
      let first = await toss();
      if (!ctx.alive) return;
      // On a short screen, bring the scoreboard, the ground and the controls into view together.
      if (!ctx.online && panel.getBoundingClientRect().bottom > window.innerHeight && board.scrollIntoView) board.scrollIntoView({ block: 'start', behavior: 'smooth' });
      let res = await playMatch(cfg.overs, cfg.wickets, first, !!cfg.superOver);
      let main = res;
      while (ctx.alive && res && res.result.winner == null) {
        // Level: the side that batted second goes first in the super over.
        first = 1 - res.first;
        res = await playMatch(1, 2, first, true);
      }
      if (!ctx.alive || !res) return;
      const r = res.result;
      let text = C.resultText(res, ctx.cpu ? ['You', 'The computer'] : [T[0].name, T[1].name]);
      if (res !== main) text += cfg.superOver ? ' in the replayed super over' : ' in the super over';
      const a = main.innings[0], b = main.innings[1];
      text += ` (${T[a.bat].short} ${a.runs}/${a.wkts}, ${T[b.bat].short} ${b.runs}/${b.wkts})`;
      ctx.setTurn(null);
      ctx.setStatus('Match over.');
      show('watch', 'Open the scorecard below for the full figures.');
      cardBox.open = true;
      ctx.end({ winner: r.winner, text: text + '.' });
      // Space was the swing and run key a moment ago; it should not also start the next match.
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    }

    function paintIdle() {
      board.innerHTML = `<div class="ck-line ck-score"><span class="ck-team" style="--c:${col[0]}">${esc(T[0].name)}</span><span>v</span><span class="ck-team" style="--c:${col[1]}">${esc(T[1].name)}</span></div>`
        + `<div class="ck-line"><span class="ck-dim">${cfg.superOver ? 'Super over: six balls each, two wickets' : cfg.overs + ' overs a side, ' + cfg.wickets + ' wickets'}</span></div>`;
    }

    // ---------- input ----------
    function markerFrom(e) {
      const p = point(e), w = unproj(p.x, p.y);
      want.move(w.x, w.y);
    }
    let dragging = null;
    ctx.on(canvas, 'pointerdown', (e) => {
      if (!want) return;
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      e.preventDefault();
      if (want.type === 'aim' && mine(e, want.seat)) { dragging = e.pointerId; canvas.setPointerCapture(e.pointerId); markerFrom(e); }
      else if (want.type === 'meter' && mine(e, want.seat)) want.go(e);
      else if (want.type === 'swing' && mine(e, want.seat)) want.fn(keyDir(want.seat) ?? dir[want.seat], e);
      else if (want.type === 'run' && mine(e, want.seat)) want.fn();
    });
    ctx.on(canvas, 'pointermove', (e) => { if (dragging === e.pointerId && want && want.type === 'aim') markerFrom(e); });
    const drop = (e) => { if (dragging === e.pointerId) dragging = null; };
    ctx.on(canvas, 'pointerup', drop);
    ctx.on(canvas, 'pointercancel', drop);

    ctx.on(wheel, 'pointerdown', (e) => {
      const seat = m ? m.inn.bat : 0;
      if (!mine(e, seat) || !human(seat)) return;
      e.preventDefault();
      const r = wheel.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const a = Math.hypot(dx, dy) < r.width * 0.06 ? 0 : Math.atan2(dx, -dy);
      if (want && want.type === 'swing') want.fn(a, e); else setDir(seat, a);
    });

    ctx.on(window, 'keyup', (e) => { held[seatOf(e)].delete(e.code); });
    ctx.on(window, 'blur', () => { held[0].clear(); held[1].clear(); });
    ctx.on(window, 'keydown', (e) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('dialog[open]') || ctx.over) return;
      const seat = seatOf(e);
      held[seat].add(e.code);
      const go = e.code === 'Space' || e.code === 'Enter';
      if (/^Arrow/.test(e.code) || e.code === 'Space') e.preventDefault();
      if (go && document.activeElement instanceof HTMLButtonElement) { document.activeElement.blur(); e.preventDefault(); }
      const batSeat = m ? m.inn.bat : 0;
      if (STYLE_KEYS[e.code] && human(batSeat)) { setStyle(STYLE_KEYS[e.code], e); return; }
      if (!want || !mine(e, want.seat == null ? seat : want.seat)) return;
      if (want.type === 'aim') {
        const n = /^Digit[1-4]$/.test(e.code) ? Number(e.code.slice(5)) - 1 : -1;
        const list = C.DELIVERIES[sc.kind];
        if (n >= 0 && list[n]) want.pickType(list[n].id);
        else if (SWING_KEYS[e.code] && sc.kind === 'pace') want.pickSwing(SWING_KEYS[e.code]);
        else if (e.code === 'ArrowLeft') want.nudge(-0.08, 0);
        else if (e.code === 'ArrowRight') want.nudge(0.08, 0);
        else if (e.code === 'ArrowUp') want.nudge(0, 0.3);
        else if (e.code === 'ArrowDown') want.nudge(0, -0.3);
        else if (go && !e.repeat) want.go(e);
      } else if (e.repeat) {
        /* held keys only steer */
      } else if (want.type === 'meter') { if (go) want.go(e); }
      else if (want.type === 'swing') { if (go) want.fn(keyDir(want.seat) ?? dir[want.seat], e); }
      else if (want.type === 'run') { if (go || e.code === 'KeyR') want.fn(); }
      else if (want.type === 'info') { if (go) want.fn(); }
      else if (want.type === 'pick') { const n = /^Digit[1-6]$/.test(e.code) ? Number(e.code.slice(5)) - 1 : -1; if (n >= 0 && want.list[n] != null) want.fn(want.list[n]); }
    });

    // ---------- drawing: from behind the batter ----------
    function quad(a, b, c2, d2) {
      g.beginPath();
      g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c2.x, c2.y); g.lineTo(d2.x, d2.y);
      g.closePath();
    }
    function person(x, y, colour, tall, lean) {
      const p = proj(x, y, 0), s = p.s, h = (tall || 1.78) * s;
      if (p.y < CAM.hor || s > 200) return;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(lean || 0);
      g.lineCap = 'round';
      g.strokeStyle = '#f4f1e6';
      g.lineWidth = Math.max(1.2, 0.13 * s);
      g.beginPath();
      g.moveTo(-0.1 * s, 0); g.lineTo(-0.08 * s, -h * 0.46);
      g.moveTo(0.1 * s, 0); g.lineTo(0.08 * s, -h * 0.46);
      g.stroke();
      g.fillStyle = colour;
      g.beginPath();
      g.roundRect(-0.21 * s, -h * 0.84, 0.42 * s, h * 0.42, 0.08 * s);
      g.fill();
      g.fillStyle = '#2a2f3a';
      g.beginPath();
      g.arc(0, -h * 0.92, Math.max(1.2, 0.12 * s), 0, TAU);
      g.fill();
      g.restore();
    }
    function stumps(y, broken) {
      const base = proj(0, y, 0), s = base.s;
      g.strokeStyle = '#f3e7c4';
      g.lineWidth = Math.max(1, 0.035 * s);
      g.lineCap = 'round';
      const t = broken ? clamp((now - broken) / 0.25, 0, 1) : 0;
      [-0.11, 0, 0.11].forEach((dx, i) => {
        const tilt = t * (i - 1) * 0.5 + t * 0.25;
        g.beginPath();
        g.moveTo(base.x + dx * s, base.y);
        g.lineTo(base.x + dx * s + Math.sin(tilt) * 0.71 * s, base.y - Math.cos(tilt) * 0.71 * s);
        g.stroke();
      });
      if (!broken) {
        g.beginPath();
        g.moveTo(base.x - 0.11 * s, base.y - 0.72 * s);
        g.lineTo(base.x + 0.11 * s, base.y - 0.72 * s);
        g.stroke();
      } else {
        g.fillStyle = '#f3e7c4';
        g.fillRect(base.x + (0.2 + t * 0.5) * s, base.y - (0.72 + Math.sin(t * Math.PI) * 0.6) * s, 0.12 * s, 0.03 * s);
      }
    }

    function drawBatter(seat) {
      const feet = proj(-0.44, 1.15, 0), s = feet.s;
      const sw = sc.swing ? clamp((now - sc.swing.at) / 0.16, 0, 1) : 0;
      g.save();
      g.globalAlpha = 0.92;
      g.translate(feet.x, feet.y);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // pads
      g.strokeStyle = '#f4f1e6';
      g.lineWidth = 0.17 * s;
      g.beginPath();
      g.moveTo(-0.15 * s, 0); g.lineTo(-0.13 * s, -0.78 * s);
      g.moveTo(0.17 * s, 0); g.lineTo(0.14 * s, -0.78 * s);
      g.stroke();
      // body and helmet
      g.fillStyle = col[seat];
      g.beginPath();
      g.roundRect(-0.27 * s, -1.5 * s, 0.56 * s, 0.76 * s, 0.1 * s);
      g.fill();
      g.fillStyle = '#232a36';
      g.beginPath();
      g.arc(0.02 * s, -1.66 * s, 0.15 * s, 0, TAU);
      g.fill();
      // bat: lifted behind until the swing, then through the line of the stroke
      const hx = 0.3 * s, hy = -1.02 * s;
      const a = sc.swing ? sc.swing.angle : 0;
      const up = { x: 0.35, y: -0.9 }, through = { x: Math.sin(a) * 0.95, y: -Math.cos(a) * 0.55 + 0.25 };
      const bx = lerp(up.x, through.x, sw), by = lerp(up.y, through.y, sw) - Math.sin(sw * Math.PI) * 0.15;
      g.strokeStyle = col[seat];
      g.lineWidth = 0.12 * s;
      g.beginPath();
      g.moveTo(0.2 * s, -1.38 * s); g.lineTo(hx, hy);
      g.stroke();
      g.strokeStyle = '#e8cf9a';
      g.lineWidth = 0.11 * s;
      g.beginPath();
      g.moveTo(hx, hy); g.lineTo(hx + bx * 0.86 * s, hy + by * 0.86 * s);
      g.stroke();
      g.restore();
    }

    function drawBall3d(b) {
      const p = proj(b.x, b.y, b.z), gp = proj(b.x, b.y, 0);
      const r = Math.max(2.4, 0.085 * p.s);
      g.fillStyle = 'rgba(0,0,0,.3)';
      g.beginPath();
      g.ellipse(gp.x, gp.y, r * 1.05, r * 0.42, 0, 0, TAU);
      g.fill();
      g.fillStyle = sc.ball && sc.ball.d.kind === 'spin' ? '#f1f1ea' : '#fbfaf5';
      g.strokeStyle = '#7a1f1f';
      g.lineWidth = Math.max(1, r * 0.28);
      g.beginPath();
      g.arc(p.x, p.y, r, 0, TAU);
      g.fill();
      g.stroke();
    }

    function drawMeter() {
      const mt = sc.meter;
      if (!mt) return;
      const x = W - 34 * Math.min(textScale, 1.4), w = 16 * Math.min(textScale, 1.4), y0 = H - 24, h = 190;
      let value = mt.stopped;
      if (value == null) { const ph = ((now - mt.t0) / METER_PERIOD) % 2; value = ph < 1 ? ph : 2 - ph; }
      const band = C.sweetBand(mt.skill), sweet = C.METER.sweet;
      g.fillStyle = card;
      g.strokeStyle = line;
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(x - 4, y0 - h - 4, w + 8, h + 8, 7);
      g.fill();
      g.stroke();
      g.fillStyle = dark ? '#3a4353' : '#d9d3c2';
      g.fillRect(x, y0 - h, w, h);
      g.fillStyle = '#e0a52c';
      g.fillRect(x, y0 - h * (sweet + band + 0.07), w, h * (2 * band + 0.14));
      g.fillStyle = '#2fa35a';
      g.fillRect(x, y0 - h * (sweet + band), w, h * 2 * band);
      g.fillStyle = '#d9534f';
      g.fillRect(x, y0 - h, w, h * (1 - C.METER.noBall));
      const y = y0 - h * value;
      g.fillStyle = ink;
      g.beginPath();
      g.moveTo(x - 9, y - 6); g.lineTo(x + 1, y); g.lineTo(x - 9, y + 6);
      g.closePath();
      g.fill();
      g.fillRect(x, y - 1.5, w, 3);
      if (mt.stopped != null) {
        const off = Math.abs(value - sweet);
        const word = value > C.METER.noBall ? 'No-ball!' : off <= band ? 'On the spot' : off <= band + 0.07 ? 'Close' : 'Loose';
        label(word, x - 14, y0 - h - 18, 'right');
      }
    }

    function label(text, x, y, align) {
      g.font = font(13);
      const tw = g.measureText(text).width + 18 * textScale, th = 24 * textScale;
      const x0 = align === 'right' ? x - tw + 22 : align === 'left' ? x : x - tw / 2;
      g.fillStyle = card;
      g.strokeStyle = line;
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(clamp(x0, 4, W - tw - 4), y - th / 2, tw, th, th / 2);
      g.fill();
      g.stroke();
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, clamp(x0, 4, W - tw - 4) + tw / 2, y + 1);
    }

    function drawPitchView() {
      const sky = g.createLinearGradient(0, 0, 0, CAM.hor);
      sky.addColorStop(0, pal.sky[0]);
      sky.addColorStop(1, pal.sky[1]);
      g.fillStyle = sky;
      g.fillRect(0, 0, W, CAM.hor);
      g.fillStyle = pal.stand;
      g.fillRect(0, CAM.hor - 58, W, 58);
      const tones = dark ? ['#3a4658', '#4a3f55', '#35505a', '#56503c', '#2f3b4c'] : ['#dfe5ee', '#f0c9d6', '#c5d6f5', '#f3e3b6', '#aab6c8'];
      crowd.forEach(([x, y, t]) => { g.fillStyle = tones[t]; g.fillRect(x, y, 4, 4); });
      g.fillStyle = pal.rope;
      g.fillRect(0, CAM.hor - 5, W, 5);
      // Mown stripes across the outfield.
      g.fillStyle = pal.grass[1];
      g.fillRect(0, CAM.hor, W, H - CAM.hor);
      let i = 0;
      for (let y = 70; y > -8; y -= 7) {
        const a = proj(0, y, 0).y, b = y - 7 <= -8 ? H : proj(0, y - 7, 0).y;
        g.fillStyle = pal.grass[i++ % 2];
        g.fillRect(0, Math.min(a, H), W, Math.min(b, H) - Math.min(a, H) + 1);
      }
      // The strip, creases and guide marks for wides.
      g.fillStyle = pal.pitch;
      quad(proj(-1.52, -1.6), proj(1.52, -1.6), proj(1.52, C.PITCH + 1.6), proj(-1.52, C.PITCH + 1.6));
      g.fill();
      g.fillStyle = pal.pitch2;
      quad(proj(-0.5, 2), proj(0.5, 2), proj(0.5, 9), proj(-0.5, 9));
      g.globalAlpha = 0.35;
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = pal.chalk;
      g.lineCap = 'butt';
      [[1.22, 1.83], [0, 1.32], [C.PITCH - 1.22, 1.83], [C.PITCH, 1.32]].forEach(([y, half]) => {
        const a = proj(-half, y), b = proj(half, y);
        g.lineWidth = Math.max(1, 0.05 * a.s);
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      });
      [-0.55, 0.95].forEach((x) => {
        const a = proj(x, 0), b = proj(x, 1.22);
        g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      });

      const bowlSeat = m ? m.inn.bowl : 1, batSeat = m ? m.inn.bat : 0;
      // Fielders in front of the bat, far ones first.
      sc.field.filter((f) => f.role === 'f' && f.y > 4).sort((a, b) => b.y - a.y).forEach((f) => person(f.x, f.y, col[bowlSeat]));
      stumps(C.PITCH, 0);
      person(1.1, C.PITCH - 0.6, col[batSeat]);
      // The bowler runs in, lets go, and follows through.
      let by = C.PITCH + 9, bx = -0.9;
      if (sc.runup) {
        const t = (now - sc.runup.t0) / RUNUP;
        by = t < 1 ? lerp(C.PITCH + 9, C.REL_Y + 0.4, t) : Math.max(C.REL_Y - 3, C.REL_Y + 0.4 - (t - 1) * 5);
        bx = t < 1 ? -0.9 : -0.9 - Math.min(0.5, (t - 1) * 0.8);
      }
      person(bx, by, col[bowlSeat], 1.85, sc.runup ? Math.sin(now * 16) * 0.06 : 0);

      // Where the ball may land, and where it is meant to.
      if (sc.band) {
        const a = proj(C.LINE[0], sc.band[0]), b = proj(C.LINE[1], sc.band[0]), c2 = proj(C.LINE[1], sc.band[1]), d2 = proj(C.LINE[0], sc.band[1]);
        g.fillStyle = 'rgba(255,255,255,.16)';
        quad(a, b, c2, d2);
        g.fill();
        g.setLineDash([5, 5]);
        g.strokeStyle = 'rgba(255,255,255,.7)';
        g.lineWidth = 1.5;
        g.stroke();
        g.setLineDash([]);
      }
      const ball = sc.ball ? C.ballAt(sc.ball.d, now - sc.ball.t0) : null;
      const flying = sc.ball && now >= sc.ball.t0 && ball.y > -CAM.back + 1.5;
      if (sc.marker && (!sc.ball || now - sc.ball.t0 < sc.ball.d.tBounce)) {
        const p = proj(sc.marker.x, sc.marker.y, 0), r = 0.3 * p.s;
        g.strokeStyle = col[bowlSeat];
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.lineWidth = Math.max(2, 0.05 * p.s);
        g.beginPath();
        g.ellipse(p.x, p.y, r, r * 0.42, 0, 0, TAU);
        g.fill();
        g.stroke();
      }
      if (flying && ball.y > 1.15) drawBall3d(ball);
      drawBatter(batSeat);
      stumps(0, sc.stumps);
      if (flying && ball.y <= 1.15) drawBall3d(ball);
      drawMeter();
      if (want && want.type === 'aim') label('Drag the marker · then Bowl', W / 2, CAM.hor + 22);
      if (sc.reveal) label(sc.reveal, W / 2, CAM.hor + 22);
    }

    // ---------- drawing: the field from above ----------
    function runnerPos(run, striker) {
      const a = 1.2, b = C.PITCH - 1.2;
      const from = (run.completed % 2 === 0) === striker ? a : b, to = from === a ? b : a;
      return { x: striker ? 0.9 : -0.9, y: run.running ? lerp(from, to, run.prog) : from };
    }

    function drawFieldView() {
      const run = sc.run, plan = run.plan, t = run.t;
      const bowlSeat = m.inn.bowl, batSeat = m.inn.bat;
      const ts = Math.min(textScale, 1.7);
      g.fillStyle = pal.stand;
      g.fillRect(0, 0, W, H);
      const R = C.FIELD_R * FV.k;
      g.fillStyle = pal.field;
      g.beginPath(); g.arc(FV.cx, FV.cy, R + 9, 0, TAU); g.fill();
      for (let i = 0; i < 6; i++) {
        g.fillStyle = pal.grass[i % 2];
        g.beginPath(); g.arc(FV.cx, FV.cy, R * (1 - i / 6), 0, TAU); g.fill();
      }
      g.strokeStyle = pal.rope;
      g.lineWidth = 3;
      g.beginPath(); g.arc(FV.cx, FV.cy, R, 0, TAU); g.stroke();
      g.setLineDash([4, 6]);
      g.strokeStyle = pal.chalk;
      g.lineWidth = 1.2;
      g.beginPath(); g.arc(FV.cx, FV.cy, C.RING_R * FV.k, 0, TAU); g.stroke();
      g.setLineDash([]);
      const p0 = fpt(-1.52, C.PITCH + 1.5), p1 = fpt(1.52, -1.5);
      g.fillStyle = pal.pitch;
      g.fillRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
      g.strokeStyle = pal.chalk;
      g.lineWidth = 1;
      [1.22, C.PITCH - 1.22].forEach((y) => { const a = fpt(-1.6, y), b = fpt(1.6, y); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); });

      // Ball: on its path, in a fielder's hands, or on its way back in.
      const S = plan.samples;
      const stopAt = plan.boundary ? plan.boundary.t : plan.touch ? plan.touch.t : S[S.length - 1].t;
      let ball;
      if (t < stopAt || plan.boundary) {
        const smp = S[Math.min(S.length - 1, Math.floor(Math.min(t, stopAt) / 0.02))];
        ball = { x: smp.x, y: smp.y, z: smp.z };
      } else if (run.thrown) {
        const u = clamp((t - run.thrown.t0) / Math.max(0.05, run.thrown.at - run.thrown.t0), 0, 1), e = C.ENDS[run.thrown.end];
        ball = { x: lerp(run.thrown.from.x, e.x, u), y: lerp(run.thrown.from.y, e.y, u), z: 3 * Math.sin(Math.PI * u) };
      } else ball = { x: plan.touch.x, y: plan.touch.y, z: plan.caught && plan.caught.held ? 1.2 : 0.3 };

      const dot = (x, y, r, fill, ring) => {
        const p = fpt(x, y);
        g.fillStyle = fill;
        g.strokeStyle = ring || '#10151c';
        g.lineWidth = 1.5;
        g.beginPath(); g.arc(p.x, p.y, r * ts, 0, TAU); g.fill(); g.stroke();
      };
      plan.field.forEach((f, i) => {
        let x = f.x, y = f.y;
        if (plan.touch && plan.touch.fi === i) {
          const u = clamp((t - f.react) / Math.max(0.05, plan.touch.t - f.react), 0, 1);
          x = lerp(f.x, plan.touch.x, u); y = lerp(f.y, plan.touch.y, u);
        }
        dot(x, y, f.role === 'f' ? 5 : 4.4, f.role === 'wk' ? '#f4c531' : col[bowlSeat], f.role === 'f' ? '#10151c' : '#fff');
      });
      [true, false].forEach((striker) => { const p = runnerPos(run, striker); dot(p.x, p.y, 4.6, col[batSeat], '#fff'); });
      const bp = fpt(ball.x, ball.y);
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.beginPath(); g.ellipse(bp.x, bp.y, 3.4 * ts, 2 * ts, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff';
      g.strokeStyle = '#7a1f1f';
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(bp.x, bp.y - ball.z * 2.2, (3 + Math.min(3, ball.z * 0.12)) * ts, 0, TAU); g.fill(); g.stroke();

      label((run.completed === 1 ? '1 run' : run.completed + ' runs') + (run.running ? ' · running' : ''), 12, 20 * ts, 'left');
      if (plan.touch) label(plan.field[plan.touch.fi].name, W - 34, 20 * ts, 'right');
    }

    function drawMessage() {
      const msg = sc.msg;
      if (!msg) return;
      const t = now - msg.t0, pop = 1 + 0.35 * Math.max(0, 1 - t / 0.18);
      g.save();
      g.translate(W / 2, H * 0.52);
      g.scale(pop, pop);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = font(msg.text.length > 12 ? 26 : 38, 900);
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

    ctx.onFrame((dt) => {
      now += dt;
      const run = sc.run;
      if (run && !run.done && m) {
        let go = false;
        if (ctx.isCpu(m.inn.bat)) go = C.cpuWantRun(m, run);
        else if (sc.runWant && !run.running) { go = true; sc.runWant = false; }
        C.stepRun(m, run, dt, go);
      }
      if (sc.cpuShot && sc.ball && !sc.swing && now >= sc.ball.t0 + sc.cpuShot.t) {
        sc.swing = { t: sc.cpuShot.t, angle: sc.cpuShot.angle, style: sc.cpuShot.style, at: now };
      }
      if (want && want.type === 'swing') { const a = keyDir(want.seat); if (a != null) setDir(want.seat, a); }
      for (let i = waiters.length - 1; i >= 0; i--) {
        const w = waiters[i];
        if (w.fn ? w.fn() : w.at <= now) waiters.splice(i, 1)[0].res();
      }
      if (sc.view === 'field' && sc.run) drawFieldView(); else drawPitchView();
      drawMessage();
    });

    measure();
    game();
  }

  window.CricketUI = { start, help };
})();
