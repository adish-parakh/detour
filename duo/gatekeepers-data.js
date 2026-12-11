// Gatekeepers: the tables the game is built from. Towers, clockwork bugs, maps, the 40 waves
// and the three difficulties. No DOM in here, so node can load it for the balance runs.
(() => {
  'use strict';

  const W = 480;
  const H = 400;

  // ---------- difficulties ----------
  // hp/speed scale the bugs, cost scales every price, bounty scales money per bug.
  const DIFFS = {
    easy: { name: 'Easy', lives: 150, money: 750, hp: 0.82, speed: 0.95, cost: 0.92, bounty: 1.08, count: 0.9 },
    normal: { name: 'Normal', lives: 100, money: 650, hp: 1, speed: 1, cost: 1, bounty: 1, count: 1 },
    hard: { name: 'Hard', lives: 60, money: 600, hp: 1.12, speed: 1.06, cost: 1.06, bounty: 0.95, count: 1.1 },
  };

  // ---------- bugs ----------
  // resist: damage multipliers by damage type (pierce, blast, frost, burn, zap).
  // leak: lives lost if it reaches the gate. hidden: only towers that can spot will aim at it.
  const BUGS = {
    beetle: { name: 'Wind-up beetle', hp: 9, speed: 40, leak: 1, coin: 5, r: 7, look: 'beetle', col: '#c8553d', note: 'Plain and steady.' },
    ant: { name: 'Tin ant', hp: 3, speed: 58, leak: 1, coin: 2, r: 4.5, look: 'ant', col: '#5b6470', note: 'Weak, but they come in crowds.' },
    roach: { name: 'Spring roach', hp: 7, speed: 92, leak: 1, coin: 5, r: 6, look: 'roach', col: '#b7791f', note: 'Very fast.' },
    stag: { name: 'Brass stag', hp: 46, speed: 31, leak: 3, coin: 15, r: 9, look: 'stag', col: '#c9a227', resist: { pierce: 0.4, zap: 0.75 }, note: 'Armoured: thorns and sparks do little. Nettle juice and blasts work.' },
    pillbug: { name: 'Nesting pillbug', hp: 30, speed: 37, leak: 4, coin: 8, r: 9, look: 'pill', col: '#7b6fb0', split: ['pillet', 3], note: 'Breaks open into three pillets.' },
    pillet: { name: 'Pillet', hp: 8, speed: 62, leak: 1, coin: 3, r: 5, look: 'pill', col: '#a59be0', note: 'Small and quick.' },
    moth: { name: 'Glass moth', hp: 15, speed: 54, leak: 2, coin: 9, r: 7, look: 'moth', col: '#9fd3e6', hidden: true, note: 'Hard to see: only spotters can aim at it. Blasts and frost still reach it.' },
    oiler: { name: 'Oil-can ladybird', hp: 38, speed: 35, leak: 3, coin: 14, r: 8, look: 'oiler', col: '#d64545', heal: true, note: 'Repairs the bugs around it. Bugs covered in nettle juice cannot be repaired.' },
    snail: { name: 'Iron snail', hp: 170, speed: 21, leak: 6, coin: 36, r: 11, look: 'snail', col: '#6f7f8f', resist: { pierce: 0.5, blast: 0.65, frost: 0.5 }, noSlow: true, note: 'Slow, heavily armoured and too heavy to chill.' },
    hornet: { name: 'Copper hornet', hp: 42, speed: 84, leak: 3, coin: 16, r: 7.5, look: 'hornet', col: '#d9822b', hidden: true, resist: { blast: 0.7 }, note: 'Fast and hard to see.' },
    // Bosses: one every ten waves. They shrug off stuns and most of a slow.
    goliath: { name: 'Goliath beetle', hp: 600, speed: 24, leak: 15, coin: 220, r: 17, look: 'boss', col: '#8c3b2a', boss: true, note: 'Boss. A very large beetle.' },
    brood: { name: 'Brood mother', hp: 950, speed: 23, leak: 25, coin: 380, r: 18, look: 'boss', col: '#4b5563', boss: true, spawn: ['ant', 2, 2.4], note: 'Boss. Drops tin ants as she walks.' },
    jugger: { name: 'Juggernaut', hp: 2200, speed: 20, leak: 35, coin: 600, r: 19, look: 'boss', col: '#a8861b', boss: true, resist: { pierce: 0.5, zap: 0.75, blast: 0.8 }, note: 'Boss. Armoured all over.' },
    colossus: { name: 'Colossus', hp: 4200, speed: 18, leak: 50, coin: 1200, r: 22, look: 'boss', col: '#3d2f5b', boss: true, resist: { pierce: 0.6, blast: 0.8 }, spawn: ['pillet', 2, 3], split: ['goliath', 2], note: 'Boss. Breaks into two goliaths.' },
  };

  // ---------- towers ----------
  // kind: shot (thrown), beam (instant), aura (pulses around itself), chain (jumping spark),
  // support (helps nearby towers), income (pays each wave).
  // Each tower has two branches of three tiers. Both branches can take tier 1; only one may go further.
  const up = (name, cost, text, fn) => ({ name, cost, text, fn });
  const TOWERS = {
    thorn: {
      name: 'Thorn flinger', short: 'Thorn', cost: 90, kind: 'shot', col: '#4f9d4a',
      text: 'Cheap and quick. Flings thorns at one bug at a time.',
      base: { range: 92, dmg: 3, rate: 2, type: 'pierce', speed: 430 },
      branches: [
        { name: 'Quick hands', tiers: [
          up('Oiled spring', 70, 'Fires 30% faster.', (s) => { s.rate *= 1.3; }),
          up('Twin flinger', 200, 'Fires 60% faster again.', (s) => { s.rate *= 1.6; }),
          up('Thorn storm', 540, 'Much faster, and each thorn hits harder.', (s) => { s.rate *= 1.7; s.dmg += 2; }),
        ] },
        { name: 'Sharp thorns', tiers: [
          up('Long thorns', 80, 'More range and damage.', (s) => { s.range += 18; s.dmg += 1; }),
          up('Barbed thorns', 220, 'More damage; each thorn also sticks a second bug nearby.', (s) => { s.dmg += 3; s.extra = 1; }),
          up('Ironwood spikes', 580, 'Heavy spikes that ignore armour and stick three bugs.', (s) => { s.dmg += 7; s.ap = true; s.extra = 2; }),
        ] },
      ],
    },
    mortar: {
      name: 'Seed mortar', short: 'Mortar', cost: 250, kind: 'shot', col: '#b5651d',
      text: 'Lobs seed pods that burst and hurt every bug near the landing spot.',
      base: { range: 112, dmg: 9, rate: 0.55, type: 'blast', speed: 230, splash: 34 },
      branches: [
        { name: 'Bigger pods', tiers: [
          up('Fat pods', 140, 'Wider burst, more damage.', (s) => { s.splash += 8; s.dmg += 4; }),
          up('Bursting pods', 380, 'Wider and harder again.', (s) => { s.splash += 8; s.dmg += 9; }),
          up('Pumpkin shells', 980, 'Huge pods that flatten a crowd.', (s) => { s.splash += 12; s.dmg += 26; }),
        ] },
        { name: 'Quick loader', tiers: [
          up('Spring loader', 130, 'Fires 30% faster.', (s) => { s.rate *= 1.3; }),
          up('Rattle shot', 340, 'Bugs caught in the burst are stunned for a moment.', (s) => { s.stun = 0.6; }),
          up('Pod belt', 860, 'Fires almost twice as fast, with more damage.', (s) => { s.rate *= 1.8; s.dmg += 5; }),
        ] },
      ],
    },
    frost: {
      name: 'Frost sprinkler', short: 'Frost', cost: 170, kind: 'aura', col: '#5fb6d9',
      text: 'Chills every bug in reach so it walks slower. Does no damage at first.',
      base: { range: 68, dmg: 0, rate: 1.25, type: 'frost', slow: 0.66, slowDur: 1.1 },
      branches: [
        { name: 'Deep cold', tiers: [
          up('Colder water', 110, 'Slows bugs more.', (s) => { s.slow = 0.56; }),
          up('Ice mist', 270, 'Slows even more, over a wider patch.', (s) => { s.slow = 0.46; s.range += 12; }),
          up('Hard frost', 720, 'Freezes bugs solid for a moment every few seconds.', (s) => { s.slow = 0.4; s.stun = 0.8; }),
        ] },
        { name: 'Hail', tiers: [
          up('Hailstones', 120, 'Each pulse now does a little damage.', (s) => { s.dmg = 2; }),
          up('Brittle shells', 310, 'Chilled bugs take 25% more damage from everything.', (s) => { s.brittle = 1.25; s.dmg = 3; }),
          up('Shatter', 760, 'Harder hail; chilled bugs take 40% more damage.', (s) => { s.brittle = 1.4; s.dmg = 7; }),
        ] },
      ],
    },
    scope: {
      name: 'Heron crossbow', short: 'Crossbow', cost: 320, kind: 'beam', col: '#8b6f47',
      text: 'Very long reach, slow to reload. Spots hidden bugs and ignores armour.',
      base: { range: 225, dmg: 30, rate: 0.42, type: 'pierce', ap: true, detect: true },
      branches: [
        { name: 'Heavy bolts', tiers: [
          up('Heavy bolt', 180, 'More damage.', (s) => { s.dmg += 15; }),
          up('Boss hunter', 480, 'Much more damage, and half as much again to bosses.', (s) => { s.dmg += 32; s.bossMul = 1.5; }),
          up('Harpoon', 1300, 'Enormous damage; double to bosses.', (s) => { s.dmg += 95; s.bossMul = 2; }),
        ] },
        { name: 'Light string', tiers: [
          up('Light string', 170, 'Reloads 35% faster.', (s) => { s.rate *= 1.35; }),
          up('Stagger bolt', 430, 'Faster still, and the bug it hits is stunned.', (s) => { s.rate *= 1.3; s.stun = 0.5; }),
          up('Repeater', 1100, 'Reloads twice as fast.', (s) => { s.rate *= 2; s.dmg += 6; }),
        ] },
      ],
    },
    acid: {
      name: 'Nettle sprayer', short: 'Nettle', cost: 230, kind: 'shot', col: '#8fbf3a',
      text: 'Squirts nettle juice that keeps hurting for a few seconds. Good against armour.',
      base: { range: 84, dmg: 2, rate: 1.1, type: 'burn', speed: 300, dot: 7, dotDur: 3.5 },
      branches: [
        { name: 'Strong brew', tiers: [
          up('Stronger brew', 130, 'The juice hurts more each second.', (s) => { s.dot += 4; }),
          up('Rust juice', 340, 'Soaked bugs lose their armour for a while.', (s) => { s.corrode = 4; s.dot += 3; }),
          up('Meltdown', 900, 'Far stronger juice that lasts longer.', (s) => { s.dot += 18; s.dotDur += 1.5; }),
        ] },
        { name: 'Wide nozzle', tiers: [
          up('Wide nozzle', 150, 'Splashes every bug close to the target.', (s) => { s.splash = 26; }),
          up('Sticky juice', 320, 'Lasts two seconds longer and hurts more.', (s) => { s.dotDur += 2; s.dot += 3; }),
          up('Nettle cloud', 820, 'A big cloud, sprayed faster.', (s) => { s.splash = 44; s.rate *= 1.4; s.dot += 6; }),
        ] },
      ],
    },
    coil: {
      name: 'Spark coil', short: 'Coil', cost: 340, kind: 'chain', col: '#e0b83a',
      text: 'A spark that jumps from bug to bug. Best against crowds.',
      base: { range: 88, dmg: 9, rate: 0.9, type: 'zap', chain: 3, hop: 56 },
      branches: [
        { name: 'Long arcs', tiers: [
          up('Longer arcs', 200, 'The spark jumps to five bugs.', (s) => { s.chain = 5; }),
          up('Forked lightning', 520, 'Eight bugs, and more damage.', (s) => { s.chain = 8; s.dmg += 4; s.hop += 10; }),
          up('Storm coil', 1400, 'Twelve bugs, harder and faster.', (s) => { s.chain = 12; s.dmg += 10; s.rate *= 1.25; }),
        ] },
        { name: 'Hot wire', tiers: [
          up('Hot wire', 190, 'More damage.', (s) => { s.dmg += 5; }),
          up('Jolt', 480, 'More damage; the first bug hit is stunned.', (s) => { s.dmg += 6; s.stun = 0.4; }),
          up('Overload', 1300, 'A far stronger spark, fired faster.', (s) => { s.dmg += 26; s.rate *= 1.3; }),
        ] },
      ],
    },
    lantern: {
      name: 'Firefly lantern', short: 'Lantern', cost: 240, kind: 'support', col: '#f2c14e',
      text: 'Does not attack. Towers in its glow fire faster and can spot hidden bugs.',
      base: { range: 80, buffRate: 1.12, buffDetect: true },
      branches: [
        { name: 'Bright wick', tiers: [
          up('Bright wick', 160, 'Wider glow; towers in it fire faster still.', (s) => { s.range += 14; s.buffRate = 1.18; }),
          up('Spotter', 340, 'Towers in the glow also reach 12% further.', (s) => { s.buffRange = 1.12; }),
          up('Rallying glow', 900, 'Towers in the glow fire 30% faster and hit 20% harder.', (s) => { s.buffRate = 1.3; s.buffDmg = 1.2; }),
        ] },
        { name: 'Dazzle', tiers: [
          up('Wide glow', 140, 'A much wider glow.', (s) => { s.range += 28; }),
          up('Dazzle', 300, 'Bugs in the glow are dazzled and walk a little slower.', (s) => { s.slow = 0.85; s.slowDur = 0.6; s.rate = 2; }),
          up('Night watch', 700, 'Dazzled bugs walk slower still; towers in the glow hit 10% harder.', (s) => { s.slow = 0.75; s.buffDmg = 1.1; }),
        ] },
      ],
    },
    well: {
      name: 'Wishing well', short: 'Well', cost: 350, kind: 'income', col: '#7d8fa3',
      text: 'Does not attack. Pays out coins at the end of every wave.',
      base: { range: 0, income: 45 },
      branches: [
        { name: 'Deep well', tiers: [
          up('Deeper well', 240, 'Pays 70 coins a wave.', (s) => { s.income = 70; }),
          up('Lucky coins', 440, 'Pays 110 coins a wave.', (s) => { s.income = 110; }),
          up('Fountain', 900, 'Pays 180 coins a wave.', (s) => { s.income = 180; }),
        ] },
        { name: 'Gate crew', tiers: [
          up('Tidy gate', 200, 'Mends one life at the end of every wave.', (s) => { s.mend = 1; }),
          up('Gate crew', 400, 'Mends two lives and pays a little more.', (s) => { s.mend = 2; s.income += 15; }),
          up('Bargain shed', 800, 'Everything you buy costs 10% less.', (s) => { s.discount = 0.9; s.mend = 3; }),
        ] },
      ],
    },
  };
  const TOWER_ORDER = ['thorn', 'frost', 'acid', 'mortar', 'lantern', 'scope', 'coil', 'well'];

  // ---------- maps ----------
  // path: corners of the lane, in field units (480 x 400). blocked: things you cannot build on.
  // rich: extra money for the short map, where there is so little lane to work with.
  const MAPS = {
    meadow: {
      name: 'Meadow lane', level: 'Gentle', text: 'A long, winding lane with room to build everywhere.',
      grass: ['#7fb069', '#74a55f'], lane: '#d9c59a',
      path: [[-24, 56], [392, 56], [392, 148], [92, 148], [92, 246], [392, 246], [392, 338], [64, 338], [64, 424]],
      blocked: [
        { x: 240, y: 102, r: 20, kind: 'pond' }, { x: 444, y: 200, r: 22, kind: 'rock' },
        { x: 36, y: 196, r: 20, kind: 'bed' }, { x: 240, y: 292, r: 18, kind: 'rock' }, { x: 440, y: 372, r: 22, kind: 'pond' },
      ],
    },
    knot: {
      name: 'Knot garden', level: 'Tricky', text: 'The lane loops round and crosses itself. The crossing is worth holding.',
      grass: ['#6aa37a', '#5f9870'], lane: '#cfc3a4',
      path: [[-24, 132], [336, 132], [336, 316], [148, 316], [148, 48], [432, 48], [432, 424]],
      blocked: [
        { x: 242, y: 224, r: 34, kind: 'pond' }, { x: 60, y: 60, r: 24, kind: 'bed' }, { x: 62, y: 300, r: 26, kind: 'bed' },
        { x: 384, y: 92, r: 14, kind: 'rock' }, { x: 196, y: 90, r: 13, kind: 'rock' }, { x: 384, y: 370, r: 18, kind: 'rock' },
      ],
    },
    shortcut: {
      name: 'Short cut', level: 'Hard', text: 'A short lane between the ponds. Little room and little time, but the bugs pay better.', rich: 1.2,
      grass: ['#8aa85c', '#7f9d52'], lane: '#d6bd8e',
      path: [[-24, 348], [118, 348], [118, 92], [258, 92], [258, 252], [398, 252], [398, 128], [504, 128]],
      blocked: [
        { x: 188, y: 208, r: 30, kind: 'pond' }, { x: 328, y: 150, r: 28, kind: 'pond' }, { x: 44, y: 150, r: 30, kind: 'pond' },
        { x: 330, y: 340, r: 34, kind: 'pond' }, { x: 190, y: 30, r: 16, kind: 'rock' }, { x: 446, y: 56, r: 20, kind: 'bed' },
        { x: 190, y: 330, r: 16, kind: 'rock' }, { x: 452, y: 230, r: 18, kind: 'rock' },
      ],
    },
  };
  const MAP_ORDER = ['meadow', 'knot', 'shortcut'];

  // ---------- waves ----------
  // Each wave is a list of groups: [bug, how many, seconds between them, seconds before the group starts].
  // A fifth entry limits a group to one difficulty ('hard') or keeps it off one ('!easy').
  const WAVES = [
    /* 1 */ [['beetle', 8, 1.1, 0]],
    /* 2 */ [['beetle', 13, 0.8, 0]],
    /* 3 */ [['beetle', 9, 0.9, 0], ['ant', 10, 0.35, 5]],
    /* 4 */ [['roach', 8, 0.9, 0], ['beetle', 9, 0.8, 4]],
    /* 5 */ [['ant', 24, 0.3, 0], ['beetle', 10, 0.7, 3], ['roach', 4, 0.6, 10, 'hard']],
    /* 6 */ [['stag', 3, 2.6, 0], ['beetle', 12, 0.7, 2]],
    /* 7 */ [['roach', 14, 0.6, 0], ['ant', 18, 0.3, 4]],
    /* 8 */ [['pillbug', 4, 2.2, 0], ['beetle', 12, 0.7, 2], ['moth', 2, 2, 8, 'hard']],
    /* 9 */ [['stag', 6, 1.8, 0], ['roach', 10, 0.6, 5]],
    /* 10 */ [['goliath', 1, 1, 3], ['beetle', 16, 0.6, 0]],
    /* 11 */ [['moth', 5, 1.6, 2], ['beetle', 16, 0.55, 0]],
    /* 12 */ [['ant', 40, 0.22, 0], ['stag', 4, 2, 3]],
    /* 13 */ [['pillbug', 8, 1.5, 0], ['roach', 12, 0.5, 6]],
    /* 14 */ [['stag', 8, 1.4, 0], ['oiler', 2, 4, 3], ['beetle', 14, 0.5, 8]],
    /* 15 */ [['moth', 10, 1.1, 0], ['roach', 16, 0.45, 4]],
    /* 16 */ [['snail', 2, 5, 0], ['pillbug', 8, 1.3, 2]],
    /* 17 */ [['ant', 60, 0.17, 0], ['oiler', 3, 3, 2], ['stag', 4, 1.5, 6, '!easy']],
    /* 18 */ [['stag', 14, 1.1, 0], ['moth', 10, 1, 4]],
    /* 19 */ [['roach', 30, 0.33, 0], ['pillbug', 10, 1.1, 3]],
    /* 20 */ [['brood', 1, 1, 4], ['stag', 8, 1.3, 0], ['oiler', 2, 3, 6]],
    /* 21 */ [['hornet', 8, 1.2, 3], ['beetle', 30, 0.3, 0]],
    /* 22 */ [['snail', 5, 3.2, 0], ['oiler', 4, 3, 2]],
    /* 23 */ [['pillbug', 18, 0.8, 0], ['moth', 14, 0.8, 4]],
    /* 24 */ [['stag', 24, 0.7, 0], ['roach', 24, 0.35, 5]],
    /* 25 */ [['hornet', 14, 0.9, 0], ['snail', 4, 3, 3]],
    /* 26 */ [['ant', 90, 0.12, 0], ['oiler', 6, 2, 2], ['stag', 10, 1, 5]],
    /* 27 */ [['snail', 9, 2.2, 0], ['moth', 20, 0.6, 5]],
    /* 28 */ [['pillbug', 28, 0.5, 0], ['hornet', 12, 0.8, 5]],
    /* 29 */ [['stag', 30, 0.5, 0], ['oiler', 8, 1.6, 3], ['roach', 40, 0.25, 8]],
    /* 30 */ [['jugger', 1, 1, 5], ['snail', 6, 2.5, 0], ['hornet', 10, 0.9, 10]],
    /* 31 */ [['snail', 12, 1.6, 0], ['oiler', 6, 2.4, 2]],
    /* 32 */ [['hornet', 26, 0.5, 0], ['pillbug', 24, 0.6, 4]],
    /* 33 */ [['ant', 140, 0.08, 0], ['stag', 30, 0.5, 3]],
    /* 34 */ [['snail', 16, 1.3, 0], ['moth', 30, 0.45, 4], ['oiler', 8, 2, 6]],
    /* 35 */ [['roach', 70, 0.18, 0], ['hornet', 24, 0.5, 5]],
    /* 36 */ [['goliath', 2, 6, 2], ['snail', 14, 1.4, 0], ['hornet', 12, 0.7, 12, 'hard']],
    /* 37 */ [['pillbug', 44, 0.35, 0], ['oiler', 10, 1.5, 3], ['stag', 36, 0.45, 6]],
    /* 38 */ [['hornet', 40, 0.35, 0], ['snail', 18, 1.2, 3]],
    /* 39 */ [['brood', 2, 8, 3], ['snail', 20, 1.1, 0], ['oiler', 10, 1.6, 5]],
    /* 40 */ [['colossus', 1, 1, 8], ['jugger', 1, 1, 22, '!easy'], ['hornet', 20, 0.6, 0], ['snail', 12, 1.6, 4]],
  ];

  const api = { W, H, DIFFS, BUGS, TOWERS, TOWER_ORDER, MAPS, MAP_ORDER, WAVES, LAST_WAVE: WAVES.length };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else window.GatekeepersData = api;
})();
