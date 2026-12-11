# Detour

Small puzzle games and head-to-head games in one installable web app.

- **Overland** — link two countries by naming the neighbours in between.
- **Byway** — trivia where the less obvious answer scores more.
- **Tumbler** — find the hidden word, or set your own and send a friend the code.
- **Phrasebook** — work out the language from a page of everyday words.
- **Topbinz** — Byway, football only.
- **Yawyb** — Byway backwards: see the answers, work out the question.

Head-to-head games (`duo/`), each for two players on one device, online with a room code (`duo/online.js`),
or against the computer: Poker, Poker Table, Blackjack Table, Bluff Table and Last Card Table (2 to 8 players, each on their own device), Blackjack, Football Tic-Tac-Toe, Pool, Football, Matchday (eleven-a-side football with a cup and a league), Cricket, Super Over, Hand Cricket, Farkle, Grand Prix, Bluff, Last Card, Pinpoint, Chess, Checkers, Four in a Row, Reversi,
Five in a Row, Noughts & Crosses, Dots & Boxes, Mancala, Sea Battle, Pairs, Air Hockey, Rally, Tank Duel,
Light Trails, Sumo Push, Archery Duel, Penalty Shootout, Tug of War, Quick Draw and High Roller (play chips only).
They share one page shell, `duo/shell.js` and `duo/shell.css`.

Plain HTML, CSS and JavaScript; no build step. Open `index.html` through any web server.

## Open Lap

`openlap/` is a built copy of Open Lap, an unofficial, renamed fork of the open-source
[LibreCorsa](https://github.com/librecorsa/librecorsa) racing simulator (AGPL-3.0-or-later), shipping the freely licensed
test circuit and test car plus Open Lap's own content, generated from code: eight cars (three single-seaters, two GTs,
a road grand tourer and two prototypes) and eight circuits, all CC0 and none modelled on a real car or circuit. The changes, licence, credits and rebuild steps are in
[`openlap-source/`](openlap-source/README.md). The Pontiac test car is CC BY-NC-SA 4.0, so this part of the site is
non-commercial only.
