// Poker Table: no-limit hold'em for 2 to 8 players, each on their own device (rooms, seats and
// connections are party.js; the rules are pokertable-engine.js). The host's view() hands each
// player only their own hole cards until a showdown.
(() => {
  'use strict';

  const E = window.PokerTableEngine;
  const { el, button, clamp } = window.Party;
  const RANK_LABEL = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const RANK_NAME = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  const SUIT_GLYPH = ['♠︎', '♥︎', '♦︎', '♣︎'];
  const SUIT_NAME = ['spades', 'hearts', 'diamonds', 'clubs'];

  // ---------- the game, on the hosting device ----------

  function host(ctx) {
    const seats = ctx.seats;
    const t = E.newTable(ctx.n);
    let h = null;
    let tags = [];
    let msg = '';
    let result = '';

    const autoAction = (L) => ({ type: L.toCall ? 'fold' : 'check' });

    // Anything a player sends that is not allowed is put right.
    function fix(L, a) {
      if (!a) return autoAction(L);
      if (a.type === 'fold') return L.toCall ? { type: 'fold' } : { type: 'check' };
      if (a.type === 'raise' && L.canRaise && Number.isFinite(a.to)) return { type: 'raise', to: clamp(Math.round(a.to), L.minTo, L.maxTo) };
      return { type: L.toCall ? 'call' : 'check' };
    }

    function describeAction(rec, who) {
      if (rec.type === 'fold') return ['Fold', who + ' folds.'];
      if (rec.type === 'check') return ['Check', who + ' checks.'];
      if (rec.type === 'call') return [(rec.allIn ? 'All-in call ' : 'Call ') + rec.amount, who + ' calls ' + rec.amount + (rec.allIn ? ' and is all-in.' : '.')];
      if (rec.allIn) return ['All-in ' + rec.to, who + ' goes all-in for ' + rec.to + '.'];
      if (rec.opened) return ['Bet ' + rec.to, who + ' bets ' + rec.to + '.'];
      return ['Raise to ' + rec.to, who + ' raises to ' + rec.to + '.'];
    }

    const withHand = (n) => 'with ' + (/^(Pair|Straight|Flush|Full|Royal)/.test(n) ? 'a ' : '') + n.toLowerCase();

    function resultText() {
      const r = h.result;
      if (r.type === 'fold') return ctx.name(r.winners[0]) + ' wins ' + r.pot + '.';
      return r.winners.map((p) => ctx.name(p) + ' wins ' + r.paid[p] + ' ' + withHand(r.names[p])).join('; ') + '.';
    }

    function view(i) {
      if (!h) return null;
      return {
        seats: seats.map((s, p) => {
          const dealt = h.dealt[p];
          let cards = null;
          if (dealt) {
            if (p === i || (h.reveal && !h.folded[p])) cards = h.hole[p].slice();
            else if (!h.folded[p]) cards = 'back';
          }
          return {
            stack: h.stacks[p], bet: h.bet[p], folded: dealt && h.folded[p], out: !dealt, cards,
            tag: tags[p] || '', win: h.done && !!h.result.won[p],
          };
        }),
        board: h.board.slice(),
        pot: h.done ? h.result.pot : E.pot(h),
        handNo: t.handNo, sb: h.sb, bb: h.bb, btn: h.btn, street: h.street,
        toAct: !h.done && h.toAct != null ? h.toAct : -1,
        done: h.done, msg, result,
      };
    }

    async function run() {
      while (ctx.alive()) {
        const before = t.handNo ? E.blindsFor(t.handNo)[1] : 0;
        h = E.startHand(t);
        tags = seats.map(() => '');
        tags[h.sbSeat] = 'Small blind ' + h.bet[h.sbSeat];
        tags[h.bbSeat] = 'Big blind ' + h.bet[h.bbSeat];
        result = '';
        msg = ctx.name(h.btn) + ' has the button.' + (before && h.bb > before ? ' Blinds are up to ' + h.sb + '/' + h.bb + '.' : '');
        ctx.sync();
        await ctx.sleep(900);

        while (ctx.alive() && !h.done) {
          if (h.toAct == null) {
            await ctx.sleep(h.reveal ? 1200 : 700);
            if (!ctx.alive()) return;
            const street = h.street;
            E.step(h);
            if (!h.done && h.street !== street) {
              tags = tags.map((tag, p) => (h.dealt[p] && (h.folded[p] || h.stacks[p] === 0) ? tag : ''));
              msg = ['', 'The flop.', 'The turn.', 'The river.'][h.street];
            }
            ctx.sync();
            continue;
          }
          const p = h.toAct;
          let a;
          if (ctx.isBot(p)) {
            ctx.sync();
            await ctx.sleep(550 + Math.random() * 650);
            if (!ctx.alive()) return;
            a = E.decide(h, p, ctx.level);
          } else {
            const L = E.legal(h);
            a = fix(L, await ctx.ask(p, { info: L, auto: () => autoAction(L) }));
            if (!ctx.alive()) return;
          }
          try { E.act(h, a); } catch { E.act(h, autoAction(E.legal(h))); }
          const [label, sentence] = describeAction(h.last, ctx.name(p));
          tags[p] = label;
          msg = sentence;
          ctx.sync();
        }
        if (!ctx.alive()) return;

        if (h.result.type === 'showdown') h.result.names.forEach((n, p) => { if (n) tags[p] = n; });
        else tags[h.result.winners[0]] = 'Wins ' + h.result.pot;
        result = resultText();
        if (t.stacks.filter((s) => s > 0).length < 2) {
          const w = t.stacks.findIndex((s) => s > 0);
          ctx.finish(w, result + ' ' + ctx.name(w) + ' wins the table in ' + t.handNo + (t.handNo === 1 ? ' hand.' : ' hands.'));
          return;
        }
        await ctx.pause(h.result.type === 'showdown' ? 9000 : 4500, result, 'Next hand');
      }
    }

    return { run, view };
  }

  // ---------- drawing, on every device ----------

  function build(ui) {
    let s = null;
    let raiseAmount = 0;
    let sizerKey = '';
    let boardKey = '';
    let boardShown = 0;

    const table = el('div', 'pt-table');
    const othersEl = el('div', 'pt-others');
    const mid = el('div', 'pt-mid');
    const boardEl = el('div', 'pt-board');
    const potEl = el('div', 'pt-pot');
    mid.append(boardEl, potEl);
    const meSlot = el('div');
    table.append(othersEl, mid, meSlot);

    const panel = el('div', 'poker-panel');
    const controls = el('div', 'poker-controls');
    const sizer = el('div', 'poker-sizer');
    const quick = el('div', 'poker-quick');
    const quickBtns = [['min', 'Min'], ['half', '½ pot'], ['pot', 'Pot'], ['max', 'All-in']].map(([key, label]) => {
      const b = button('poker-chipbtn', label, () => { if (legal()) setRaise(quickSize(key)); });
      quick.append(b);
      return b;
    });
    const slider = el('input', 'poker-slider');
    slider.type = 'range';
    slider.setAttribute('aria-label', 'Bet size');
    slider.addEventListener('input', () => {
      const L = legal();
      if (!L) return;
      let v = Number(slider.value);
      if (v > L.minTo && v < L.maxTo) v = clamp(Math.round(v / 10) * 10, L.minTo, L.maxTo);
      raiseAmount = v;
      paintButtons();
    });
    sizer.append(quick, slider);
    const actRow = el('div', 'poker-actions');
    const foldBtn = button('poker-btn poker-fold', 'Fold', () => choose('fold'));
    const callBtn = button('poker-btn poker-call', 'Check', () => choose('call'));
    const raiseBtn = button('poker-btn poker-raise', 'Bet', () => choose('raise'));
    actRow.append(foldBtn, callBtn, raiseBtn);
    controls.append(sizer, actRow);
    panel.append(controls);
    ui.root.append(table, panel);

    const legal = () => (s && s.phase === 'play' && s.ask ? s.ask : null);

    function cardEl(c, faceUp) {
      if (!faceUp || !Number.isInteger(c) || c < 0 || c > 51) {
        const b = el('div', 'poker-card poker-back');
        b.setAttribute('aria-label', 'Face-down card');
        return b;
      }
      const suit = c & 3;
      const d = el('div', 'poker-card' + (suit === 1 || suit === 2 ? ' poker-red' : ''));
      d.setAttribute('role', 'img');
      d.setAttribute('aria-label', RANK_NAME[c >> 2] + ' of ' + SUIT_NAME[suit]);
      d.append(el('b', '', RANK_LABEL[c >> 2]), el('span', '', SUIT_GLYPH[suit]));
      return d;
    }

    function seatEl(g, p, mine) {
      const seat = g.seats[p];
      const who = s.seats[p];
      const d = el('div', 'pt-seat' + (mine ? ' pt-me' : ''));
      if (p === g.toAct) d.classList.add('pt-turn');
      if (seat.win) d.classList.add('pt-win');
      if (seat.out) d.classList.add('pt-out');
      if (seat.folded) d.classList.add('pt-folded');
      const head = el('div', 'pt-head');
      head.append(el('span', 'pt-name', who.name));
      if (p === g.btn) {
        const b = el('i', 'pt-d', 'D');
        b.title = 'Dealer button';
        head.append(b);
      }
      const stack = el('span', 'pt-stack', seat.out ? 'Out' : String(seat.stack));
      const cards = el('div', 'pt-cards');
      if (Array.isArray(seat.cards)) seat.cards.slice(0, 2).forEach((c) => cards.append(cardEl(c, true)));
      else if (seat.cards === 'back') cards.append(cardEl(0, false), cardEl(0, false));
      const tag = el('div', 'pt-tag', seat.out ? '' : seat.tag || (who.away ? 'Away' : ''));
      if (mine) {
        const info = el('div', 'pt-info');
        info.append(head, stack, tag);
        d.append(cards, info);
      } else {
        d.append(head, stack, cards, tag);
      }
      return d;
    }

    function render(state) {
      s = state;
      const g = s.g;
      const n = s.seats.length;
      othersEl.textContent = '';
      for (let k = 1; k < n; k++) othersEl.append(seatEl(g, (s.you + k) % n, false));
      meSlot.textContent = '';
      meSlot.append(seatEl(g, s.you, true));

      // Only add the new board cards so the ones already down do not re-animate.
      const key = String(g.handNo);
      const board = Array.isArray(g.board) ? g.board.slice(0, 5) : [];
      if (key !== boardKey || board.length < boardShown) { boardKey = key; boardShown = 0; boardEl.textContent = ''; }
      if (!boardEl.children.length) for (let i = 0; i < 5; i++) boardEl.append(el('div', 'poker-card poker-slot'));
      for (; boardShown < board.length; boardShown++) {
        const c = cardEl(board[boardShown], true);
        c.classList.add('poker-dealt');
        boardEl.replaceChild(c, boardEl.children[boardShown]);
      }
      potEl.textContent = 'Pot ' + g.pot;
      controls.hidden = g.done || s.phase === 'over' || g.seats[s.you].out;

      const L = legal();
      const sk = L ? [g.handNo, g.street, L.minTo, L.maxTo, L.top, L.toCall].join('/') : '';
      if (sk !== sizerKey) {
        sizerKey = sk;
        if (L && L.canRaise) {
          slider.min = String(L.minTo);
          slider.max = String(L.maxTo);
          slider.step = '1';
          setRaise(L.minTo);
        }
      }
      paintButtons();
    }

    function status(state, secs) {
      const g = state.g;
      const lead = 'Hand ' + g.handNo + ' · Blinds ' + g.sb + '/' + g.bb + ' · ';
      if (state.phase === 'over') return state.banner;
      if (g.done) return lead + g.result;
      let text = lead + (g.msg || '');
      if (state.ask) text += ' · Your turn' + (secs ? ' (' + secs + 's)' : '');
      else if (g.toAct >= 0 && state.seats[g.toAct]) text += ' · Waiting for ' + state.seats[g.toAct].name;
      return text;
    }

    function quickSize(key) {
      const L = legal();
      if (key === 'min') return L.minTo;
      if (key === 'max') return L.maxTo;
      // A pot-sized raise is the call plus the pot as it would stand after calling.
      const to = L.top + (key === 'half' ? 0.5 : 1) * (L.pot + L.toCall);
      return clamp(Math.round(to / 10) * 10, L.minTo, L.maxTo);
    }

    function setRaise(v) {
      raiseAmount = v;
      slider.value = String(v);
      paintButtons();
    }

    function paintButtons() {
      const L = legal();
      const on = !!L;
      foldBtn.disabled = !on || L.toCall === 0;
      callBtn.disabled = !on;
      const canRaise = on && L.canRaise;
      raiseBtn.disabled = !canRaise;
      slider.disabled = !canRaise || L.minTo === L.maxTo;
      quickBtns.forEach((b) => { b.disabled = !canRaise; });
      if (!on) {
        callBtn.textContent = 'Check';
        raiseBtn.textContent = 'Bet';
        return;
      }
      const me = s.g.seats[s.you];
      callBtn.textContent = L.toCall === 0 ? 'Check' : 'Call ' + L.toCall + (L.toCall >= me.stack ? ' (all-in)' : '');
      if (!canRaise) { raiseBtn.textContent = 'Raise'; return; }
      const allIn = raiseAmount >= me.bet + me.stack;
      raiseBtn.textContent = allIn ? 'All-in ' + raiseAmount : (L.top === 0 ? 'Bet ' : 'Raise to ') + raiseAmount;
    }

    function choose(kind) {
      const L = legal();
      if (!L) return;
      let a;
      if (kind === 'fold') {
        if (L.toCall === 0) return;
        a = { type: 'fold' };
      } else if (kind === 'call') {
        a = { type: L.toCall === 0 ? 'check' : 'call' };
      } else {
        if (!L.canRaise) return;
        a = { type: 'raise', to: clamp(Math.round(raiseAmount), L.minTo, L.maxTo) };
      }
      // One action per turn: the buttons come back with the next picture of the table.
      ui.send(a);
      paintButtons();
    }

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
      if (e.code === 'KeyF') choose('fold');
      else if (e.code === 'KeyC') choose('call');
      else if (e.code === 'KeyR') choose('raise');
    });

    return { render, status };
  }

  window.Party.init({
    id: 'pokertable',
    title: 'Poker Table',
    prefix: 'detour-table-',
    help:
      '<p>No-limit Texas hold\'em for two to eight players. Everyone starts with 1000 chips; the last player with chips wins the table.</p>' +
      '<ul>' +
      '<li>Each hand you get two private cards that only your screen shows. Five shared cards arrive in stages: the flop (three), the turn and the river. Your hand is the best five cards out of the seven.</li>' +
      '<li>The dealer button <b>D</b> moves one seat each hand. The two players after it post the small and big blind. Blinds start at 10/20 and rise every 10 hands.</li>' +
      '<li>On your turn: <kbd>F</kbd> fold, <kbd>C</kbd> check or call, <kbd>R</kbd> bet or raise the amount on the slider. If your time runs out you check or fold.</li>' +
      '<li>If a player is all-in for less than the others, they can only win the part of the pot they matched; the rest goes to the best of the other hands.</li>' +
      '<li>Hands from best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, pair, high card.</li>' +
      '</ul>',
    host,
    build,
  });
})();
