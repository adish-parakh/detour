(() => {
  'use strict';

  if (typeof d3 === 'undefined' || typeof topojson === 'undefined') {
    document.querySelector('#loadingText').textContent = "Couldn't load the map libraries. Check your connection and reload.";
    return;
  }

  // Map data: Natural Earth via the world-atlas package (public domain), loaded at runtime.
  const ATLAS_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json';
  const EPOCH = Date.UTC(2026, 10, 30); // Daily route No. 1
  const STORE = 'overland.v1.';
  const WORLD_W = 1000;

  // ---------- country naming ----------

  const NAME_FIX = {
    'Dem. Rep. Congo': 'DR Congo',
    'Congo': 'Republic of the Congo',
    'Central African Rep.': 'Central African Republic',
    'Bosnia and Herz.': 'Bosnia and Herzegovina',
    'Dominican Rep.': 'Dominican Republic',
    'Eq. Guinea': 'Equatorial Guinea',
    'eSwatini': 'Eswatini',
    'S. Sudan': 'South Sudan',
    'W. Sahara': 'Western Sahara',
    'Macedonia': 'North Macedonia',
    'United States of America': 'United States',
    'Antigua and Barb.': 'Antigua and Barbuda',
    'St. Vin. and Gren.': 'Saint Vincent and the Grenadines',
    'St-Martin': 'Saint-Martin',
    'St-Barthélemy': 'Saint-Barthélemy',
    'S. Geo. and the Is.': 'South Georgia',
    'Fr. S. Antarctic Lands': 'French Southern Lands',
    'Fr. Polynesia': 'French Polynesia',
    'Br. Indian Ocean Ter.': 'British Indian Ocean Territory',
    'Indian Ocean Ter.': 'Australian Indian Ocean Territories',
    'Heard I. and McDonald Is.': 'Heard and McDonald Islands',
    'N. Mariana Is.': 'Northern Mariana Islands',
    'U.S. Virgin Is.': 'US Virgin Islands',
    'Faeroe Is.': 'Faroe Islands',
    'Wallis and Futuna Is.': 'Wallis and Futuna',
    'São Tomé and Principe': 'São Tomé and Príncipe',
    'Micronesia': 'Micronesia',
  };

  const ALIASES = {
    'United States': ['USA', 'US', 'America', 'United States of America'],
    'United Kingdom': ['UK', 'Great Britain', 'Britain', 'England', 'Scotland', 'Wales'],
    'DR Congo': ['Democratic Republic of the Congo', 'DRC', 'Congo Kinshasa', 'Zaire'],
    'Republic of the Congo': ['Congo', 'Congo Brazzaville'],
    'Czechia': ['Czech Republic'],
    "Côte d'Ivoire": ['Ivory Coast'],
    'Eswatini': ['Swaziland'],
    'Myanmar': ['Burma'],
    'Timor-Leste': ['East Timor'],
    'North Macedonia': ['Macedonia'],
    'United Arab Emirates': ['UAE', 'Emirates'],
    'Turkey': ['Türkiye', 'Turkiye'],
    'Netherlands': ['Holland'],
    'Vatican': ['Vatican City', 'Holy See'],
    'Cabo Verde': ['Cape Verde'],
    'South Korea': ['Republic of Korea', 'Korea South'],
    'North Korea': ['DPRK', 'Korea North'],
    'Bosnia and Herzegovina': ['Bosnia'],
    'Central African Republic': ['CAR'],
    'Palestine': ['West Bank', 'Gaza'],
    'Russia': ['Russian Federation'],
    'China': ['PRC'],
    'Saudi Arabia': ['KSA'],
    'Papua New Guinea': ['PNG'],
    'Somalia': ['Somaliland'],
    'Cyprus': ['Northern Cyprus'],
    'Brunei': ['Brunei Darussalam'],
    'Gambia': ['The Gambia'],
    'Bahamas': ['The Bahamas'],
  };

  // Disputed pieces drawn separately in the source data, folded into one playable country.
  const MERGE_INTO = { 'Somaliland': 'Somalia', 'N. Cyprus': 'Cyprus' };
  // Not playable at all.
  const DROP = new Set(['Antarctica', 'Siachen Glacier']);
  // Borders that exist only through far-off overseas territory (French Guiana).
  const CUT_EDGES = [['France', 'Brazil'], ['France', 'Suriname']];
  // Real borders too short to appear in the map data (the Kazungula crossing).
  const ADD_EDGES = [['Zambia', 'Botswana']];
  // Valid guesses, but never chosen as the start or destination of a route.
  const NO_ENDPOINT = new Set(['Hong Kong', 'Macao', 'Sint Maarten', 'Saint-Martin', 'Western Sahara', 'Vatican']);

  function displayName(raw) {
    if (NAME_FIX[raw]) return NAME_FIX[raw];
    return raw
      .replace(/\bIs\.$/, 'Islands')
      .replace(/\bI\.$/, 'Island')
      .replace(/^St\. /, 'Saint ')
      .replace(/\bRep\./, 'Republic')
      .replace(/^N\. /, 'North ')
      .replace(/^S\. /, 'South ')
      .replace(/^W\. /, 'Western ')
      .replace(/^Fr\. /, 'French ')
      .replace(/^Br\. /, 'British ');
  }

  function norm(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  // ---------- small helpers ----------

  const $ = (s) => document.querySelector(s);

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids) if (kid != null) node.append(kid);
    return node;
  }

  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(STORE + key);
        return v == null ? fallback : JSON.parse(v);
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(STORE + key, JSON.stringify(value)); } catch { /* storage unavailable */ }
    },
  };

  function mulberry32(a) {
    return () => {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------- world graph ----------

  let topo = null;
  let nodes = [];          // { id, raw, name, geoms, adj:Set<id> }
  let byRaw = new Map();
  let searchIndex = [];

  function buildWorld(data) {
    topo = data;
    const geoms = topo.objects.countries.geometries;
    const rawName = (g) => (g.properties && g.properties.name) || '';
    const neighbors = topojson.neighbors(geoms);
    const owner = new Array(geoms.length).fill(-1);

    nodes = [];
    byRaw = new Map();
    geoms.forEach((g, i) => {
      const raw = rawName(g);
      if (!raw || DROP.has(raw) || MERGE_INTO[raw]) return;
      let node = byRaw.get(raw);
      if (!node) {
        node = { id: nodes.length, raw, name: displayName(raw), geoms: [], adj: new Set() };
        nodes.push(node);
        byRaw.set(raw, node);
      }
      node.geoms.push(g);
      owner[i] = node.id;
    });
    geoms.forEach((g, i) => {
      const target = byRaw.get(MERGE_INTO[rawName(g)]);
      if (target) { target.geoms.push(g); owner[i] = target.id; }
    });
    neighbors.forEach((list, i) => {
      const a = owner[i];
      if (a < 0) return;
      for (const j of list) {
        const b = owner[j];
        if (b >= 0 && b !== a) { nodes[a].adj.add(b); nodes[b].adj.add(a); }
      }
    });
    const byName = new Map(nodes.map((n) => [n.name, n]));
    for (const [a, b] of CUT_EDGES) {
      const na = byName.get(a), nb = byName.get(b);
      if (na && nb) { na.adj.delete(nb.id); nb.adj.delete(na.id); }
    }
    for (const [a, b] of ADD_EDGES) {
      const na = byName.get(a), nb = byName.get(b);
      if (na && nb) { na.adj.add(nb.id); nb.adj.add(na.id); }
    }

    searchIndex = nodes.map((n) => ({
      id: n.id,
      name: n.name,
      keys: [n.name, ...(ALIASES[n.name] || [])].map(norm),
      words: n.name.split(/[\s-]+/).map(norm),
    }));
  }

  function hops(src) {
    const dist = new Array(nodes.length).fill(Infinity);
    dist[src] = 0;
    const queue = [src];
    for (let i = 0; i < queue.length; i++) {
      const u = queue[i];
      for (const v of nodes[u].adj) if (dist[v] === Infinity) { dist[v] = dist[u] + 1; queue.push(v); }
    }
    return dist;
  }

  // Fewest-borders path from a to b, optionally limited to an allowed set of countries.
  function shortestPath(a, b, allowed) {
    const prev = new Array(nodes.length).fill(-2);
    prev[a] = -1;
    const queue = [a];
    for (let i = 0; i < queue.length; i++) {
      const u = queue[i];
      if (u === b) break;
      for (const v of nodes[u].adj) {
        if (prev[v] !== -2 || (allowed && !allowed.has(v))) continue;
        prev[v] = u;
        queue.push(v);
      }
    }
    if (prev[b] === -2) return null;
    const out = [];
    for (let v = b; v !== -1; v = prev[v]) out.push(v);
    return out.reverse();
  }

  // ---------- game rules ----------

  function placed(g) {
    const s = new Set(g.guesses.map((x) => x.id));
    s.add(g.start); s.add(g.end);
    return s;
  }

  // Cheapest way to reach every country from src, where a country already on the map
  // costs nothing to pass through and any other country costs one guess.
  function sweep(g, src) {
    const free = placed(g);
    const dist = new Array(nodes.length).fill(Infinity);
    dist[src] = 0;
    const deque = [src];
    while (deque.length) {
      const u = deque.shift();
      for (const v of nodes[u].adj) {
        const w = free.has(v) ? 0 : 1;
        if (dist[u] + w < dist[v]) {
          dist[v] = dist[u] + w;
          if (w) deque.push(v); else deque.unshift(v);
        }
      }
    }
    return dist;
  }

  // How many more countries are needed, at minimum, to finish the route.
  const remaining = (g) => sweep(g, g.start)[g.end];

  // Rate a candidate before it is placed: how many extra stops does routing through it cost?
  function evaluate(g, id) {
    const fromStart = sweep(g, g.start);
    const fromEnd = sweep(g, g.end);
    const extra = fromStart[id] + fromEnd[id] - 1 - fromStart[g.end];
    const status = extra <= 0 ? 'advance' : extra <= 2 ? 'detour' : 'off';
    return { status, extra };
  }

  function applyGuess(g, id) {
    const { status, extra } = evaluate(g, id);
    const entry = { id, status, extra, left: 0 };
    g.guesses.push(entry);
    if (g.hint === id) g.hint = null;
    entry.left = remaining(g);
    if (entry.left === 0) { g.over = true; g.won = true; }
    else if (g.guesses.length >= g.limit) g.over = true;
    if (g.over) {
      g.hint = null;
      g.path = g.won ? shortestPath(g.start, g.end, placed(g)) : shortestPath(g.start, g.end);
    }
    return entry;
  }

  function pickHint(g) {
    const fromStart = sweep(g, g.start);
    const fromEnd = sweep(g, g.end);
    const target = fromStart[g.end];
    const taken = placed(g);
    let best = null;
    for (const n of nodes) {
      if (taken.has(n.id)) continue;
      if (fromStart[n.id] + fromEnd[n.id] - 1 !== target) continue;
      if (best == null || fromStart[n.id] < fromStart[best]) best = n.id;
    }
    return best;
  }

  const LENGTHS = {
    daily: [2, 6],
    short: [2, 3],
    medium: [4, 5],
    long: [6, 12],
  };
  const LENGTH_LABEL = { short: 'Short hop', medium: 'Journey', long: 'Expedition' };

  function makePuzzle(seed, [lo, hi]) {
    const rnd = mulberry32(seed);
    const pool = nodes.filter((n) => n.adj.size && !NO_ENDPOINT.has(n.name)).map((n) => n.id);
    for (let tries = 0; tries < 400; tries++) {
      const start = pool[Math.floor(rnd() * pool.length)];
      const dist = hops(start);
      const ends = pool.filter((id) => dist[id] - 1 >= lo && dist[id] - 1 <= hi);
      if (ends.length) return { start, end: ends[Math.floor(rnd() * ends.length)] };
    }
    throw new Error('Could not build a route');
  }

  function newGame(mode, seed, length) {
    const { start, end } = makePuzzle(seed, LENGTHS[length]);
    const g = { mode, length, seed, start, end, guesses: [], hint: null, hints: 0, over: false, won: false, path: null, day: 0 };
    g.par = remaining(g);
    g.limit = g.par + (g.par <= 3 ? 3 : g.par <= 6 ? 4 : 5);
    return g;
  }

  // ---------- daily + stats ----------

  function today() {
    const now = new Date();
    return Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH) / 864e5) + 1;
  }

  function loadDaily() {
    const day = today();
    const g = newGame('daily', Math.imul(day + 7919, 0x9E3779B1) >>> 0, 'daily');
    g.day = day;
    const saved = store.get('daily.' + day, null);
    if (saved && Array.isArray(saved.g)) {
      g.hints = saved.h || 0;
      for (const raw of saved.g) {
        const node = byRaw.get(raw);
        if (node && !g.over && !placed(g).has(node.id)) applyGuess(g, node.id);
      }
    }
    return g;
  }

  function saveDaily(g) {
    if (g.mode !== 'daily') return;
    const prev = store.get('daily.' + g.day, {});
    store.set('daily.' + g.day, { g: g.guesses.map((x) => nodes[x.id].raw), h: g.hints, counted: !!prev.counted });
  }

  const blankStats = () => ({ played: 0, won: 0, streak: 0, best: 0, lastWin: 0, dist: {} });

  function recordDaily(g) {
    const rec = store.get('daily.' + g.day, {});
    if (rec.counted) return;
    rec.counted = true;
    store.set('daily.' + g.day, rec);
    const s = { ...blankStats(), ...store.get('stats', {}) };
    s.played++;
    if (g.won) {
      s.won++;
      s.streak = s.lastWin === g.day - 1 ? s.streak + 1 : 1;
      s.best = Math.max(s.best, s.streak);
      s.lastWin = g.day;
      const over = Math.min(g.guesses.length - g.par, 4);
      s.dist[over] = (s.dist[over] || 0) + 1;
    } else {
      s.streak = 0;
      s.dist.x = (s.dist.x || 0) + 1;
    }
    store.set('stats', s);
  }

  function showStats() {
    const s = { ...blankStats(), ...store.get('stats', {}) };
    const grid = $('#statGrid');
    grid.replaceChildren(
      ...[[s.played, 'Played'], [s.played ? Math.round(100 * s.won / s.played) + '%' : '—', 'Arrived'], [s.streak, 'Streak'], [s.best, 'Best streak']]
        .map(([v, k]) => el('div', null, el('b', { text: String(v) }), el('span', { text: k })))
    );
    const rows = [['0', 'Par'], ['1', '+1'], ['2', '+2'], ['3', '+3'], ['4', '+4…'], ['x', 'Lost']];
    const max = Math.max(1, ...rows.map(([k]) => s.dist[k] || 0));
    $('#statDist').replaceChildren(...rows.map(([k, label]) => {
      const n = s.dist[k] || 0;
      const bar = el('i', { text: String(n) });
      bar.style.width = Math.max(8, 100 * n / max) + '%';
      return el('div', { class: 'bar' + (k === 'x' ? ' lost' : '') }, el('span', { text: label }), el('div', null, bar));
    }));
    $('#statsDlg').showModal();
  }

  // ---------- map ----------

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const projection = d3.geoMercator().scale(WORLD_W / (2 * Math.PI)).translate([WORLD_W / 2, 500]);
  const geoPath = d3.geoPath(projection);
  const svg = d3.select('#map');
  const zoomLayer = d3.select('#zoomLayer');
  const size = { w: 800, h: 600 };
  let labelSel = d3.select('#labels').selectAll('g');

  const zoom = d3.zoom()
    .translateExtent([[-40, 0], [WORLD_W + 40, 730]])
    .on('zoom', (e) => {
      zoomLayer.attr('transform', e.transform);
      placeLabels(e.transform);
    });
  svg.call(zoom).on('dblclick.zoom', null);

  function shape(node) {
    if (node.shape) return node.shape;
    const geom = topojson.merge(topo, node.geoms);
    let main = null, mainArea = -1;
    for (const coordinates of geom.coordinates) {
      const poly = { type: 'Polygon', coordinates };
      const area = geoPath.area(poly);
      if (area > mainArea) { mainArea = area; main = poly; }
    }
    const bounds = geoPath.bounds(main);
    node.shape = {
      d: geoPath(geom),
      bounds,
      centroid: geoPath.centroid(main),
      span: Math.max(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]),
    };
    return node.shape;
  }

  function drawBase() {
    const land = topojson.merge(topo, topo.objects.countries.geometries.filter((g) => g.properties.name !== 'Antarctica'));
    $('#land').setAttribute('d', geoPath(land));
    const grat = d3.geoGraticule().step([20, 20]).extent([[-180, -60], [180, 84.01]])();
    $('#grat').setAttribute('d', geoPath(grat));
  }

  function measure() {
    const box = $('.mapwrap').getBoundingClientRect();
    size.w = Math.max(200, box.width);
    size.h = Math.max(200, box.height);
    svg.attr('viewBox', `0 0 ${size.w} ${size.h}`);
    zoom.extent([[0, 0], [size.w, size.h]]).scaleExtent([Math.min(size.w / WORLD_W, size.h / 690), 60]);
  }

  function placeLabels(t = d3.zoomTransform(svg.node())) {
    // Countries too small to see at this zoom get a ring marker, with the name moved above it.
    // Names near the edge of the map are nudged sideways so they stay readable.
    labelSel.each(function (d) {
      const sh = shape(nodes[d.id]);
      const x = t.applyX(sh.centroid[0]), y = t.applyY(sh.centroid[1]);
      const text = this.lastChild;
      if (d.len == null) d.len = text.getComputedTextLength();
      const half = d.len / 2 + 6;
      const inView = x >= 0 && x <= size.w;
      const nudge = inView ? Math.max(half, Math.min(size.w - half, x)) - x : 0;
      this.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
      text.setAttribute('x', nudge.toFixed(1));
      this.classList.toggle('tiny', sh.span * t.k < 26);
    });
  }

  function fit(ids, animate = true) {
    if (!ids.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of ids) {
      const [[a, b], [c, d]] = shape(nodes[id]).bounds;
      x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d);
    }
    const padX = Math.min(90, size.w * 0.16), padY = Math.min(70, size.h * 0.16);
    let k = Math.min((size.w - 2 * padX) / Math.max(x1 - x0, 1e-3), (size.h - 2 * padY) / Math.max(y1 - y0, 1e-3));
    k = Math.max(zoom.scaleExtent()[0], Math.min(k, 26));
    const t = d3.zoomIdentity.translate(size.w / 2, size.h / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svg.interrupt();
    (animate && !reducedMotion ? svg.transition().duration(900).ease(d3.easeCubicInOut) : svg).call(zoom.transform, t);
  }

  function viewIds(g, latest) {
    if (g.over && g.path) return [...new Set([...g.path, ...g.guesses.filter((x) => x.status !== 'off').map((x) => x.id)])];
    const ids = new Set([g.start, g.end]);
    for (const x of g.guesses) if (x.status !== 'off') ids.add(x.id);
    if (latest != null) ids.add(latest);
    if (g.hint != null) ids.add(g.hint);
    return [...ids];
  }

  const DRAW_ORDER = { off: 0, detour: 1, advance: 2, solution: 3, hint: 4, start: 5, end: 6 };

  function renderMap(g) {
    const items = [];
    const seen = new Set();
    const add = (id, cls) => { if (!seen.has(id)) { seen.add(id); items.push({ id, cls }); } };
    add(g.start, 'start');
    add(g.end, 'end');
    for (const x of g.guesses) add(x.id, x.status);
    if (g.path) for (const id of g.path) add(id, 'solution');
    if (g.hint != null) add(g.hint, 'hint');
    items.sort((a, b) => DRAW_ORDER[a.cls] - DRAW_ORDER[b.cls]);

    d3.select('#countries').selectAll('path')
      .data(items, (d) => d.id)
      .join((enter) => enter.append('path').attr('d', (d) => shape(nodes[d.id]).d))
      .attr('class', (d) => 'country c-' + d.cls)
      .order();

    labelSel = d3.select('#labels').selectAll('g')
      .data(items.filter((d) => d.cls !== 'hint'), (d) => d.id)
      .join((enter) => {
        const g = enter.append('g');
        g.append('circle').attr('r', 9);
        g.append('text').text((d) => nodes[d.id].name);
        return g;
      })
      .attr('class', (d) => 'l-' + d.cls)
      .order();
    placeLabels();

    const line = g.path ? 'M' + g.path.map((id) => shape(nodes[id]).centroid.map((v) => v.toFixed(2)).join(',')).join('L') : '';
    $('#routeLine').setAttribute('d', line);
  }

  // ---------- panel ----------

  function feedback(x) {
    if (x.status === 'advance') return x.left === 0 ? 'Completes the route' : `Closer · at least ${x.left} more to find`;
    if (!isFinite(x.extra)) return 'Off course · no land route through here';
    if (x.status === 'detour') return `Detour · adds ${plural(x.extra, 'extra stop', 'extra stops')}`;
    return `Off course · ${x.extra} stops out of the way`;
  }

  function renderPanel(g) {
    document.body.dataset.mode = g.mode;
    document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === g.mode)));

    const dateLabel = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    $('#ticketHead').textContent = g.mode === 'daily' ? `Daily route · No. ${g.day} · ${dateLabel}` : `Free play · ${LENGTH_LABEL[g.length]}`;
    $('#fromName').textContent = nodes[g.start].name;
    $('#toName').textContent = nodes[g.end].name;
    $('#brief').textContent = `The shortest way passes through ${plural(g.par, 'country', 'countries')}. You have ${g.limit} guesses.`;

    $('#pips').replaceChildren(...Array.from({ length: g.limit }, (_, i) =>
      el('span', { class: 'pip' + (g.guesses[i] ? ' ' + g.guesses[i].status : '') })));
    $('#count').textContent = `${g.guesses.length} / ${g.limit}`;

    const list = $('#guessList');
    if (!g.guesses.length) {
      list.replaceChildren(el('li', { class: 'empty', text: `Which countries lie between ${nodes[g.start].name} and ${nodes[g.end].name}?` }));
    } else {
      list.replaceChildren(...g.guesses.map((x, i) => el('li', { class: x.status },
        el('span', { class: 'n', text: String(i + 1) }),
        el('span', { class: 'name', text: nodes[x.id].name }),
        el('span', { class: 'fb', text: feedback(x) }))).reverse());
    }

    $('#guess').disabled = g.over;
    $('#goBtn').disabled = g.over;
    $('#hintBtn').disabled = g.over;
    $('#hintBtn').textContent = g.hints ? `Hint (${g.hints} used)` : 'Hint';
    renderResult(g);
  }

  function renderResult(g) {
    const box = $('#result');
    if (!g.over) { box.hidden = true; box.replaceChildren(); return; }
    const used = g.guesses.length;
    const a = nodes[g.start].name, b = nodes[g.end].name;
    const chain = g.path.map((id) => nodes[id].name).join(' → ');
    box.hidden = false;
    box.className = 'result' + (g.won ? '' : ' lost');
    const next = g.mode === 'daily'
      ? el('button', { type: 'button', class: 'ghost', text: 'Play a free route', onclick: () => setMode('free') })
      : el('button', { type: 'button', class: 'ghost', text: 'New route', onclick: newFree });
    box.replaceChildren(...[
      el('h3', { text: g.won ? (used === g.par ? 'Perfect crossing' : 'You made it') : 'Stranded' }),
      el('p', {
        text: g.won
          ? `${a} to ${b} in ${plural(used, 'guess', 'guesses')}. The shortest route needs ${g.par}.`
          : `Out of guesses between ${a} and ${b}. One shortest route:`,
      }),
      el('p', { class: 'chain', text: chain }),
      g.mode === 'daily' ? el('p', { text: 'A new daily route appears at midnight.' }) : null,
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'primary', text: 'Copy result', onclick: () => share(g) }),
        next),
    ].filter(Boolean));
  }

  function share(g) {
    const marks = { advance: '▲', detour: '◆', off: '✕' };
    const lines = [
      g.mode === 'daily' ? `Overland · Daily No. ${g.day}` : `Overland · ${LENGTH_LABEL[g.length]}`,
      `${nodes[g.start].name} → ${nodes[g.end].name}`,
      `${g.guesses.map((x) => marks[x.status]).join('')} ${g.won ? g.guesses.length : 'X'}/${g.limit} · shortest ${g.par}` + (g.hints ? ` · ${plural(g.hints, 'hint', 'hints')}` : ''),
    ];
    const text = lines.join('\n');
    const done = () => toast('Result copied');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => toast(text));
    } else {
      toast(text);
    }
  }

  // ---------- guess input ----------

  const input = $('#guess');
  const suggest = $('#suggest');
  let options = [];
  let active = -1;

  function search(q) {
    const nq = norm(q);
    if (!nq) return [];
    const out = [];
    for (const e of searchIndex) {
      let score = 9;
      for (const k of e.keys) {
        if (k === nq) score = 0;
        else if (k.startsWith(nq)) score = Math.min(score, 1);
        else if (k.includes(nq)) score = Math.min(score, 3);
      }
      if (score > 2 && e.words.some((w) => w.startsWith(nq))) score = 2;
      if (score < 9) out.push({ e, score });
    }
    out.sort((x, y) => x.score - y.score || x.e.name.localeCompare(y.e.name));
    return out.slice(0, 8).map((x) => x.e);
  }

  function closeSuggest() {
    options = [];
    active = -1;
    suggest.hidden = true;
    suggest.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function renderSuggest() {
    options = game && !game.over ? search(input.value) : [];
    if (!options.length) { closeSuggest(); return; }
    active = 0;
    const taken = placed(game);
    suggest.replaceChildren(...options.map((o, i) => el('li', {
      id: 'opt-' + i,
      role: 'option',
      'aria-selected': String(i === active),
      onmousedown: (e) => { e.preventDefault(); submit(o.id); },
    }, el('span', { text: o.name }), taken.has(o.id) ? el('small', { text: 'on the map' }) : null)));
    suggest.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-activedescendant', 'opt-0');
  }

  function moveActive(step) {
    if (!options.length) return;
    active = (active + step + options.length) % options.length;
    [...suggest.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    input.setAttribute('aria-activedescendant', 'opt-' + active);
    suggest.children[active].scrollIntoView({ block: 'nearest' });
  }

  input.addEventListener('input', renderSuggest);
  input.addEventListener('focus', renderSuggest);
  input.addEventListener('blur', closeSuggest);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Escape') closeSuggest();
  });

  $('#guessForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    if (!options.length) options = search(input.value);
    const pick = options[Math.max(active, 0)];
    if (!pick) { toast("That isn't a country on this map."); return; }
    submit(pick.id);
  });

  // ---------- game flow ----------

  const games = { daily: null, free: null };
  let game = null;
  let firstFrame = true;

  function render(g, { latest = null, animate = true } = {}) {
    renderPanel(g);
    renderMap(g);
    fit(viewIds(g, latest), animate && !firstFrame);
    firstFrame = false;
  }

  function submit(id) {
    const g = game;
    if (!g || g.over) return;
    const name = nodes[id].name;
    if (id === g.start || id === g.end) { toast(`${name} is already on the map.`); return; }
    if (g.guesses.some((x) => x.id === id)) { toast(`You already tried ${name}.`); return; }
    applyGuess(g, id);
    saveDaily(g);
    if (g.over && g.mode === 'daily') recordDaily(g);
    input.value = '';
    closeSuggest();
    render(g, { latest: id });
    if (!g.over) input.focus();
  }

  function useHint() {
    const g = game;
    if (!g || g.over) return;
    if (g.hint == null) {
      const id = pickHint(g);
      if (id == null) return;
      g.hint = id;
      g.hints++;
      saveDaily(g);
    }
    const name = nodes[g.hint].name;
    render(g);
    toast(`Outlined: a country on the shortest route. It starts with “${name[0]}”.`);
  }

  function newFree() {
    const length = $('#difficulty').value;
    store.set('length', length);
    games.free = newGame('free', (Math.random() * 2 ** 32) >>> 0, length);
    game = games.free;
    render(game);
    input.focus({ preventScroll: true });
  }

  function setMode(mode) {
    if (mode === 'daily') {
      if (!games.daily || games.daily.day !== today()) games.daily = loadDaily();
      game = games.daily;
      render(game);
    } else if (games.free) {
      game = games.free;
      render(game);
    } else {
      newFree();
    }
    store.set('mode', mode);
  }

  // ---------- wiring ----------

  document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => { if (topo) setMode(b.dataset.mode); }));
  $('#hintBtn').addEventListener('click', useHint);
  $('#newBtn').addEventListener('click', newFree);
  $('#difficulty').addEventListener('change', newFree);
  $('#helpBtn').addEventListener('click', () => $('#helpDlg').showModal());
  $('#statsBtn').addEventListener('click', showStats);
  $('#zoomIn').addEventListener('click', () => svg.transition().duration(250).call(zoom.scaleBy, 1.7));
  $('#zoomOut').addEventListener('click', () => svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.7));
  $('#zoomFit').addEventListener('click', () => game && fit(viewIds(game)));
  $('#coastToggle').addEventListener('change', (e) => {
    $('.mapwrap').classList.toggle('no-coast', !e.target.checked);
    store.set('coast', e.target.checked);
  });
  document.querySelectorAll('dialog').forEach((dlg) => dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }));

  let resizeTimer = 0;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!topo) return;
      measure();
      placeLabels();
      if (game) fit(viewIds(game), false);
    }, 120);
  }).observe($('.mapwrap'));

  async function boot() {
    const loading = $('#loading');
    loading.hidden = false;
    $('#retryBtn').hidden = true;
    $('#loadingText').textContent = 'Charting the world…';
    try {
      const res = await fetch(ATLAS_URL);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      buildWorld(await res.json());
    } catch (err) {
      console.error(err);
      $('#loadingText').textContent = "Couldn't load the map data. Check your connection.";
      $('#retryBtn').hidden = false;
      return;
    }
    measure();
    drawBase();
    const coast = store.get('coast', true);
    $('#coastToggle').checked = coast;
    $('.mapwrap').classList.toggle('no-coast', !coast);
    const length = store.get('length', 'medium');
    if (LENGTHS[length] && length !== 'daily') $('#difficulty').value = length;
    loading.hidden = true;
    setMode(store.get('mode', 'daily') === 'free' ? 'free' : 'daily');
    if (!store.get('seenHelp', false)) {
      store.set('seenHelp', true);
      $('#helpDlg').showModal();
    }
    window.overland = { nodes, hops, get game() { return game; } };
  }

  $('#retryBtn').addEventListener('click', boot);

  boot();
})();
