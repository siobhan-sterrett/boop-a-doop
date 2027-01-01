// Opponents used to measure the net. None of them is ever used for training.
const E = require('../js/engine.js')();
const Search = require('../js/search.js')(E);

const pick = a => a[Math.floor(Math.random() * a.length)];
const random = s => pick(E.moves(s));
// Takes a win if there is one, otherwise random.
const opportunist = s => { const ms = E.moves(s); return ms.find(m => m.win) || pick(ms); };

// A hand-written evaluation, for a search bot that owes nothing to the net.
function handValue(s) {
  let v = 0;
  for (let p = 0; p < 2; p++) {
    const sign = p === s[40] ? 1 : -1, k = 1 + 2 * p;
    let cats = s[37 + 2 * p], x = 0;
    for (let i = 0; i < 36; i++) {
      if (s[i] !== k && s[i] !== k + 1) continue;
      const r = i / 6 | 0, c = i % 6;
      x += 0.015 * (Math.min(r, 5 - r) + Math.min(c, 5 - c));
      if (s[i] === k + 1) { cats++; x += 0.03; }
    }
    for (const l of E.LINES) {
      let n = 0, nc = 0, other = 0;
      for (const i of l) { if (s[i] === k) n++; else if (s[i] === k + 1) { n++; nc++; } else if (s[i]) other++; }
      if (!other && n === 2) x += nc === 2 ? 0.12 : 0.04;
      if (nc === 3) x += 0.6;
    }
    v += sign * (x + 0.1 * cats);
  }
  return Math.tanh(v + Math.random() * 0.01);
}
const hand = depth => { const ai = Search.create(handValue); return s => ai.best(s, depth).move; };
const netPlayer = (value, depth, ms) => { const ai = Search.create(value); return s => ai.best(s, depth, ms).move; };

// Play `games` games, alternating who starts, each from `open` random plies so that
// deterministic players don't repeat themselves. Returns a's score in [0, 1].
function match(a, b, games, open = 4) {
  let w = 0, d = 0, plies = 0;
  let start;
  for (let g = 0; g < games; g++) {
    if (g % 2 === 0) { // both sides get to play each opening
      do { start = E.initial(); for (let i = 0; i < open; i++) { const m = opportunist(start); if (m.win) { start = null; break; } start = m.next; } } while (!start);
    }
    let s = start, t = 0, won = -1;
    for (; t < 300; t++) {
      const p = s[40], m = (p === g % 2 ? a : b)(s);
      if (m.win) { won = p === g % 2 ? 1 : 0; break; }
      s = m.next;
    }
    plies += t;
    if (won === 1) w++; else if (won < 0) d++;
  }
  return { score: (w + d / 2) / games, w, d, l: games - w - d, plies: plies / games };
}
module.exports = { E, Search, random, opportunist, hand, netPlayer, match };
