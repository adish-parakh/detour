// Matchday: the clubs, their kits and their squads. Everything here is invented: the places,
// the clubs and the players do not exist. Squads are generated from a fixed seed per club, so
// every device sees the same names and ratings without shipping 400 hand-written players.
(() => {
  'use strict';

  // [name, short name, code, strength, formation, home shirt, home trim, away shirt, away trim, mentality, press]
  // mentality: 0 defensive, 1 balanced, 2 attacking. press: 0 low, 1 medium, 2 high.
  const RAW = [
    // First Division
    ['Calderwyn Rovers', 'Calderwyn', 'CAL', 84, '4-3-3', '#c62f3a', '#ffffff', '#f2f2f2', '#c62f3a', 2, 2],
    ['Thornmere Athletic', 'Thornmere', 'THO', 82, '4-2-3-1', '#1f4fa8', '#f5d13d', '#f5d13d', '#1f4fa8', 1, 2],
    ['Port Avelline', 'Avelline', 'PAV', 81, '4-4-2', '#0f7a6e', '#f4f1e8', '#f4f1e8', '#0f7a6e', 1, 1],
    ['Sablecourt', 'Sablecourt', 'SAB', 80, '3-5-2', '#1c1c22', '#e3c565', '#e3c565', '#1c1c22', 1, 1],
    ['Dunhallow United', 'Dunhallow', 'DUN', 79, '4-3-3', '#6a2c91', '#f0e9f7', '#e8e8ee', '#6a2c91', 2, 1],
    ['Marrowick City', 'Marrowick', 'MAR', 78, '4-2-3-1', '#7fb7e6', '#2b2350', '#2b2350', '#7fb7e6', 1, 2],
    ['Kestrelby Town', 'Kestrelby', 'KES', 77, '4-4-2', '#e58a1f', '#2a2f3a', '#2a2f3a', '#e58a1f', 1, 1],
    ['Vellmoor Albion', 'Vellmoor', 'VEL', 76, '5-3-2', '#f1f1f1', '#1d2f5c', '#d9434f', '#f1f1f1', 0, 1],
    ['Saltreach Mariners', 'Saltreach', 'SAL', 75, '4-4-2', '#1b3a6b', '#ffffff', '#ff8f5a', '#1b3a6b', 1, 0],
    ['Emberfield', 'Emberfield', 'EMB', 74, '3-4-3', '#d9541e', '#2c2c34', '#2c2c34', '#d9541e', 2, 2],
    ['Larkspire', 'Larkspire', 'LAR', 73, '4-5-1', '#e6e04a', '#1d5c3a', '#1d5c3a', '#e6e04a', 0, 1],
    ['Quillhampton', 'Quillhampton', 'QUI', 72, '4-3-3', '#2f8f4e', '#f0f0f0', '#f0f0f0', '#2f8f4e', 1, 1],
    // Second Division
    ['Hexwick Royals', 'Hexwick', 'HEX', 71, '4-4-2', '#2444c9', '#d23a3a', '#d23a3a', '#2444c9', 1, 1],
    ['Halcyon Bay', 'Halcyon Bay', 'HAL', 70, '4-3-3', '#2ab3c4', '#fdf3d0', '#fdf3d0', '#2ab3c4', 2, 1],
    ['Corvale Ravens', 'Corvale', 'COR', 69, '3-5-2', '#2a2a55', '#c9c9d6', '#e6e6e6', '#2a2a55', 1, 2],
    ['Solmere Olympic', 'Solmere', 'SOL', 68, '4-2-3-1', '#f2b632', '#25408f', '#25408f', '#f2b632', 1, 1],
    ['Windlass Quay', 'Windlass', 'WIN', 67, '4-4-2', '#9a1f4f', '#9fd3f0', '#9fd3f0', '#9a1f4f', 1, 0],
    ['Norrimoor Stags', 'Norrimoor', 'NOR', 66, '5-3-2', '#7a4a2a', '#e9dfc8', '#e9dfc8', '#7a4a2a', 0, 0],
    ['Lowmarsh Dynamo', 'Lowmarsh', 'LOW', 65, '4-3-3', '#c9d13b', '#20242b', '#20242b', '#c9d13b', 2, 2],
    ['Zephyrine', 'Zephyrine', 'ZEP', 64, '4-5-1', '#b9a2e8', '#3a2a66', '#3a2a66', '#b9a2e8', 1, 1],
    ['Pellowood Rangers', 'Pellowood', 'PEL', 63, '4-4-2', '#17643a', '#f4f4f4', '#f4f4f4', '#17643a', 1, 1],
    ['Brackenfell Borough', 'Brackenfell', 'BRA', 62, '3-5-2', '#4d6b2f', '#f08a3c', '#f08a3c', '#4d6b2f', 0, 1],
    ['Umberlake Lions', 'Umberlake', 'UMB', 61, '4-2-3-1', '#b5651d', '#1f2f4f', '#1f2f4f', '#b5651d', 1, 1],
    ['Fernhollow Vale', 'Fernhollow', 'FER', 60, '4-4-2', '#58b368', '#ffffff', '#2d2d2d', '#58b368', 1, 0],
  ];

  const FIRST = ('Aaro Abel Adem Alec Amadou Anders Arlo Bashir Benoit Bram Caio Callum Cedric Dario Davor Declan Dmitri Eamon Edu Elias Emre '
    + 'Enzo Etienne Fabio Felix Finn Gael Goran Hamza Henrik Hugo Idris Ilya Isak Ivo Jalen Jonas Jorge Jude Kaito Kofi Lars Leon Lucien '
    + 'Mads Malik Marco Mateo Milan Nico Noel Obi Omar Oskar Pablo Per Quentin Rafa Remy Ruben Sami Sandro Seb Soren Stefan Taro Theo Tobias '
    + 'Tomas Ugo Viktor Wes Xander Yann Yusuf Zane Zoran').split(' ');

  const LAST = ('Brennick Talvane Okorrin Halvessen Durmont Kessaly Avenhart Pellister Voskar Castamir Dellacroy Ibarrow Lindqvar Morrowby '
    + 'Oyelund Pravik Quenby Solberra Tennefoss Wexcombe Yarrowind Zelinko Abernoth Belcaro Cindrell Dovrak Eskelin Farrowmead Gallivar '
    + 'Hestrom Inkaro Jorvald Kallistan Lomvarre Mindaro Nestrup Orlavin Pashkel Quirran Rodalme Sevrick Tobrane Ulvesto Vantrell Wyndresh '
    + 'Yelvane Zamoric Addlestane Brixhall Corvenny Draycliff Elmscar Fennarby Gorsedale Hathervane Islewick Jessamore Kilnworth Lachmere '
    + 'Oakenhall Pendrith Quarrowby Rushcombe Stanmorrow Thistlewane Upcroft Vennable Wetherlow Yoxmere Okwendu Adeyoro Nwakire Mbalenze '
    + 'Dioumasse Senghato Bakoyoro Tamberu Zulaki Montevaro Belarmez Quintaro Castrovel Lizarmendo Ribadelo Zubiarro Bellastri Corvanti '
    + 'Ferrocchi Mantelisi Rossavino Taldini Vescari Eisenkar Falkenroth Kesselbrand Steinvogel Weissdorn Arnesdal Bjorklan Halvorek '
    + 'Kjellstrup Lundevik Sorvang Thorvik Dragovan Kovalenik Milutar Radomil Stoyanek Vukasir Zdravec Beaumarest Charlevon Delacroze '
    + 'Fontavel Garnault Rochambel Valmorin Hoshikura Tanemori Yukishiro Arakabe Mizunoha Zahrami Qadimar Haddari Tarzoun Ostrem Kuypermans '
    + 'Figueral Montelho Sarmendes Tavorim Aldecott Brevane Culmerin Dunsarrow Eldergate Fallowick Grennith Holloran Ivescar Jorrand '
    + 'Keswane Lorrimel Maddenby Norvane Orrisdale Pellam Rennoway Skelvane Trescott Underhay Varnelow Wistram').split(' ');

  function rng(seed) {
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  // Squad shape: 2 keepers, 6 defenders, 6 midfielders, 4 forwards. The first of each group are the regulars.
  const SHAPE = [['GK', 2, 1], ['DF', 6, 5], ['MF', 6, 5], ['FW', 4, 3]];
  const NUMBERS = { GK: [1, 13], DF: [2, 3, 4, 5, 12, 15], MF: [6, 7, 8, 10, 14, 16], FW: [9, 11, 17, 18] };

  function makeSquad(ci, strength) {
    const r = rng(7919 * (ci + 1) + 104729);
    const g = () => (r() + r() + r() - 1.5) / 1.5; // roughly -1..1, bunched in the middle
    const used = new Set();
    const squad = [];
    for (const [pos, count, regulars] of SHAPE) {
      for (let i = 0; i < count; i++) {
        let last;
        do { last = LAST[Math.floor(r() * LAST.length)]; } while (used.has(last));
        used.add(last);
        const first = FIRST[Math.floor(r() * FIRST.length)];
        const base = strength + g() * 4 - (i >= regulars ? 5 : 0) + (i === 0 ? 2 : 0);
        const v = (off, spread) => Math.round(clamp(base + off + g() * (spread || 5), 25, 97));
        let p;
        if (pos === 'GK') p = { pac: v(-24), pas: v(-16), sho: v(-45), def: v(-35), sta: v(-10), gk: v(2, 3) };
        else if (pos === 'DF') p = { pac: v(-4, 7), pas: v(-8), sho: v(-22), def: v(3, 3), sta: v(0), gk: 12 };
        else if (pos === 'MF') p = { pac: v(-3, 6), pas: v(4, 3), sho: v(-6), def: v(-9, 7), sta: v(3), gk: 10 };
        else p = { pac: v(2, 7), pas: v(-6), sho: v(5, 3), def: v(-28), sta: v(-3), gk: 8 };
        p.name = first + ' ' + last;
        p.short = first[0] + '. ' + last;
        p.pos = pos;
        p.num = NUMBERS[pos][i];
        squad.push(p);
      }
    }
    return squad;
  }

  // How good a player is in a given role, 0-100.
  function overall(p, role) {
    role = role || p.pos;
    if (role === 'GK') return p.gk;
    if (role === 'DF') return Math.round(p.def * 0.55 + p.pac * 0.2 + p.pas * 0.15 + p.sta * 0.1);
    if (role === 'MF') return Math.round(p.pas * 0.45 + p.sta * 0.15 + p.def * 0.15 + p.sho * 0.1 + p.pac * 0.15);
    return Math.round(p.sho * 0.5 + p.pac * 0.3 + p.pas * 0.15 + p.sta * 0.05);
  }

  const CLUBS = RAW.map((c, i) => {
    const squad = makeSquad(i, c[3]);
    const avg = (pos, n) => {
      const list = squad.filter((p) => p.pos === pos).map((p) => overall(p)).sort((a, b) => b - a).slice(0, n);
      return Math.round(list.reduce((a, b) => a + b, 0) / list.length);
    };
    return {
      id: i, name: c[0], short: c[1], code: c[2], strength: c[3], formation: c[4],
      home: { shirt: c[5], trim: c[6] }, away: { shirt: c[7], trim: c[8] },
      mentality: c[9], press: c[10], division: i < 12 ? 0 : 1, squad,
      att: avg('FW', 3), mid: avg('MF', 4), def: Math.round((avg('DF', 4) * 4 + avg('GK', 1)) / 5),
    };
  });

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function colourGap(a, b) {
    const x = rgb(a), y = rgb(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  }
  const KEEPER_KITS = ['#f4c531', '#3ddc84', '#ff7bd5', '#9aa3ad', '#ff8a3c'];

  // The home side wears its home kit. The visitors change if theirs is too close to it, and if
  // even the change kit clashes they get a plain third strip. Keepers get whatever stands out.
  function kits(home, away) {
    const h = home.home;
    let a = away.home;
    if (colourGap(h.shirt, a.shirt) < 150) a = away.away;
    if (colourGap(h.shirt, a.shirt) < 150) a = colourGap(h.shirt, '#f4f4f4') > 200 ? { shirt: '#f4f4f4', trim: '#222831' } : { shirt: '#23262d', trim: '#f4f4f4' };
    const pick = (skip) => KEEPER_KITS.find((k) => colourGap(k, h.shirt) > 130 && colourGap(k, a.shirt) > 130 && k !== skip) || KEEPER_KITS[0];
    const g0 = pick(null);
    return [
      { shirt: h.shirt, trim: h.trim, keeper: g0 },
      { shirt: a.shirt, trim: a.trim, keeper: pick(g0) },
    ];
  }

  // A plausible scoreline for a match nobody watches (the rest of a league round, cup ties
  // between two computer sides). rand is a 0..1 generator.
  function simScore(rand, home, away) {
    const poisson = (mean) => {
      const L = Math.exp(-mean);
      let k = 0, p = 1;
      do { k += 1; p *= rand(); } while (p > L);
      return k - 1;
    };
    const diff = (home.strength - away.strength) / 20;
    return [poisson(1.45 * Math.exp(diff * 0.55)), poisson(1.15 * Math.exp(-diff * 0.55))];
  }

  const api = { CLUBS, overall, kits, simScore, rng, colourGap, LEAGUE: 'Crossways League', DIVISIONS: ['First Division', 'Second Division'], CUP: 'Lantern Cup' };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.MatchdayTeams = api;
})();
