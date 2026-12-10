(() => {
  'use strict';

  // ---------- rules and computer player (no DOM in here, so node can test it) ----------

  const KEEP = { easy: 0.45, normal: 0.8, hard: 1 };  // chance a revealed card is taken in at all
  const FADE = { easy: 0.2, normal: 0.06, hard: 0 };  // chance each remembered card slips away per missed turn
  const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

  const Rules = {
    // A shuffled deck: every picture number 0..pairs-1 twice.
    deck(pairs, rnd = Math.random) {
      const d = [];
      for (let i = 0; i < pairs; i++) d.push(i, i);
      for (let i = d.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [d[i], d[j]] = [d[j], d[i]];
      }
      return d;
    },

    game(deck) {
      const g = {
        deck,
        matched: new Int8Array(deck.length).fill(-1), // who took each card, -1 while on the table
        score: [0, 0],
        turn: 0,
        first: -1, // the card turned up and waiting for its partner
        get over() { return g.score[0] + g.score[1] === deck.length / 2; },
        canFlip: (i) => !g.over && g.matched[i] === -1 && i !== g.first,
        // Turn a card up. 'first' = waiting for the second; 'match' = pair taken, same player
        // again; 'miss' = both go back and the turn has passed.
        flip(i) {
          if (!g.canFlip(i)) return null;
          if (g.first < 0) { g.first = i; return { type: 'first', a: i }; }
          const a = g.first;
          g.first = -1;
          if (deck[a] === deck[i]) {
            g.matched[a] = g.matched[i] = g.turn;
            g.score[g.turn]++;
            return { type: 'match', a, b: i, by: g.turn };
          }
          g.turn = 1 - g.turn;
          return { type: 'miss', a, b: i };
        },
      };
      return g;
    },

    // The computer's memory of cards it has seen (its own flips and its opponent's).
    memory(level, rnd = Math.random) {
      const known = new Map();
      const unseen = (matched, skip) => {
        const out = [];
        for (let i = 0; i < matched.length; i++) if (matched[i] === -1 && i !== skip && !known.has(i)) out.push(i);
        return out;
      };
      const anyLive = (matched, skip) => {
        const out = [];
        for (let i = 0; i < matched.length; i++) if (matched[i] === -1 && i !== skip) out.push(i);
        return out;
      };
      return {
        known,
        see(i, picture) { if (known.has(i) || rnd() < KEEP[level]) known.set(i, picture); },
        drop(i) { known.delete(i); },
        fade() { [...known.keys()].forEach((i) => { if (rnd() < FADE[level]) known.delete(i); }); },
        // First card of a turn: one half of a pair it knows, otherwise something new.
        first(matched) {
          const seen = new Map();
          for (const [i, picture] of known) {
            if (matched[i] !== -1) continue;
            if (seen.has(picture)) return i;
            seen.set(picture, i);
          }
          const fresh = unseen(matched, -1);
          return pick(fresh.length ? fresh : anyLive(matched, -1), rnd);
        },
        // Second card: the partner if it remembers one, otherwise something new.
        second(matched, a, picture) {
          for (const [i, p] of known) if (i !== a && p === picture && matched[i] === -1) return i;
          const fresh = unseen(matched, a);
          return pick(fresh.length ? fresh : anyLive(matched, a), rnd);
        },
      };
    },
  };

  if (typeof module === 'object' && module.exports) { module.exports = Rules; return; }

  // ---------- page ----------

  // Eighteen little pictures on a 24 x 24 grid, drawn here from plain shapes.
  const ICONS = [
    ['sun', '<circle cx="12" cy="12" r="4.6" fill="#f2a900"/><path d="M12 1.5v3.4M12 19.1v3.4M1.5 12h3.4M19.1 12h3.4M4.6 4.6 7 7M17 17l2.4 2.4M4.6 19.4 7 17M17 7l2.4-2.4" stroke="#f2a900" stroke-width="2.2" stroke-linecap="round"/>'],
    ['moon', '<path d="M15.5 2.5a9.5 9.5 0 1 0 6 13.5A8 8 0 0 1 15.5 2.5z" fill="#5a63c7"/>'],
    ['star', '<polygon points="12,2 15,9 22,9.6 16.6,14.2 18.4,21.5 12,17.5 5.6,21.5 7.4,14.2 2,9.6 9,9" fill="#e07b1a"/>'],
    ['heart', '<path d="M12 21C5 15 2 11.5 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 3.5-3 7-10 13z" fill="#d93a5b"/>'],
    ['tree', '<rect x="10.4" y="15" width="3.2" height="7" fill="#8a5a2b"/><polygon points="12,2 20,16.5 4,16.5" fill="#2f9a56"/>'],
    ['house', '<polygon points="12,2.5 22,11.5 19,11.5 19,21 5,21 5,11.5 2,11.5" fill="#b5533c"/><rect x="10" y="14" width="4" height="7" fill="#fffdf8"/>'],
    ['fish', '<polygon points="15.5,12 22,6.5 22,17.5" fill="#1f93a8"/><ellipse cx="10.5" cy="12" rx="8" ry="5" fill="#1f93a8"/><circle cx="6.5" cy="10.8" r="1.1" fill="#fffdf8"/>'],
    ['drop', '<path d="M12 2C8 8 5 11.5 5 15a7 7 0 0 0 14 0c0-3.5-3-7-7-13z" fill="#2f7fd6"/>'],
    ['bolt', '<polygon points="13.5,1.5 4.5,13.5 11,13.5 9,22.5 19.5,10 13,10" fill="#c9a000"/>'],
    ['flower', '<g fill="#c85fb4"><circle cx="12" cy="6.3" r="3.7"/><circle cx="17.4" cy="10.2" r="3.7"/><circle cx="15.3" cy="16.6" r="3.7"/><circle cx="8.7" cy="16.6" r="3.7"/><circle cx="6.6" cy="10.2" r="3.7"/></g><circle cx="12" cy="12" r="3" fill="#f2c230"/>'],
    ['cloud', '<g fill="#7d93ad"><circle cx="7.5" cy="14.5" r="4.5"/><circle cx="13" cy="11" r="5.5"/><circle cx="17.5" cy="15" r="4"/><rect x="7.5" y="13" width="10" height="6"/></g>'],
    ['peak', '<polygon points="1.5,20.5 9,5 13,12.5 16,8.5 22.5,20.5" fill="#6b7a5a"/><polygon points="9,5 11.2,9.2 9,8.4 7,9.2" fill="#fffdf8"/>'],
    ['boat', '<path d="M2.5 15.5h19l-3.5 5.5H6z" fill="#3a4f8f"/><rect x="11" y="3" width="1.6" height="12" fill="#3a4f8f"/><polygon points="13.6,3.5 20,13.5 13.6,13.5" fill="#e2572b"/>'],
    ['key', '<g fill="none" stroke="#a8791a" stroke-width="2.6" stroke-linecap="round"><circle cx="7.5" cy="12" r="4.2"/><path d="M11.7 12H22M18 12v3.5M21.5 12v3"/></g>'],
    ['bell', '<path d="M12 3a6 6 0 0 0-6 6v5l-2.5 3.5h17L18 14V9a6 6 0 0 0-6-6z" fill="#d48a12"/><circle cx="12" cy="20" r="2" fill="#d48a12"/>'],
    ['apple', '<g fill="#cc3b32"><circle cx="9" cy="14" r="6"/><circle cx="15" cy="14" r="6"/></g><path d="M12 9c0-2.5.5-4 2-5.5" fill="none" stroke="#6b4a2b" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="16.5" cy="5.5" rx="2.6" ry="1.3" fill="#2f9a56" transform="rotate(-25 16.5 5.5)"/>'],
    ['brolly', '<path d="M2.5 12.5a9.5 9.5 0 0 1 19 0z" fill="#7a4fc2"/><path d="M12 12.5v6.5a2.2 2.2 0 0 1-4.4 0" fill="none" stroke="#7a4fc2" stroke-width="2" stroke-linecap="round"/>'],
    ['gem', '<polygon points="7,3 17,3 22,9.5 12,22 2,9.5" fill="#19a38a"/><path d="M2 9.5h20M7 3l5 6.5L17 3M12 9.5V22" fill="none" stroke="#fffdf8" stroke-opacity=".6" stroke-width="1"/>'],
  ];
  const SIZES = { '4x4': [4, 16], '4x5': [4, 20], '6x6': [6, 36] };

  Duo.init({
    id: 'pairs', title: 'Pairs',
    firstMove: true,
    accent: '#c2571f', accentDark: '#f08a4b',
    players: ['Pink', 'Blue'],
    options: [
      { id: 'size', label: 'Cards', value: '4x5', choices: [['4x4', '4 × 4'], ['4x5', '4 × 5'], ['6x6', '6 × 6']] },
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    help: '<p>The cards hide matching pairs of pictures. On your turn, turn over two cards.</p><ul>'
      + '<li>If they match you keep the pair, score a point and <strong>go again</strong>.</li>'
      + '<li>If not, they turn back over after a moment and the turn passes — so remember where everything was.</li>'
      + '<li>When every pair is found, the player with the most pairs wins.</li></ul>'
      + '<p>Tap or click a card, or <kbd>Tab</kbd> to it and press <kbd>Enter</kbd>.</p>',

    start(ctx) {
      const el = ctx.el;
      const [cols, count] = SIZES[ctx.opt.size] || SIZES['4x5'];
      const g = Rules.game(Rules.deck(count / 2));
      g.turn = ctx.first; // (g.first is the face-up card, not who starts)
      const mem = ctx.cpu ? Rules.memory(ctx.opt.level) : null;
      let busy = false; // two unmatched cards are on show

      const grid = el('div', 'pairs-grid');
      grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
      grid.style.maxWidth = cols * 92 + 'px';
      const cards = g.deck.map((picture, i) => {
        const b = el('button', 'pairs-card');
        b.type = 'button';
        const inner = el('span', 'pairs-in');
        const face = el('span', 'pairs-face');
        inner.append(el('span', 'pairs-back'), face);
        b.append(inner);
        b.addEventListener('click', () => { if (!busy && !ctx.over && !ctx.isCpu(g.turn)) reveal(i); });
        grid.append(b);
        return { b, face };
      });
      ctx.stage.append(grid);

      const label = (i, up) => {
        const where = `Card ${i + 1}, row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;
        cards[i].b.setAttribute('aria-label', up ? `${where}: ${ICONS[g.deck[i]][0]}` : `${where}, face down`);
      };
      cards.forEach((c, i) => label(i, false));

      function show(i) {
        // The picture is only put into the page when the card is first turned over.
        if (!cards[i].face.firstChild) {
          cards[i].face.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[g.deck[i]][1]}</svg>`;
        }
        cards[i].b.classList.add('up');
        label(i, true);
      }
      function hide(i) {
        cards[i].b.classList.remove('up');
        label(i, false);
      }

      const turnText = () => (ctx.isCpu(g.turn) ? "Computer's turn…" : ctx.names[g.turn] === 'You' ? 'Your turn — turn over two cards.' : ctx.names[g.turn] + "'s turn — turn over two cards.");
      const next = () => { if (!ctx.over && ctx.isCpu(g.turn)) ctx.after(750, cpuFlip); };

      function cpuFlip() {
        if (ctx.over || busy || !ctx.isCpu(g.turn)) return;
        reveal(g.first < 0 ? mem.first(g.matched) : mem.second(g.matched, g.first, g.deck[g.first]));
      }

      async function reveal(i) {
        const who = g.turn;
        const r = g.flip(i);
        if (!r) return;
        show(i);
        if (mem) mem.see(i, g.deck[i]);
        if (r.type === 'first') { next(); return; }
        busy = true;
        if (r.type === 'match') {
          await ctx.wait(420);
          if (!ctx.alive) return;
          [r.a, r.b].forEach((k) => {
            cards[k].b.classList.add('m' + who);
            cards[k].b.disabled = true;
            if (mem) mem.drop(k);
          });
          ctx.setScore(who, g.score[who]);
          busy = false;
          if (g.over) {
            ctx.setTurn(null);
            ctx.setStatus('');
            const [a, b] = g.score;
            ctx.end({ winner: a === b ? null : a > b ? 0 : 1 });
            return;
          }
          const nm = ctx.names[who];
          ctx.setStatus('A pair for ' + (nm === 'You' ? 'you — go again.' : nm + (ctx.isCpu(who) ? ' — it goes again.' : ' — go again.')));
        } else {
          ctx.setStatus('No match.');
          await ctx.wait(1100);
          if (!ctx.alive) return;
          hide(r.a);
          hide(r.b);
          if (mem) mem.fade();
          busy = false;
          ctx.setTurn(g.turn);
          ctx.setStatus(turnText());
        }
        next();
      }

      ctx.setScore(0, 0);
      ctx.setScore(1, 0);
      ctx.setTurn(g.turn);
      ctx.setStatus(turnText());
      next(); // the computer may have been given the first turn
    },
  });
})();
