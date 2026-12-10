(() => {
  'use strict';

  // =====================================================================
  // Rules + engine. No DOM in here, so node can run perft and self-play.
  // Board is 0x88: sq = rank * 16 + file, rank 0 is White's home rank.
  // A piece is type | colour << 3 (White 0, Black 1); 0 is an empty square.
  // =====================================================================
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const WHITE = 0, BLACK = 1;
  const KNIGHT_D = [33, 31, 18, 14, -33, -31, -18, -14];
  const BISHOP_D = [17, 15, -17, -15];
  const ROOK_D = [16, -16, 1, -1];
  const KING_D = [17, 15, -17, -15, 16, -16, 1, -1];
  // Move = from | to << 7 | captured << 14 | promotion << 18 | flag << 21
  const F_EP = 1, F_CASTLE = 2, F_DOUBLE = 3;
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';

  const board = new Int8Array(128);
  const kingSq = [4, 116];
  let side = WHITE;
  let castle = 0; // 1 WK, 2 WQ, 4 BK, 8 BQ
  let ep = -1;    // only set when an enemy pawn could actually take en passant
  let half = 0;   // plies since a capture or pawn move
  let ply = 0;
  let hLo = 0, hHi = 0;
  // Per-ply undo information and the hash after each ply (for repetition).
  const uCastle = [], uEp = [], uHalf = [], histLo = [0], histHi = [0];

  // Losing castling rights when a king or rook square is moved from or captured on.
  const cmask = new Int8Array(128).fill(15);
  cmask[4] = 12; cmask[0] = 13; cmask[7] = 14;
  cmask[116] = 3; cmask[112] = 7; cmask[119] = 11;

  // Zobrist keys from a fixed seed, so runs are reproducible.
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) | 0;
  };
  const zLo = new Int32Array(16 * 128).map(rnd);
  const zHi = new Int32Array(16 * 128).map(rnd);
  const zCastleLo = new Int32Array(16).map(rnd);
  const zCastleHi = new Int32Array(16).map(rnd);
  const zEpLo = new Int32Array(8).map(rnd);
  const zEpHi = new Int32Array(8).map(rnd);
  const zSideLo = rnd(), zSideHi = rnd();

  function computeHash() {
    let lo = 0, hi = 0;
    for (let sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = board[sq];
      if (p) { lo ^= zLo[p * 128 + sq]; hi ^= zHi[p * 128 + sq]; }
    }
    lo ^= zCastleLo[castle]; hi ^= zCastleHi[castle];
    if (ep >= 0) { lo ^= zEpLo[ep & 7]; hi ^= zEpHi[ep & 7]; }
    if (side === BLACK) { lo ^= zSideLo; hi ^= zSideHi; }
    return [lo, hi];
  }

  function load(fen) {
    const parts = fen.trim().split(/\s+/);
    board.fill(0);
    let rank = 7, file = 0;
    for (const ch of parts[0]) {
      if (ch === '/') { rank--; file = 0; continue; }
      if (ch >= '1' && ch <= '8') { file += Number(ch); continue; }
      const type = ' pnbrqk'.indexOf(ch.toLowerCase());
      const colour = ch === ch.toLowerCase() ? BLACK : WHITE;
      const sq = rank * 16 + file;
      board[sq] = type | colour << 3;
      if (type === K) kingSq[colour] = sq;
      file++;
    }
    side = parts[1] === 'b' ? BLACK : WHITE;
    castle = 0;
    const c = parts[2] || '-';
    if (c.includes('K')) castle |= 1;
    if (c.includes('Q')) castle |= 2;
    if (c.includes('k')) castle |= 4;
    if (c.includes('q')) castle |= 8;
    ep = -1;
    if (parts[3] && parts[3] !== '-') ep = (parts[3].charCodeAt(1) - 49) * 16 + (parts[3].charCodeAt(0) - 97);
    half = Number(parts[4]) || 0;
    ply = 0;
    [hLo, hHi] = computeHash();
    histLo.length = histHi.length = 1;
    histLo[0] = hLo; histHi[0] = hHi;
  }

  function attacked(sq, by) {
    const pawn = P | by << 3;
    if (by === WHITE) {
      if (!((sq - 15) & 0x88) && board[sq - 15] === pawn) return true;
      if (!((sq - 17) & 0x88) && board[sq - 17] === pawn) return true;
    } else {
      if (!((sq + 15) & 0x88) && board[sq + 15] === pawn) return true;
      if (!((sq + 17) & 0x88) && board[sq + 17] === pawn) return true;
    }
    const knight = N | by << 3, king = K | by << 3;
    for (let i = 0; i < 8; i++) {
      let to = sq + KNIGHT_D[i];
      if (!(to & 0x88) && board[to] === knight) return true;
      to = sq + KING_D[i];
      if (!(to & 0x88) && board[to] === king) return true;
    }
    const bishop = B | by << 3, rook = R | by << 3, queen = Q | by << 3;
    for (let i = 0; i < 4; i++) {
      let d = BISHOP_D[i], to = sq + d;
      while (!(to & 0x88)) {
        const p = board[to];
        if (p) { if (p === bishop || p === queen) return true; break; }
        to += d;
      }
      d = ROOK_D[i]; to = sq + d;
      while (!(to & 0x88)) {
        const p = board[to];
        if (p) { if (p === rook || p === queen) return true; break; }
        to += d;
      }
    }
    return false;
  }

  const inCheck = () => attacked(kingSq[side], side ^ 1);

  function pushPawn(out, from, to, cap, promoting, capsOnly) {
    const base = from | to << 7 | cap << 14;
    if (!promoting) { out.push(base); return; }
    out.push(base | Q << 18);
    if (!capsOnly) out.push(base | R << 18, base | B << 18, base | N << 18);
  }

  // Pseudo-legal moves (own king may be left in check; callers filter that).
  // capsOnly: captures and queen promotions, for the quiescence search.
  function gen(out, capsOnly) {
    out.length = 0;
    const us = side, them = us ^ 1;
    for (let sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = board[sq];
      if (!p || (p >> 3) !== us) continue;
      const t = p & 7;
      if (t === P) {
        const dir = us === WHITE ? 16 : -16;
        const rank = sq >> 4;
        const promoting = rank === (us === WHITE ? 6 : 1);
        const one = sq + dir;
        if (!board[one]) {
          if (promoting) pushPawn(out, sq, one, 0, true, capsOnly);
          else if (!capsOnly) {
            out.push(sq | one << 7);
            if (rank === (us === WHITE ? 1 : 6) && !board[one + dir]) out.push(sq | (one + dir) << 7 | F_DOUBLE << 21);
          }
        }
        for (let d = dir - 1; d <= dir + 1; d += 2) {
          const to = sq + d;
          if (to & 0x88) continue;
          const c = board[to];
          if (c) { if ((c >> 3) === them) pushPawn(out, sq, to, c, promoting, capsOnly); }
          else if (to === ep) out.push(sq | to << 7 | (P | them << 3) << 14 | F_EP << 21);
        }
      } else if (t === N || t === K) {
        const dirs = t === N ? KNIGHT_D : KING_D;
        for (let i = 0; i < 8; i++) {
          const to = sq + dirs[i];
          if (to & 0x88) continue;
          const c = board[to];
          if (!c) { if (!capsOnly) out.push(sq | to << 7); }
          else if ((c >> 3) === them) out.push(sq | to << 7 | c << 14);
        }
      } else {
        const dirs = t === B ? BISHOP_D : t === R ? ROOK_D : KING_D;
        for (let i = 0; i < dirs.length; i++) {
          const d = dirs[i];
          let to = sq + d;
          while (!(to & 0x88)) {
            const c = board[to];
            if (!c) { if (!capsOnly) out.push(sq | to << 7); }
            else { if ((c >> 3) === them) out.push(sq | to << 7 | c << 14); break; }
            to += d;
          }
        }
      }
    }
    if (capsOnly) return out;
    // Castling: rights intact, squares between empty, king not in, through or into check.
    const home = us === WHITE ? 4 : 116;
    const rights = us === WHITE ? castle & 3 : castle >> 2;
    if (rights && kingSq[us] === home && !attacked(home, them)) {
      const rook = R | us << 3;
      if ((rights & 1) && !board[home + 1] && !board[home + 2] && board[home + 3] === rook &&
          !attacked(home + 1, them) && !attacked(home + 2, them)) {
        out.push(home | (home + 2) << 7 | F_CASTLE << 21);
      }
      if ((rights & 2) && !board[home - 1] && !board[home - 2] && !board[home - 3] && board[home - 4] === rook &&
          !attacked(home - 1, them) && !attacked(home - 2, them)) {
        out.push(home | (home - 2) << 7 | F_CASTLE << 21);
      }
    }
    return out;
  }

  function make(m) {
    const from = m & 127, to = (m >> 7) & 127, cap = (m >> 14) & 15, promo = (m >> 18) & 7, flag = m >> 21;
    const p = board[from], us = side, them = us ^ 1;
    uCastle[ply] = castle; uEp[ply] = ep; uHalf[ply] = half;
    if (ep >= 0) { hLo ^= zEpLo[ep & 7]; hHi ^= zEpHi[ep & 7]; }
    hLo ^= zCastleLo[castle]; hHi ^= zCastleHi[castle];
    half++;
    if (cap) {
      half = 0;
      const csq = flag === F_EP ? (us === WHITE ? to - 16 : to + 16) : to;
      board[csq] = 0;
      hLo ^= zLo[cap * 128 + csq]; hHi ^= zHi[cap * 128 + csq];
    }
    board[from] = 0;
    hLo ^= zLo[p * 128 + from]; hHi ^= zHi[p * 128 + from];
    let np = p;
    if ((p & 7) === P) { half = 0; if (promo) np = promo | us << 3; }
    board[to] = np;
    hLo ^= zLo[np * 128 + to]; hHi ^= zHi[np * 128 + to];
    if ((p & 7) === K) {
      kingSq[us] = to;
      if (flag === F_CASTLE) {
        const rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1;
        const rook = board[rf];
        board[rf] = 0; board[rt] = rook;
        hLo ^= zLo[rook * 128 + rf] ^ zLo[rook * 128 + rt];
        hHi ^= zHi[rook * 128 + rf] ^ zHi[rook * 128 + rt];
      }
    }
    castle &= cmask[from] & cmask[to];
    ep = -1;
    if (flag === F_DOUBLE) {
      const foe = P | them << 3;
      if ((!((to - 1) & 0x88) && board[to - 1] === foe) || (!((to + 1) & 0x88) && board[to + 1] === foe)) ep = (from + to) >> 1;
    }
    if (ep >= 0) { hLo ^= zEpLo[ep & 7]; hHi ^= zEpHi[ep & 7]; }
    hLo ^= zCastleLo[castle] ^ zSideLo; hHi ^= zCastleHi[castle] ^ zSideHi;
    side = them;
    ply++;
    histLo[ply] = hLo; histHi[ply] = hHi;
  }

  function unmake(m) {
    const from = m & 127, to = (m >> 7) & 127, cap = (m >> 14) & 15, promo = (m >> 18) & 7, flag = m >> 21;
    ply--;
    side ^= 1;
    const us = side;
    castle = uCastle[ply]; ep = uEp[ply]; half = uHalf[ply];
    hLo = histLo[ply]; hHi = histHi[ply];
    const p = promo ? P | us << 3 : board[to];
    board[to] = 0;
    board[from] = p;
    if (cap) board[flag === F_EP ? (us === WHITE ? to - 16 : to + 16) : to] = cap;
    if ((p & 7) === K) {
      kingSq[us] = from;
      if (flag === F_CASTLE) {
        const rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1;
        board[rf] = board[rt]; board[rt] = 0;
      }
    }
  }

  // A "pass" for null-move pruning in the search.
  function makeNull() {
    uCastle[ply] = castle; uEp[ply] = ep; uHalf[ply] = half;
    if (ep >= 0) { hLo ^= zEpLo[ep & 7]; hHi ^= zEpHi[ep & 7]; }
    ep = -1;
    half = 0; // keeps repetition scans from reaching across the pass
    hLo ^= zSideLo; hHi ^= zSideHi;
    side ^= 1;
    ply++;
    histLo[ply] = hLo; histHi[ply] = hHi;
  }
  function unmakeNull() {
    ply--;
    side ^= 1;
    castle = uCastle[ply]; ep = uEp[ply]; half = uHalf[ply];
    hLo = histLo[ply]; hHi = histHi[ply];
  }

  function legalMoves() {
    const out = [];
    const list = gen([], false);
    const us = side;
    for (let i = 0; i < list.length; i++) {
      make(list[i]);
      if (!attacked(kingSq[us], side)) out.push(list[i]);
      unmake(list[i]);
    }
    return out;
  }

  // How many earlier positions (same side to move, since the last irreversible move) equal this one.
  function repeats() {
    let n = 0;
    for (let i = ply - 2; i >= ply - half && i >= 0; i -= 2) {
      if (histLo[i] === hLo && histHi[i] === hHi) n++;
    }
    return n;
  }

  // K v K, K+minor v K, or only bishops that all stand on one square colour.
  function insufficient() {
    let knights = 0, light = 0, darkB = 0;
    for (let sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const t = board[sq] & 7;
      if (t === P || t === R || t === Q) return false;
      if (t === N) knights++;
      if (t === B) { if (((sq >> 4) + sq) & 1) light++; else darkB++; }
    }
    if (knights + light + darkB <= 1) return true;
    return knights === 0 && (light === 0 || darkB === 0);
  }

  // null while the game goes on, else { type, winner } (winner null for a draw).
  function outcome(moves) {
    const list = moves || legalMoves();
    if (!list.length) return inCheck() ? { type: 'checkmate', winner: side ^ 1 } : { type: 'stalemate', winner: null };
    if (insufficient()) return { type: 'material', winner: null };
    if (repeats() >= 2) return { type: 'threefold', winner: null };
    if (half >= 100) return { type: 'fifty', winner: null };
    return null;
  }

  function perft(depth) {
    const list = gen([], false);
    const us = side;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      make(list[i]);
      if (!attacked(kingSq[us], side)) n += depth <= 1 ? 1 : perft(depth - 1);
      unmake(list[i]);
    }
    return n;
  }

  // ---------- evaluation: material + piece-square tables ----------
  const VAL = [0, 100, 320, 330, 500, 900, 0];
  const PHASE = [0, 0, 1, 1, 2, 4, 0];
  // Tables are written as seen by White with rank 8 on the first row.
  const T = [null,
    [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  ];
  const KING_MG = [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20];
  const KING_EG = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  const pst = new Int16Array(16 * 128);
  const kingMg = new Int16Array(2 * 128), kingEg = new Int16Array(2 * 128);
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = r * 16 + f, wi = (7 - r) * 8 + f, bi = r * 8 + f;
      for (let t = P; t <= Q; t++) {
        pst[t * 128 + sq] = VAL[t] + T[t][wi];
        pst[(t | 8) * 128 + sq] = VAL[t] + T[t][bi];
      }
      kingMg[sq] = KING_MG[wi]; kingMg[128 + sq] = KING_MG[bi];
      kingEg[sq] = KING_EG[wi]; kingEg[128 + sq] = KING_EG[bi];
    }
  }

  // Score in centipawns from the point of view of the side to move.
  function evaluate() {
    let s = 0, phase = 0, wb = 0, bb = 0;
    for (let sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = board[sq];
      if (!p) continue;
      const t = p & 7;
      if (t === K) continue;
      if (p < 8) { s += pst[p * 128 + sq]; if (t === B) wb++; } else { s -= pst[p * 128 + sq]; if (t === B) bb++; }
      phase += PHASE[t];
    }
    if (wb >= 2) s += 30;
    if (bb >= 2) s -= 30;
    if (phase > 24) phase = 24;
    const wk = kingSq[0], bk = kingSq[1];
    s += ((kingMg[wk] - kingMg[128 + bk]) * phase + (kingEg[wk] - kingEg[128 + bk]) * (24 - phase)) / 24 | 0;
    // With a won ending, drive the bare king to the edge and bring our own king up,
    // otherwise a shallow search shuffles forever with king and queen against king.
    if (phase <= 10 && (s > 350 || s < -350)) {
      const lk = s > 0 ? bk : wk;
      const lf = lk & 7, lr = lk >> 4;
      const edge = Math.max(3 - lf, lf - 4) + Math.max(3 - lr, lr - 4);
      const dist = Math.abs((wk & 7) - (bk & 7)) + Math.abs((wk >> 4) - (bk >> 4));
      const bonus = edge * 12 + (14 - dist) * 5;
      s += s > 0 ? bonus : -bonus;
    }
    return side === WHITE ? s : -s;
  }

  // ---------- search: iterative deepening alpha-beta with quiescence ----------
  const MATE = 30000, INF = 32000, MAX_PLY = 64;
  const TT_SIZE = 1 << 18;
  const ttKey = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE); // best move only, for ordering
  const lists = [], scores = [];
  for (let i = 0; i < MAX_PLY; i++) { lists.push([]); scores.push([]); }
  const killers = new Int32Array(MAX_PLY * 2);
  const historyT = new Int32Array(16 * 128);
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  let nodes = 0, deadline = 0, stop = false;

  function scoreMoves(list, sc, sply, hashMove) {
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const cap = (m >> 14) & 15;
      let v;
      if (m === hashMove) v = 1000000;
      else if (cap) v = 10000 + VAL[cap & 7] - (board[m & 127] & 7); // most valuable victim, least valuable attacker
      else if ((m >> 18) & 7) v = 9000;
      else if (m === killers[sply * 2]) v = 8000;
      else if (m === killers[sply * 2 + 1]) v = 7900;
      else v = Math.min(7000, historyT[board[m & 127] * 128 + ((m >> 7) & 127)]);
      sc[i] = v;
    }
  }

  // Selection sort step: bring the best remaining move to position i.
  function pick(list, sc, i) {
    let best = i;
    for (let j = i + 1; j < list.length; j++) if (sc[j] > sc[best]) best = j;
    if (best !== i) {
      const m = list[i]; list[i] = list[best]; list[best] = m;
      const s = sc[i]; sc[i] = sc[best]; sc[best] = s;
    }
    return list[i];
  }

  function tick() {
    if ((++nodes & 1023) === 0 && now() > deadline) stop = true;
    return stop;
  }

  function quiesce(alpha, beta, sply) {
    if (tick()) return 0;
    const stand = evaluate();
    if (sply >= MAX_PLY - 1 || stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const list = gen(lists[sply], true), sc = scores[sply];
    scoreMoves(list, sc, sply, 0);
    const us = side;
    for (let i = 0; i < list.length; i++) {
      const m = pick(list, sc, i);
      make(m);
      if (attacked(kingSq[us], side)) { unmake(m); continue; }
      const v = -quiesce(-beta, -alpha, sply + 1);
      unmake(m);
      if (stop) return 0;
      if (v > alpha) { alpha = v; if (v >= beta) break; }
    }
    return alpha;
  }

  function hasPieces(colour) {
    for (let sq = 0; sq < 120; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = board[sq];
      if (p && (p >> 3) === colour && (p & 7) > P && (p & 7) < K) return true;
    }
    return false;
  }

  function search(depth, alpha, beta, sply, canNull) {
    if (tick()) return 0;
    if (half >= 100 || repeats() >= 1) return 0;
    const check = inCheck();
    if (check) depth++; // never stop searching while in check
    if (depth <= 0) return quiesce(alpha, beta, sply);
    if (sply >= MAX_PLY - 1) return evaluate();
    // Null move: if passing still fails high, the position is good enough to cut.
    if (canNull && !check && depth >= 3 && beta < MATE - 200 && hasPieces(side) && evaluate() >= beta) {
      makeNull();
      const v = -search(depth - 3, -beta, -beta + 1, sply + 1, false);
      unmakeNull();
      if (stop) return 0;
      if (v >= beta) return beta;
    }
    const slot = hLo & (TT_SIZE - 1);
    const hashMove = ttKey[slot] === hHi ? ttMove[slot] : 0;
    const list = gen(lists[sply], false), sc = scores[sply];
    scoreMoves(list, sc, sply, hashMove);
    const us = side;
    let legal = 0, best = -INF, bestMove = 0;
    for (let i = 0; i < list.length; i++) {
      const m = pick(list, sc, i);
      const mover = board[m & 127];
      make(m);
      if (attacked(kingSq[us], side)) { unmake(m); continue; }
      legal++;
      const v = -search(depth - 1, -beta, -alpha, sply + 1, true);
      unmake(m);
      if (stop) return 0;
      if (v > best) {
        best = v; bestMove = m;
        if (v > alpha) {
          alpha = v;
          if (v >= beta) {
            if (!((m >> 14) & 15)) {
              if (killers[sply * 2] !== m) { killers[sply * 2 + 1] = killers[sply * 2]; killers[sply * 2] = m; }
              historyT[mover * 128 + ((m >> 7) & 127)] += depth * depth;
            }
            break;
          }
        }
      }
    }
    if (!legal) return check ? -MATE + sply : 0;
    ttKey[slot] = hHi; ttMove[slot] = bestMove;
    return best;
  }

  const LEVELS = {
    easy: { depth: 2, ms: 300, noise: 30 },
    normal: { depth: 64, ms: 600, noise: 0 },
    hard: { depth: 64, ms: 1500, noise: 0 },
  };

  // Best move for the side to move (0 if there is none). cfg: a level name or { depth, ms, noise }.
  function think(cfg) {
    const c = typeof cfg === 'string' ? LEVELS[cfg] || LEVELS.normal : cfg;
    const root = legalMoves();
    if (!root.length) return 0;
    if (root.length === 1) return root[0];
    // Shuffle first so equal moves are not always played in generation order.
    for (let i = root.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const m = root[i]; root[i] = root[j]; root[j] = m;
    }
    const capScore = (m) => ((m >> 14) & 15 ? 100 + VAL[(m >> 14) & 7] - (board[m & 127] & 7) : 0);
    root.sort((a, b) => capScore(b) - capScore(a));
    const start = now();
    nodes = 0; stop = false; deadline = start + c.ms;
    killers.fill(0);
    historyT.fill(0);
    let best = root[0];
    for (let d = 1; d <= c.depth; d++) {
      let alpha = -INF, bestD = 0, bestScore = -INF;
      const got = [];
      for (let i = 0; i < root.length; i++) {
        const m = root[i];
        make(m);
        // With noise we need every move's true score, so no narrowing of the window.
        const v = -search(d - 1, -INF, c.noise ? INF : -alpha, 1, true);
        unmake(m);
        if (stop) break;
        got.push([m, v]);
        if (v > bestScore) { bestScore = v; bestD = m; }
        if (v > alpha) alpha = v;
      }
      // An unfinished pass is still usable: last pass's best move was searched first.
      if (bestD) {
        best = bestD;
        root.splice(root.indexOf(bestD), 1);
        root.unshift(bestD);
      }
      if (stop) break;
      if (c.noise) {
        const near = got.filter((g) => g[1] >= bestScore - c.noise);
        best = near[Math.floor(Math.random() * near.length)][0];
      }
      if (bestScore > MATE - 200 || bestScore < -MATE + 200) break; // forced mate seen; deeper adds nothing
      if (now() - start > c.ms * 0.55) break; // the next pass would not finish in time
    }
    return best;
  }

  const Engine = {
    P, N, B, R, Q, K, START_FEN, load, legalMoves, make, unmake, inCheck, outcome, perft, think, evaluate, computeHash,
    reset: () => load(START_FEN),
    side: () => side,
    at: (sq) => board[sq],
    king: (colour) => kingSq[colour],
    hash: () => [hLo, hHi],
    halfmove: () => half,
  };

  if (typeof Duo === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
    return;
  }

  // =====================================================================
  // Interface
  // =====================================================================
  const el = Duo.el;
  // The solid glyphs are used for both colours and tinted with CSS; U+FE0E keeps the pawn from turning into an emoji.
  const GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'].map((g) => (g ? g + '︎' : g));
  const NAME = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const POINTS = [0, 1, 3, 3, 5, 9, 0];
  const DRAW_TEXT = {
    stalemate: 'Stalemate — it’s a draw.',
    material: 'Draw — not enough material to mate.',
    threefold: 'Draw by threefold repetition.',
    fifty: 'Draw by the fifty-move rule.',
  };

  const pieceEl = (p) => el('span', 'chess-pc ' + (p >> 3 ? 'b' : 'w'), GLYPH[p & 7]);

  Duo.init({
    id: 'chess',
    title: 'Chess',
    accent: '#8a5a2b',
    accentDark: '#dba867',
    players: ['White', 'Black'],
    options: [
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
      { id: 'flip', label: 'Flip board (2 players)', value: 'off', choices: [['off', 'Off'], ['on', 'Each turn']] },
    ],
    firstMove: true,
    help: '<p>Checkmate the enemy king. White moves first; against the computer you play White, or Black when the computer starts.</p>' +
      '<ul><li>Tap a piece to see where it can go, then tap a dot to move it there. Tap elsewhere to cancel.</li>' +
      '<li>All the usual rules apply: castling (move the king two squares), en passant, and promotion — ' +
      'you choose the new piece when a pawn reaches the last rank.</li>' +
      '<li>The game is drawn by stalemate, threefold repetition, fifty moves without a capture or pawn move, ' +
      'or when neither side has enough material to mate.</li>' +
      '<li><b>Undo</b> takes back the last move (against the computer, yours and its reply).</li>' +
      '<li>Keyboard: <kbd>Tab</kbd> to the board, arrow keys to move around, <kbd>Enter</kbd> to pick up and drop, <kbd>Esc</kbd> to cancel.</li></ul>',

    start(ctx) {
      Engine.reset();
      const flipOn = !ctx.cpu && ctx.opt.flip === 'on';
      // White always moves first, so when the computer starts it plays White and you play Black.
      // Seats (0 = you / player one) and colours then differ: seat() turns a colour into its seat.
      const seat = (colour) => colour ^ ctx.first;
      const log = [];       // every move played, for undo, last-move marks and captured pieces
      let moves = Engine.legalMoves();
      let sel = -1;         // selected square, or -1
      let busy = false;     // the computer is thinking
      let promo = null;     // open promotion picker

      const wrap = el('div', 'chess-wrap');
      const trayTop = el('div', 'chess-tray');
      const trayBottom = el('div', 'chess-tray');
      const boardEl = el('div', 'chess-board');
      boardEl.setAttribute('role', 'group');
      boardEl.setAttribute('aria-label', 'Chess board');
      const cells = [];
      const cellSq = new Array(64).fill(0);
      for (let i = 0; i < 64; i++) {
        const b = el('button', 'chess-sq');
        b.type = 'button';
        b.addEventListener('click', () => tap(i));
        cells.push(b);
        boardEl.append(b);
      }
      const bar = el('div', 'chess-bar');
      const undoBtn = el('button', 'ghost', 'Undo');
      undoBtn.type = 'button';
      undoBtn.addEventListener('click', undo);
      bar.append(undoBtn);
      wrap.append(trayTop, boardEl, trayBottom, bar);
      ctx.stage.append(wrap);

      // Arrow keys walk the focus around the board.
      boardEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { if (sel >= 0) { sel = -1; render(); } return; }
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
        const i = cells.indexOf(document.activeElement);
        if (!step || i < 0) return;
        e.preventDefault();
        if ((step === -1 && i % 8 === 0) || (step === 1 && i % 8 === 7)) return;
        const j = i + step;
        if (j >= 0 && j < 64) cells[j].focus();
      });

      function fillTray(tray, colour) {
        // Pieces this colour has captured, biggest first, then the material lead.
        tray.textContent = '';
        const taken = log.filter((m, k) => (k & 1) === colour && ((m >> 14) & 15)).map((m) => (m >> 14) & 15);
        taken.sort((a, b) => POINTS[b & 7] - POINTS[a & 7] || (b & 7) - (a & 7));
        taken.forEach((p) => tray.append(pieceEl(p)));
        return tray;
      }

      function render() {
        const turn = Engine.side();
        // Black at the bottom when flipping for Black's turn, or when you play Black.
        const flipped = flipOn ? turn === BLACK : seat(BLACK) === 0;
        const last = log.length ? log[log.length - 1] : -1;
        const lastFrom = last < 0 ? -1 : last & 127, lastTo = last < 0 ? -1 : (last >> 7) & 127;
        const checkSq = Engine.inCheck() ? Engine.king(turn) : -1;
        const targets = new Map();
        if (sel >= 0) moves.forEach((m) => { if ((m & 127) === sel) targets.set((m >> 7) & 127, m); });
        const material = [0, 0];
        for (let i = 0; i < 64; i++) {
          const row = i >> 3, col = i & 7;
          const rank = flipped ? row : 7 - row, file = flipped ? 7 - col : col;
          const sq = rank * 16 + file;
          cellSq[i] = sq;
          const p = Engine.at(sq);
          const c = cells[i];
          let cls = 'chess-sq' + ((rank + file) % 2 === 0 ? ' dark' : '');
          if (sq === lastFrom || sq === lastTo) cls += ' last';
          if (sq === sel) cls += ' sel';
          if (sq === checkSq) cls += ' check';
          if (targets.has(sq)) cls += ((targets.get(sq) >> 14) & 15) ? ' target cap' : ' target';
          c.className = cls;
          c.textContent = '';
          if (col === 0) c.append(el('span', 'chess-coord rank', String(rank + 1)));
          if (row === 7) c.append(el('span', 'chess-coord file', 'abcdefgh'[file]));
          if (p) { c.append(pieceEl(p)); material[p >> 3] += POINTS[p & 7]; }
          const where = 'abcdefgh'[file] + (rank + 1);
          c.setAttribute('aria-label', where + (p ? ', ' + (p >> 3 ? 'black ' : 'white ') + NAME[p & 7] : '') + (targets.has(sq) ? ', can move here' : ''));
        }
        // Each tray sits beside the player it belongs to.
        fillTray(flipped ? trayTop : trayBottom, WHITE);
        fillTray(flipped ? trayBottom : trayTop, BLACK);
        const lead = material[WHITE] - material[BLACK];
        ctx.setScore(seat(WHITE), lead > 0 ? '+' + lead : lead === 0 ? '=' : '');
        ctx.setScore(seat(BLACK), lead < 0 ? '+' + -lead : lead === 0 ? '=' : '');
        undoBtn.disabled = busy || ctx.over || log.length < (ctx.cpu ? 2 : 1);
      }

      function closePromo() {
        if (promo) { promo.remove(); promo = null; }
      }

      function askPromotion(cands) {
        closePromo();
        promo = el('div', 'chess-promo');
        const box = el('div', 'chess-promo-box');
        box.append(el('span', 'chess-promo-title', 'Promote to'));
        const colour = Engine.side();
        [Q, R, B, N].forEach((t) => {
          const b = el('button', 'chess-promo-btn');
          b.type = 'button';
          b.setAttribute('aria-label', NAME[t]);
          b.append(pieceEl(t | colour << 3));
          b.addEventListener('click', () => {
            const m = cands.find((x) => ((x >> 18) & 7) === t);
            closePromo();
            if (m) play(m);
          });
          box.append(b);
        });
        promo.append(box);
        promo.addEventListener('click', (e) => { if (e.target === promo) { closePromo(); sel = -1; render(); } });
        boardEl.append(promo);
        box.querySelector('button').focus();
      }

      function tap(i) {
        if (ctx.over || busy || promo || ctx.isCpu(seat(Engine.side()))) return;
        const sq = cellSq[i];
        if (sel >= 0) {
          const cands = moves.filter((m) => (m & 127) === sel && ((m >> 7) & 127) === sq);
          if (cands.length > 1) { askPromotion(cands); return; }
          if (cands.length === 1) { play(cands[0]); return; }
        }
        const p = Engine.at(sq);
        sel = p && (p >> 3) === Engine.side() && sq !== sel ? sq : -1;
        render();
      }

      function play(m) {
        Engine.make(m);
        log.push(m);
        sel = -1;
        next();
      }

      function undo() {
        if (busy || ctx.over) return;
        const n = ctx.cpu ? 2 : 1;
        if (log.length < n) return;
        closePromo();
        for (let k = 0; k < n; k++) Engine.unmake(log.pop());
        sel = -1;
        next();
      }

      // Called whenever the position has changed: repaint, then end the game, ask the computer or wait for a tap.
      function next() {
        moves = Engine.legalMoves();
        const turn = seat(Engine.side());
        const result = Engine.outcome(moves);
        render();
        if (result) {
          ctx.setTurn(null);
          const winner = result.winner == null ? null : seat(result.winner);
          let text = DRAW_TEXT[result.type];
          if (result.type === 'checkmate') {
            text = 'Checkmate — ' + (ctx.cpu ? (winner === 0 ? 'you win!' : 'the computer wins.') : ctx.names[winner] + ' wins!');
          }
          ctx.setStatus(result.type === 'checkmate' ? 'Checkmate.' : 'Draw.');
          ctx.end({ winner, text });
          render(); // the Undo button is off once the game is over
          return;
        }
        ctx.setTurn(turn);
        const check = Engine.inCheck() ? ' — check!' : '';
        if (ctx.isCpu(turn)) {
          busy = true;
          undoBtn.disabled = true;
          ctx.setStatus('Computer is thinking…' + check);
          // The search blocks the page while it runs, so let "thinking…" paint first.
          ctx.after(350, () => {
            const m = Engine.think(ctx.opt.level);
            busy = false;
            if (m) play(m);
          });
        } else {
          ctx.setStatus((ctx.cpu ? 'Your move' : ctx.names[turn] + ' to move') + check);
        }
      }

      next();
    },
  });
})();
