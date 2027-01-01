// How good is it? Plays the bots shipped in js/weights.js against fixed opponents.
//   node train/arena.js [games per pairing]
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const P = require('./players.js'), Net = require('../js/net.js')(), W = require('../js/weights.js');
const bot = (net, depth, ms) => P.netPlayer(Net.load(W.nets[net]).value, depth, ms);
// Everything is a fixed depth here so results don't depend on how busy the machine is.
const players = {
  'random': () => P.random, 'hand-written, 1 turn': () => P.hand(1), 'hand-written, 2 turns': () => P.hand(2),
  'net at 1,000 games': () => bot('games-1000', 1), 'net, 1 turn': () => bot('final', 1), 'net, 2 turns': () => bot('final', 2), 'net, 3 turns': () => bot('final', 3),
};
const n = +process.argv[2] || 200;
const pairs = [
  ['net, 1 turn', 'random', n], ['net, 1 turn', 'hand-written, 1 turn', n], ['net, 1 turn', 'hand-written, 2 turns', n],
  ['net, 1 turn', 'net at 1,000 games', n], ['net, 2 turns', 'hand-written, 2 turns', n], ['net, 2 turns', 'net, 1 turn', n], ['net, 3 turns', 'net, 2 turns', n / 5],
];
if (!isMainThread) {
  parentPort.on('message', i => { const [a, b, g] = pairs[i]; parentPort.postMessage({ i, r: P.match(players[a](), players[b](), g) }); });
} else {
  let next = pairs.length - 1; // slowest first
  for (let k = 0; k < 4; k++) {
    const w = new Worker(__filename, { argv: process.argv.slice(2) });
    const go = () => next >= 0 ? w.postMessage(next--) : w.terminate();
    w.on('message', ({ i, r }) => { const [a, b, g] = pairs[i]; console.log(`${a} vs ${b}: ${(100 * r.score).toFixed(1)}% (${r.w}W ${r.d}D ${r.l}L of ${g}, ${r.plies.toFixed(0)} turns per game)`); go(); });
    go();
  }
}
