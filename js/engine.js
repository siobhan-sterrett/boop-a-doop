// Rules of boop. One copy, shared by the page, the bot's worker and the trainer.
// Written as a self-contained factory so the page can also turn it into a Blob
// worker with toString() (which keeps everything working from file://).
//
// State: Int8Array(41)
//   [0..35] board, row-major. 0 empty, 1/2 = player 0 kitten/cat, 3/4 = player 1 kitten/cat
//   [36..39] pools: p0 kittens, p0 cats, p1 kittens, p1 cats
//   [40] player to move
function BoopEngine() {
  const N = 6, CELLS = 36, POOL = 36, TURN = 40, SIZE = 41;

  // NEIGH[cell] = flat list of [adjacent cell, cell beyond it or -1 if that is off the bed]
  const NEIGH = [];
  const LINES = []; // every 3-in-a-row, as [a, b, c]
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const list = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const r1 = r + dr, c1 = c + dc, r2 = r + 2 * dr, c2 = c + 2 * dc;
      if (r1 < 0 || r1 >= N || c1 < 0 || c1 >= N) continue;
      list.push(r1 * N + c1, r2 < 0 || r2 >= N || c2 < 0 || c2 >= N ? -1 : r2 * N + c2);
    }
    NEIGH.push(list);
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const r2 = r + 2 * dr, c2 = c + 2 * dc;
      if (r2 < N && c2 >= 0 && c2 < N) LINES.push([r * N + c, (r + dr) * N + c + dc, r2 * N + c2]);
    }
  }

  function initial() {
    const s = new Int8Array(SIZE);
    s[POOL] = s[POOL + 2] = 8;
    return s;
  }

  const owner = v => (v - 1) >> 1;      // 0 or 1 (v must be non-zero)
  const isCat = v => v > 0 && !(v & 1);

  // Put a piece down and boop the neighbours. cat is 0 or 1. Mutates s.
  // If `log` is an array it receives {from, to, piece} per boop (to = -1: off the bed).
  function place(s, cell, cat, log) {
    const p = s[TURN];
    s[POOL + 2 * p + cat]--;
    s[cell] = 1 + 2 * p + cat;
    const nb = NEIGH[cell];
    for (let i = 0; i < nb.length; i += 2) {
      const from = nb[i], to = nb[i + 1], v = s[from];
      if (!v || (!cat && isCat(v))) continue;   // kittens can't boop cats
      if (to >= 0 && s[to]) continue;           // two in a line: blocked
      s[from] = 0;
      if (to >= 0) s[to] = v; else s[POOL + v - 1]++;
      if (log) log.push({ from, to, piece: v });
    }
  }

  // After place(): has the player to move won? Only the active player can win.
  // Returns 0 (no), 1 (three cats in a row) or 2 (all eight cats on the bed).
  function winKind(s) {
    const cat = 2 + 2 * s[TURN];
    let n = 0;
    for (let i = 0; i < CELLS; i++) if (s[i] === cat) n++;
    if (n < 3) return 0;
    for (let i = 0; i < LINES.length; i++) {
      const l = LINES[i];
      if (s[l[0]] === cat && s[l[1]] === cat && s[l[2]] === cat) return 1;
    }
    return n === 8 ? 2 : 0;
  }

  // After place() without a win: the removals the player must choose between, as
  // arrays of cells. Lines of three come first; only when there are none does having
  // all eight pieces out force a single removal. Empty list = nothing to do.
  function removals(s) {
    const p = s[TURN], k = 1 + 2 * p, c = k + 1, out = [];
    for (let i = 0; i < LINES.length; i++) {
      const l = LINES[i], x = s[l[0]], y = s[l[1]], z = s[l[2]];
      if ((x === k || x === c) && (y === k || y === c) && (z === k || z === c)) out.push(l);
    }
    if (!out.length && s[POOL + 2 * p] + s[POOL + 2 * p + 1] === 0) {
      let n = 0;
      for (let i = 0; i < CELLS; i++) if (s[i] === k || s[i] === c) n++;
      if (n === 8) for (let i = 0; i < CELLS; i++) if (s[i] === k || s[i] === c) out.push([i]);
    }
    return out;
  }

  // Lift the cells off the bed. Kittens come back as cats, cats come back as cats.
  function remove(s, cells) {
    const p = s[TURN];
    for (let i = 0; i < cells.length; i++) { s[cells[i]] = 0; s[POOL + 2 * p + 1]++; }
  }

  function endTurn(s) { s[TURN] ^= 1; }

  // Every complete turn from s: {cell, cat, rem (cells or null), win, next}
  function moves(s) {
    const out = [], p = s[TURN];
    for (let cat = 0; cat < 2; cat++) {
      if (!s[POOL + 2 * p + cat]) continue;
      for (let cell = 0; cell < CELLS; cell++) {
        if (s[cell]) continue;
        const t = s.slice();
        place(t, cell, cat);
        const win = winKind(t);
        const rs = win ? [] : removals(t);
        if (!rs.length) {
          endTurn(t);
          out.push({ cell, cat, rem: null, win, next: t });
        } else for (const rem of rs) {
          const u = rs.length === 1 ? t : t.slice();
          remove(u, rem);
          endTurn(u);
          out.push({ cell, cat, rem, win: 0, next: u });
        }
      }
    }
    return out;
  }

  return { N, CELLS, POOL, TURN, SIZE, NEIGH, LINES, initial, owner, isCat, place, winKind, removals, remove, endTurn, moves };
}
if (typeof module !== 'undefined') module.exports = BoopEngine;
