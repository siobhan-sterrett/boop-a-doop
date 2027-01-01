// Alpha-beta over whole turns, with an evaluator (the net) at the leaves.
// value(state) is from the point of view of the player to move, in [-1, 1].
function BoopSearch(E) {
  const WIN = 2; // beyond anything the net can say; quicker wins score higher
  class Timeout extends Error {}

  function create(value) {
    let deadline = Infinity, nodes = 0;

    // Moves scored one turn deep, best first.
    function scored(s) {
      const ms = E.moves(s);
      for (const m of ms) m.score = m.win ? WIN : -value(m.next);
      nodes += ms.length;
      return ms.sort((a, b) => b.score - a.score);
    }

    function negamax(s, depth, alpha, beta, ply) {
      if (Date.now() > deadline) throw new Timeout();
      const ms = scored(s);
      if (ms[0].win) return WIN - ply * 0.01;
      if (depth <= 1) return ms[0].score;
      let best = -Infinity;
      for (const m of ms) {
        const v = -negamax(m.next, depth - 1, -beta, -alpha, ply + 1);
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      return best;
    }

    // Returns {move, score, depth, nodes}. Deepens until maxDepth or the time is up.
    function best(s, maxDepth, ms) {
      deadline = Infinity; nodes = 0;
      let list = scored(s), done = 1;
      if (ms) deadline = Date.now() + ms;
      for (let d = 2; d <= maxDepth && Math.abs(list[0].score) < 1.5; d++) {
        let alpha = -Infinity;
        const seen = new Map();
        try {
          for (const m of list) {
            const v = -negamax(m.next, d - 1, -Infinity, -alpha, 1);
            seen.set(m, v);
            if (v > alpha) alpha = v;
          }
        } catch (e) {
          if (!(e instanceof Timeout)) throw e;
          // Moves are searched best-first, so a partial pass that covered the old
          // favourite is still an improvement on the previous depth.
          if (!seen.size) break;
        }
        // Later moves that only failed low have bounds, not scores: keep their order.
        let top = null;
        for (const [m, v] of seen) if (!top || v > top.score2) { top = m; top.score2 = v; }
        const full = seen.size === list.length;
        top.score = top.score2;
        list = [top, ...list.filter(m => m !== top)];
        if (!full) break;
        done = d;
      }
      deadline = Infinity;
      return { move: list[0], score: list[0].score, depth: done, nodes };
    }
    return { best, scored };
  }
  return { create, WIN };
}
if (typeof module !== 'undefined') module.exports = BoopSearch;
