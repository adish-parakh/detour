(() => {
  'use strict';

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  const set = (id, text) => { if (text) document.getElementById(id).textContent = text; };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Each game keeps its own progress in this browser; the shelf just reads it back.
  function paint() {
    // Overland and Phrasebook: today's daily puzzle. Day 1 is 30 Nov 2026, matching the games.
    const now = new Date();
    const day = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 10, 30)) / 864e5) + 1;
    const daily = read('overland.v1.daily.' + day);
    const oStats = read('overland.v1.stats');
    if (daily && daily.counted) {
      set('st-overland', "Today's route done" + (oStats && oStats.streak > 1 ? ` · ${oStats.streak}-day streak` : ''));
    } else if (daily && Array.isArray(daily.g) && daily.g.length) {
      set('st-overland', `Today's route: ${plural(daily.g.length, 'guess', 'guesses')} in`);
    } else {
      set('st-overland', "Today's route is waiting");
    }

    const page = read('phrasebook.v1.daily.' + day);
    const pStats = read('phrasebook.v1.stats');
    if (page && page.counted) {
      set('st-phrasebook', "Today's page done" + (pStats && pStats.streak > 1 ? ` · ${pStats.streak}-day streak` : ''));
    } else if (page && Array.isArray(page.g) && page.g.length) {
      set('st-phrasebook', `Today's page: ${plural(page.g.length, 'guess', 'guesses')} in`);
    } else {
      set('st-phrasebook', "Today's page is waiting");
    }

    const bStats = read('byway.v1.stats');
    if (bStats && bStats.trips) set('st-byway', `Best trip ${bStats.best} · ${plural(bStats.trips, 'trip', 'trips')}`);

    const tStats = read('tumbler.stats');
    const tGame = read('tumbler.game');
    const midGame = tGame && Array.isArray(tGame.guesses) && tGame.guesses.length && !tGame.counted;
    if (midGame) set('st-tumbler', `Lock in progress · ${plural(tGame.guesses.length, 'guess', 'guesses')} in`);
    else if (tStats && tStats.played) set('st-tumbler', `${tStats.played} played · ${Math.round(100 * tStats.won / tStats.played)}% unlocked`);

    const kStats = read('topbinz.v1.stats');
    if (kStats && kStats.trips) set('st-topbinz', `Best trip ${kStats.best} · ${plural(kStats.trips, 'trip', 'trips')}`);
    const yStats = read('yawyb.v1.stats');
    if (yStats && yStats.plays) set('st-yawyb', `Best ${yStats.best} · ${plural(yStats.plays, 'game', 'games')}`);

    // Head-to-head games share one stats record, keyed by game id.
    const duo = read('duo.v1.stats') || {};
    Object.keys(duo).forEach((id) => {
      const node = document.getElementById('st-' + id);
      const s = duo[id];
      if (!node || !s || !s.played) return;
      node.textContent = plural(s.played, 'game', 'games') + ' played' + (s.won ? ` · ${plural(s.won, 'win', 'wins')} vs computer` : '');
    });
  }

  paint();
  // Coming back from a game (including via the back button) should show fresh progress.
  window.addEventListener('pageshow', paint);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });

  // ---------- installing ----------

  const installBtn = document.getElementById('installBtn');
  const hint = document.getElementById('installHint');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let deferred = null;

  if (standalone) hint.hidden = true;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    installBtn.hidden = false;
  });
  installBtn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    installBtn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { installBtn.hidden = true; hint.hidden = true; });

  // Offline support needs a real web address; it is skipped when the file is opened directly.
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => { /* the games still work online */ });
  }
})();
