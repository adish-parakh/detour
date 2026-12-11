// Super Over: six balls each, two wickets. Same match engine and screen as Cricket.
(() => {
  'use strict';

  Duo.init({
    id: 'superover',
    title: 'Super Over',
    accent: '#c2571a',
    accentDark: '#ff9a52',
    players: ['Kites', 'Lanterns'],
    options: [
      { id: 'level', label: 'Computer', value: 'normal', cpuOnly: true, choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    logic: window.CricketCore,
    help: window.CricketUI.help(true),
    start(ctx) {
      window.CricketUI.start(ctx, { overs: 1, wickets: 2, level: ctx.opt.level, superOver: true });
    },
  });
})();
