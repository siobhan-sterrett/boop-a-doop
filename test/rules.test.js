const test = require('node:test'), assert = require('node:assert');
const E = require('../js/engine.js')();
const at = (r, c) => r * 6 + c;
// Build a position. Pieces: k/c = player 0, K/C = player 1. g0/g1 = kittens already graduated.
function pos(pieces, { turn = 0, g0 = 0, g1 = 0 } = {}) {
  const s = new Int8Array(E.SIZE);
  s[36] = 8 - g0; s[37] = g0; s[38] = 8 - g1; s[39] = g1; s[40] = turn;
  for (const [ch, r, c] of pieces) { const v = ' kcKC'.indexOf(ch); s[at(r, c)] = v; s[35 + v]--; }
  assert(s.slice(36, 40).every(x => x >= 0), 'bad test position');
  return s;
}
const total = (s, p) => s[36 + 2 * p] + s[37 + 2 * p] + [...s.slice(0, 36)].filter(v => v && E.owner(v) === p).length;

test('boop pushes neighbours of either colour one space away, diagonals too', () => {
  const s = pos([['k', 2, 3], ['K', 1, 1]]);
  E.place(s, at(2, 2), 0);
  assert.equal(s[at(2, 4)], 1); assert.equal(s[at(0, 0)], 3);
  assert.equal(s[at(2, 3)], 0); assert.equal(s[at(1, 1)], 0);
});
test('two in a line cannot be booped, whoever owns the blocker', () => {
  const s = pos([['K', 2, 3], ['k', 2, 4]]);
  E.place(s, at(2, 2), 0);
  assert.equal(s[at(2, 3)], 3); assert.equal(s[at(2, 4)], 1);
});
test('no chain reactions', () => {
  const s = pos([['K', 2, 3], ['K', 2, 5]]);
  E.place(s, at(2, 2), 0);
  assert.equal(s[at(2, 4)], 3); assert.equal(s[at(2, 5)], 3);
});
test('kittens cannot boop cats; cats boop everything', () => {
  const a = pos([['C', 2, 3]], { g1: 1, g0: 1 }), b = a.slice();
  E.place(a, at(2, 2), 0); assert.equal(a[at(2, 3)], 4);
  E.place(b, at(2, 2), 1); assert.equal(b[at(2, 4)], 4);
});
test('pieces booped off the bed go back to their owner', () => {
  const s = pos([['K', 0, 0]]);
  E.place(s, at(1, 1), 0);
  assert.equal(s[38], 8); assert.equal(s[at(0, 0)], 0);
});
test('three kittens in a row graduate', () => {
  // kitten lands at (0,2), (0,3) is shielded by (0,4)
  const s = pos([['k', 0, 3], ['k', 0, 4]]);
  const m = E.moves(s).filter(m => m.cell === at(0, 2));
  assert.equal(m.length, 1); assert.deepEqual(m[0].rem, [at(0, 2), at(0, 3), at(0, 4)]);
  assert.deepEqual([...m[0].next.slice(36, 38)], [5, 3]);
});
test('mixed line: kittens graduate, cats return', () => {
  const s = pos([['c', 0, 3], ['k', 0, 4]], { g0: 1 });
  const m = E.moves(s).find(m => m.cell === at(0, 2) && !m.cat);
  assert.equal(m.win, 0); assert.deepEqual([...m.next.slice(36, 38)], [5, 3]);
});
test('more than three in a row: choose which three', () => {
  const s = pos([['k', 0, 2], ['k', 0, 3], ['k', 0, 4]]);
  E.place(s, at(0, 1), 0);
  assert.equal(E.removals(s).length, 2);
});
test('all eight out, no line: lift any one piece; a lifted kitten graduates', () => {
  const s = pos([['k', 0, 0], ['k', 0, 2], ['k', 0, 4], ['k', 2, 5], ['k', 3, 0], ['k', 3, 2], ['c', 5, 1]], { g0: 1 });
  E.place(s, at(5, 4), 0);
  const r = E.removals(s);
  assert.equal(r.length, 8); assert(r.every(x => x.length === 1));
  E.remove(s, [at(0, 0)]); assert.deepEqual([...s.slice(36, 38)], [0, 1]);
});
test('three cats in a row wins', () => {
  const s = pos([['c', 0, 3], ['c', 0, 4]], { g0: 3 });
  E.place(s, at(0, 2), 1); assert.equal(E.winKind(s), 1);
});
test('eight cats on the bed wins', () => {
  const s = pos([['c', 0, 0], ['c', 0, 2], ['c', 0, 4], ['c', 2, 5], ['c', 3, 0], ['c', 3, 2], ['c', 5, 1]], { g0: 8 });
  E.place(s, at(5, 4), 1); assert.equal(E.winKind(s), 2);
});
test("lining up the opponent's pieces does nothing until the end of their turn", () => {
  // player 0 boops C from (1,3) to (0,3), between two others
  const s = pos([['C', 0, 2], ['C', 0, 4], ['C', 1, 3]], { g1: 3, g0: 1 });
  const m = E.moves(s).find(m => m.cell === at(2, 3) && m.cat);
  assert.equal(m.win, 0); assert.equal(m.rem, null);
  assert.equal(m.next[at(0, 3)], 4);
  assert(E.moves(m.next).some(x => x.win === 1 && x.cell === at(5, 5)));
});
test('random games keep 8 pieces each and always have a move', () => {
  for (let g = 0; g < 300; g++) {
    let s = E.initial();
    for (let t = 0; t < 150; t++) {
      const ms = E.moves(s); assert(ms.length);
      const m = ms[Math.floor(Math.random() * ms.length)];
      assert.equal(total(m.next, 0), 8); assert.equal(total(m.next, 1), 8);
      if (m.win) break;
      s = m.next;
    }
  }
});

test('net: gradient step matches finite differences, colour-swap invariant', () => {
  const Net = require('../js/net.js')(), h1 = 8, h2 = 5, w = new Float32Array(Net.size(h1, h2));
  Net.init(w, h1, h2);
  const s = pos([['k', 0, 2], ['K', 3, 3], ['c', 4, 4]], { g0: 2 }), net = Net.create(w, h1, h2);
  const t = pos([['K', 0, 2], ['k', 3, 3], ['C', 4, 4]], { g1: 2, turn: 1 });
  assert.equal(net.value(s), net.value(t));
  const before = w.slice(), lr = 1e-3, loss = () => (net.value(s) - 0.7) ** 2 / 2;
  net.train(s, 0.7, lr, 0);
  const step = w.slice(); w.set(before);
  let checked = 0;
  for (let i = 0; i < w.length; i++) {
    const g = (before[i] - step[i]) / lr;
    w[i] = before[i] + 1e-2; const a = loss(); w[i] = before[i] - 1e-2; const b = loss(); w[i] = before[i];
    const fd = (a - b) / 2e-2;
    if (Math.abs(fd) > 1e-3) checked++;
    assert(Math.abs(fd - g) < 0.01 + 0.1 * Math.abs(fd), `weight ${i}: ${fd} vs ${g}`);
  }
  assert(checked > 10);
});

test('search: alpha-beta picks a move as good as plain minimax does', () => {
  const Net = require('../js/net.js')(), S = require('../js/search.js')(E);
  const w = new Float32Array(Net.size(8, 4)); Net.init(w, 8, 4);
  const val = Net.create(w, 8, 4).value, ai = S.create(val);
  const mm = (s, d, ply) => Math.max(...E.moves(s).map(m => m.win ? S.WIN - ply * 0.01 : d === 1 ? -val(m.next) : -mm(m.next, d - 1, ply + 1)));
  for (let g = 0; g < 12; g++) {
    let s = E.initial();
    for (let t = 0; t < 10 + g; t++) { const ms = E.moves(s).filter(m => !m.win); s = ms[Math.floor(Math.random() * ms.length)].next; }
    const r = ai.best(s, 2), want = mm(s, 2, 0);
    if (r.move.win) { assert(want > 1.9); continue; }
    assert(Math.abs(-mm(r.move.next, 1, 1) - want) < 1e-6);
  }
});
