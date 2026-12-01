// Byway rules: answer matching and scoring. No DOM in here, so it can be tested on its own.

var BywayEngine = (() => {
  'use strict';

  const TIERS = [
    { name: 'Highway', points: 10, blurb: 'The answer most people reach for' },
    { name: 'Main road', points: 25, blurb: 'Well known, well travelled' },
    { name: 'Side street', points: 50, blurb: 'A little less obvious' },
    { name: 'Back lane', points: 75, blurb: 'Few people think of it' },
    { name: 'Uncharted', points: 100, blurb: 'Almost nobody says this' },
  ];

  const LEADING = ['the', 'a', 'an'];

  // "The Winter's Tale" -> ["winters", "tale"]; accents, case and punctuation never matter.
  function tokens(text, drop = []) {
    let out = String(text)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/\+/g, ' plus ')
      .replace(/#/g, ' sharp ')
      .replace(/['’.]/g, '')
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
    const kept = out.filter((w) => !drop.includes(w));
    if (kept.length) out = kept;
    while (out.length > 1 && LEADING.includes(out[0])) out.shift();
    return out;
  }

  function hash(text) {
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  function compile(raw) {
    const drop = raw.drop || [];
    const answers = [];
    const taken = new Set();
    raw.a.split(';').forEach((group, tier) => {
      for (const item of group.split(',').map((s) => s.trim()).filter(Boolean)) {
        const forms = item.split('=').map((s) => s.trim()).filter(Boolean);
        const formTokens = forms.map((f) => tokens(f, drop));
        const keys = [];
        for (const t of formTokens) {
          const key = t.join('');
          if (key && !taken.has(key)) { taken.add(key); keys.push(key); }
        }
        // An answer listed twice (or under a spelling already taken) is kept only once.
        if (keys.length) answers.push({ name: forms[0], tier, keys, formTokens });
      }
    });
    return { id: hash(raw.q), q: raw.q, note: raw.note || '', names: !!raw.names, open: !!raw.open, drop, answers };
  }

  // Edit distance counting a swap of two neighbouring letters as one slip; gives up past `max`.
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = null;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        row.push(v);
        if (v < best) best = v;
      }
      if (best > max) return max + 1;
      prev2 = prev;
      prev = row;
    }
    return prev[b.length];
  }

  // Returns the accepted answer the text refers to, or null.
  function match(prompt, text) {
    const typed = tokens(text, prompt.drop);
    if (!typed.length) return null;
    const key = typed.join('');

    const exact = (k) => prompt.answers.find((a) => a.keys.includes(k)) || null;
    let hit = exact(key);
    if (hit) return hit;

    // Plurals: "lemons" for Lemon, "peaches" for Peach, "cherries" for Cherry.
    if (key.length > 3 && key.endsWith('s')) {
      hit = exact(key.slice(0, -1)) || (key.endsWith('es') ? exact(key.slice(0, -2)) : null) || (key.endsWith('ies') ? exact(key.slice(0, -3) + 'y') : null);
      if (hit) return hit;
    }

    if (prompt.names) {
      // "Kennedy" or "John Kennedy" for "John F. Kennedy".
      for (const a of prompt.answers) {
        for (const full of a.formTokens) {
          const surname = full[full.length - 1];
          if (typed.includes(surname) && typed.every((t) => full.includes(t))) return a;
        }
      }
    }

    // Forgive small typos in longer words, but never in numbers or short codes.
    const slack = key.length >= 12 ? 2 : key.length >= 5 ? 1 : 0;
    if (!slack || /\d/.test(key)) return null;
    let best = null, bestD = slack + 1;
    for (const a of prompt.answers) {
      for (const k of a.keys) {
        // A slip in the very first letter is rare, and allowing it confuses near neighbours.
        if (/\d/.test(k) || k.length < 5 || k[0] !== key[0]) continue;
        const d = distance(key, k, slack);
        if (d < bestD) { bestD = d; best = a; }
      }
    }
    return best;
  }

  // How many accepted answers are more common than this one.
  function commonerCount(prompt, answer) {
    return prompt.answers.filter((a) => a.tier < answer.tier).length;
  }

  return { TIERS, tokens, compile, match, distance, commonerCount };
})();
