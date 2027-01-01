// A plain multilayer perceptron: 180 inputs -> H1 ReLU -> H2 ReLU -> 1 tanh.
// Output is the expected result (+1 win, -1 loss) for the player to move.
// It sees only where the pieces are and what is in the pools, no hand-made features.
function BoopNet() {
  const IN = 180;
  const size = (h1, h2) => (IN + 1) * h1 + (h1 + 1) * h2 + h2 + 1;

  // SYM[k][cell]: the 8 rotations/reflections of the board
  const SYM = [];
  for (let k = 0; k < 8; k++) {
    const m = new Uint8Array(36);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
      let y = r, x = c;
      if (k & 1) x = 5 - x;
      if (k & 2) y = 5 - y;
      if (k & 4) { const t = y; y = x; x = t; }
      m[r * 6 + c] = y * 6 + x;
    }
    SYM.push(m);
  }

  // Fill idx with active input numbers, return how many. All inputs are 0/1.
  //   0..143   my kittens, my cats, their kittens, their cats (36 cells each)
  //   144..179 one-hot pool counts 0..8 for the same four kinds
  function encode(s, idx, sym) {
    const me = s[40], map = SYM[sym | 0];
    let n = 0;
    for (let i = 0; i < 36; i++) {
      const v = s[i];
      if (v) idx[n++] = ((v - 1) ^ (me << 1)) * 36 + map[i];
    }
    for (let j = 0; j < 4; j++) idx[n++] = 144 + j * 9 + s[36 + (j ^ (me << 1))];
    return n;
  }

  // w: Float32Array of size(h1, h2) (may sit on a SharedArrayBuffer)
  function create(w, h1, h2) {
    const oB1 = IN * h1, oW2 = oB1 + h1, oB2 = oW2 + h1 * h2, oW3 = oB2 + h2, oB3 = oW3 + h2;
    const idx = new Int32Array(40), a1 = new Float32Array(h1), a2 = new Float32Array(h2), d1 = new Float32Array(h1);
    let n = 0;

    function value(s, sym) {
      n = encode(s, idx, sym);
      for (let j = 0; j < h1; j++) a1[j] = w[oB1 + j];
      for (let k = 0; k < n; k++) {
        const o = idx[k] * h1;
        for (let j = 0; j < h1; j++) a1[j] += w[o + j];
      }
      for (let i = 0; i < h2; i++) a2[i] = w[oB2 + i];
      for (let j = 0; j < h1; j++) {
        const a = a1[j];
        if (a <= 0) { a1[j] = 0; continue; }
        const o = oW2 + j * h2;
        for (let i = 0; i < h2; i++) a2[i] += a * w[o + i];
      }
      let z = w[oB3];
      for (let i = 0; i < h2; i++) { if (a2[i] <= 0) a2[i] = 0; else z += a2[i] * w[oW3 + i]; }
      return Math.tanh(z);
    }

    // One step of SGD on (value - target)^2 / 2. Returns the squared error.
    function train(s, target, lr, sym) {
      const v = value(s, sym), err = v - target, g = lr * err * (1 - v * v);
      d1.fill(0);
      for (let i = 0; i < h2; i++) {
        if (a2[i] <= 0) continue;
        const gi = g * w[oW3 + i];
        w[oW3 + i] -= g * a2[i];
        w[oB2 + i] -= gi;
        for (let j = 0; j < h1; j++) {
          if (a1[j] <= 0) continue;
          const o = oW2 + j * h2 + i;
          d1[j] += gi * w[o];
          w[o] -= gi * a1[j];
        }
      }
      w[oB3] -= g;
      for (let j = 0; j < h1; j++) w[oB1 + j] -= d1[j];
      for (let k = 0; k < n; k++) {
        const o = idx[k] * h1;
        for (let j = 0; j < h1; j++) w[o + j] -= d1[j];
      }
      return err * err;
    }
    return { value, train, w, h1, h2 };
  }

  function init(w, h1, h2, rnd) {
    rnd = rnd || Math.random;
    const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    w.fill(0);
    const oW2 = (IN + 1) * h1, oW3 = oW2 + (h1 + 1) * h2;
    for (let i = 0; i < IN * h1; i++) w[i] = gauss() * Math.sqrt(2 / 18); // ~18 inputs are on at once
    for (let i = 0; i < h1 * h2; i++) w[oW2 + i] = gauss() * Math.sqrt(2 / h1);
    for (let i = 0; i < h2; i++) w[oW3 + i] = gauss() * 0.1;
  }

  // {h1, h2, data: base64 of little-endian float32}
  function load(o) {
    const bin = atob(o.data), u = new Uint8Array(bin.length);
    for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
    return create(new Float32Array(u.buffer), o.h1, o.h2);
  }

  return { IN, size, encode, create, init, load };
}
if (typeof module !== 'undefined') module.exports = BoopNet;
