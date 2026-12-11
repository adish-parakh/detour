// Cricket: a full limited-overs match. The rules are in cricket-core.js and the screen in cricket-ui.js.
(() => {
  'use strict';

  Duo.init({
    id: 'cricket',
    title: 'Cricket',
    accent: '#2c8a4a',
    accentDark: '#52c47c',
    players: ['Kites', 'Lanterns'],
    options: [
      { id: 'overs', label: 'Overs', value: '5', choices: [['2', '2'], ['5', '5'], ['10', '10'], ['20', '20']] },
      { id: 'wickets', label: 'Wickets', value: '10', choices: [['3', '3'], ['5', '5'], ['10', '10']] },
      { id: 'level', label: 'Computer', value: 'normal', cpuOnly: true, choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    logic: window.CricketCore,
    help: window.CricketUI.help(false),
    start(ctx) {
      window.CricketUI.start(ctx, { overs: Number(ctx.opt.overs) || 5, wickets: Number(ctx.opt.wickets) || 10, level: ctx.opt.level, superOver: false });
    },
  });
})();
