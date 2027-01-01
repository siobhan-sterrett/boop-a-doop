// Self-play training, TD(lambda) style, in plain Node. No dependencies.
//   node train/train.js --minutes 35
// Every worker plays the net against itself and immediately learns from the game.
// All workers share one weight array without locks ("Hogwild").
// Nothing but the rules and the final result goes in: no human games, no heuristics.
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const Net = require('../js/net.js')();

const H1 = 128, H2 = 32, MAX_PLIES = 200;

if (!isMainThread) {
  const E = require('../js/engine.js')();
  const w = new Float32Array(workerData.weights), ctl = new Float64Array(workerData.ctl);
  const net = Net.create(w, H1, H2);
  const { lambda } = workerData;
  let games = 0, plies = 0, loss = 0, nloss = 0, draws = 0, last = Date.now();
  for (;;) {
    const lr = ctl[0], temp = ctl[1];
    if (ctl[2]) break;
    let s = E.initial(), result = 0; // result: for the player to move after the last recorded state
    const hist = []; // {s, best: value of best move, greedy: was the best move played}
    const open = Math.floor(Math.random() * 9);
    for (let t = 0; ; t++) {
      if (t >= MAX_PLIES) { draws++; result = 0; break; }
      const ms = E.moves(s);
      let best = -Infinity, chosen = null, top = -Infinity, bestMove = null;
      for (const m of ms) {
        if (m.win) { best = 1; bestMove = chosen = m; break; }
        const v = -net.value(m.next);
        if (v > best) { best = v; bestMove = m; }
        // Gumbel trick: samples a move with probability ~ exp(v / temp)
        const g = (t < open ? 0 : v / temp) - Math.log(-Math.log(Math.random()));
        if (g > top) { top = g; chosen = m; }
      }
      // A slip that hardly costs anything doesn't spoil the evidence from the rest of the game.
      hist.push({ s, best, greedy: chosen.win || best + net.value(chosen.next) < 0.03 });
      if (chosen.win) { result = null; break; }
      s = chosen.next;
    }
    // Walk back. g = lambda-return for the player to move at hist[i].
    let g = result === null ? 1 : hist[hist.length - 1].best;
    for (let i = hist.length - 1; i >= 0; i--) {
      const h = hist[i];
      if (i < hist.length - 1) g = h.greedy ? (1 - lambda) * h.best + lambda * -g : h.best;
      h.target = g;
    }
    for (let n = hist.length; n > 0; n--) { // learn in random order
      const i = Math.floor(Math.random() * n), h = hist[i];
      hist[i] = hist[n - 1];
      loss += net.train(h.s, h.target, lr, Math.floor(Math.random() * 8)); nloss++;
    }
    games++; plies += hist.length;
    if (Date.now() - last > 1000) {
      parentPort.postMessage({ games, plies, loss, nloss, draws });
      games = plies = loss = nloss = draws = 0; last = Date.now();
    }
  }
} else {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
  const minutes = +arg('minutes', 35), workers = +arg('workers', os.cpus().length), lambda = +arg('lambda', 0.8);
  const lr0 = +arg('lr', 0.05), lr1 = +arg('lr-end', 0.001), t0 = +arg('temp', 0.02), t1 = +arg('temp-end', 0.01);
  const out = path.resolve(arg('out', path.join(__dirname, 'runs', 'latest')));
  const P = require('./players.js');
  fs.mkdirSync(out, { recursive: true });
  const buf = new SharedArrayBuffer(4 * Net.size(H1, H2)), w = new Float32Array(buf);
  const ctlBuf = new SharedArrayBuffer(24), ctl = new Float64Array(ctlBuf);
  if (arg('init')) { const o = JSON.parse(fs.readFileSync(arg('init'))); w.set(Net.load(o).w); } else Net.init(w, H1, H2);

  const save = (name, games) => fs.writeFileSync(path.join(out, name), JSON.stringify(
    { h1: H1, h2: H2, games, data: Buffer.from(Float32Array.from(w).buffer).toString('base64') }));
  const start = Date.now(), log = fs.createWriteStream(path.join(out, 'log.jsonl'));
  let tot = { games: 0, plies: 0, loss: 0, nloss: 0, draws: 0 }, win = { ...tot };
  const evaluate = () => {
    const snap = Net.create(Float32Array.from(w), H1, H2), me = P.netPlayer(snap.value, 1);
    const r = {
      minutes: +((Date.now() - start) / 60000).toFixed(2), games: tot.games, lr: +ctl[0].toPrecision(3),
      plies: +(win.plies / win.games || 0).toFixed(1), draws: win.draws, mse: +(win.loss / win.nloss || 0).toFixed(4),
      random: P.match(me, P.random, 100).score, hand1: P.match(me, P.hand(1), 100).score, hand2: P.match(me, P.hand(2), 20).score,
    };
    win = { games: 0, plies: 0, loss: 0, nloss: 0, draws: 0 };
    console.log(JSON.stringify(r)); log.write(JSON.stringify(r) + '\n');
  };
  const schedule = () => {
    const f = Math.min(1, (Date.now() - start) / (minutes * 60000));
    ctl[0] = lr0 * (lr1 / lr0) ** f; ctl[1] = t0 * (t1 / t0) ** f;
  };
  schedule(); save('games-0.json', 0); evaluate();
  let nextSave = 1000, nextEval = Date.now() + 15000, gap = 15000, finished = false;
  const ws = [];
  for (let i = 0; i < workers; i++) {
    const k = new Worker(__filename, { workerData: { weights: buf, ctl: ctlBuf, lambda } });
    k.on('error', e => { throw e; });
    k.on('message', m => {
      for (const x in m) { tot[x] += m[x]; win[x] += m[x]; }
      if (finished) return;
      schedule();
      if (tot.games >= nextSave) { save(`games-${nextSave}.json`, tot.games); nextSave *= Math.sqrt(10); nextSave = +nextSave.toPrecision(1); }
      if (Date.now() - start > minutes * 60000) {
        finished = true; ctl[2] = 1; save('final.json', tot.games); evaluate(); log.end();
      } else if (Date.now() > nextEval) { evaluate(); save('final.json', tot.games); gap = Math.min(gap * 1.3, 180000); nextEval = Date.now() + gap; }
    });
    ws.push(k);
  }
}
