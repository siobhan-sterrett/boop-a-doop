// The page: draws the bed, takes clicks, and asks the bot's worker for moves.
{
const E = BoopEngine(), Net = BoopNet(), $ = id => document.getElementById(id);
const NAMES = ['Marmalade', 'Smoke'], W = BOOP_WEIGHTS, LEVELS = W.levels;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, calm ? Math.min(ms, 60) : ms));
const art = (v, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#${E.isCat(v) ? 'cat' : 'kitten'}"/></svg>`;

// ---- bot worker -------------------------------------------------------------
// Built from the source of the shared factories, so it needs no server.
function botMain(E, Net, Search, W, post) {
  const ais = {};
  const ai = name => ais[name] || (ais[name] = Search.create(Net.load(W.nets[name]).value));
  return ({ id, state, level }) => {
    const L = W.levels[level], a = ai(L.net), onBed = state.slice(0, 36).filter(Boolean).length;
    let pick;
    // A little variety in the opening, and always for the gentler levels.
    if (L.temp || onBed < 3) {
      const t = L.temp || 0.02;
      let top = -Infinity;
      for (const m of a.scored(state)) {
        const g = (m.win ? 1e9 : m.score / t) - Math.log(-Math.log(Math.random()));
        if (g > top) { top = g; pick = m; }
      }
    } else pick = a.best(state, L.depth, L.ms).move;
    post({ id, cell: pick.cell, cat: pick.cat, rem: pick.rem });
  };
}
let askRaw;
const waiting = new Map();
const answer = m => { const f = waiting.get(m.id); waiting.delete(m.id); if (f) f(m); };
const local = () => { const f = botMain(E, Net, BoopSearch(E), W, answer); askRaw = q => setTimeout(() => f(q), 30); };
try {
  const src = `const E=(${BoopEngine})(),Net=(${BoopNet})(),S=(${BoopSearch})(E);let f;
    onmessage=e=>{if(!f)f=(${botMain})(E,Net,S,e.data,m=>postMessage(m));else f(e.data)}`;
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  w.onmessage = e => answer(e.data);
  w.postMessage(W);
  askRaw = q => w.postMessage(q);
  w.onerror = e => { e.preventDefault(); w.terminate(); local(); for (const q of pending.values()) askRaw(q); };
} catch { local(); }
let qid = 0;
const pending = new Map();
const ask = (state, level) => new Promise(r => {
  const q = { id: ++qid, state, level };
  pending.set(q.id, q); waiting.set(q.id, m => { pending.delete(q.id); r(m); }); askRaw(q);
});
const judge = Net.load(W.nets[LEVELS[LEVELS.length - 1].net]);

// ---- game state ---------------------------------------------------------------
let s = E.initial(), history = [], seats = ['human', LEVELS.length > 1 ? '1' : '0'], want = 0;
let choice = null;          // {opts, i} while picking what to graduate
let over = null;            // {winner, kind} or {winner: -1}
let busy = false, last = -1, hint = null, gen = 0, sound = true, read = false;
let els = new Array(36).fill(null);

const KEY = 'boop-a-doop';
function save() {
  // Mid-turn, store the position from before the turn.
  const mid = (busy || choice) && history[history.length - 1], past = mid ? history.slice(0, -1) : history, now = mid || { s, last };
  try { localStorage.setItem(KEY, JSON.stringify({ s: [...now.s], history: past.slice(-300).map(h => ({ s: [...h.s], last: h.last })), seats, over, last: now.last, sound, read })); } catch {}
}
function restore() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY));
    if (!o || o.s.length !== E.SIZE) return;
    s = Int8Array.from(o.s); history = o.history.map(h => ({ s: Int8Array.from(h.s), last: h.last }));
    seats = o.seats.map(x => x === 'human' || LEVELS[x] ? x : '0');
    over = o.over; last = o.last; sound = o.sound; read = o.read;
  } catch {}
}
const human = () => seats[s[E.TURN]] === 'human';
const myTurn = () => !over && !busy && !choice && human();
// The selected kind, or whatever is left in the pool
const kind = () => { const p = s[E.TURN]; return s[E.POOL + 2 * p + want] ? want : 1 - want; };

// ---- sound --------------------------------------------------------------------
let ac;
function beep(f0, f1, dur, at = 0, vol = 0.14) {
  if (!sound) return;
  try {
    ac = ac || new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
  } catch {}
}

// ---- drawing ------------------------------------------------------------------
$('cells').innerHTML = Array.from({ length: 36 }, (_, i) => `<button data-i="${i}" class="${(i + (i / 6 | 0)) % 2 ? 'alt' : ''}"></button>`).join('');
const cells = [...$('cells').children];
const put = (el, r, c) => { el.style.transform = `translate(${c * 100}%,${r * 100}%)`; };
function piece(v, i) {
  const el = document.createElement('div');
  el.className = `pc p${E.owner(v)} ${E.isCat(v) ? 'c' : 'k'}`; el.dataset.v = v;
  el.innerHTML = art(v); put(el, i / 6 | 0, i % 6);
  $('pieces').append(el);
  return el;
}
function syncPieces() {
  for (let i = 0; i < 36; i++) {
    if (els[i] && +els[i].dataset.v !== s[i]) { els[i].remove(); els[i] = null; }
    if (s[i] && !els[i]) els[i] = piece(s[i], i);
  }
}
function drawPlayers() {
  $('players').innerHTML = [0, 1].map(p => `<div class="player p${p}" id="player${p}">
    <header><label for="seat${p}">${NAMES[p]}</label><select id="seat${p}"><option value="human">Human</option>${LEVELS.map((l, i) => `<option value="${i}">Bot: ${l.name}</option>`).join('')}</select></header>
    <div class="pool">${[0, 1].map(c => `<button id="pool${p}${c}" data-p="${p}" data-c="${c}" class="${c ? 'c' : 'k'}">${art(1 + 2 * p + c)}<span><b></b>${c ? 'cats' : 'kittens'}</span></button>`).join('')}</div></div>`).join('');
  for (const p of [0, 1]) {
    $('seat' + p).value = seats[p];
    $('seat' + p).onchange = e => {
      seats[p] = e.target.value; hint = null;
      if (!busy) { gen++; if (choice && !human()) { undoOne(); reset(); syncPieces(); } } // mid-turn, finish() picks the change up
      draw(); save(); step();
    };
  }
}
function draw() {
  const p = s[E.TURN], can = myTurn(), opts = choice && choice.opts.flat(), sel = choice && choice.opts[choice.i];
  $('board').className = (can ? 'can ' : '') + (choice ? 'choose' : '');
  cells.forEach((b, i) => {
    const v = s[i];
    b.classList.toggle('last', i === last && !choice && !over);
    b.classList.toggle('free', !v);
    b.classList.toggle('opt', !!opts && opts.includes(i));
    b.classList.toggle('pick', !!sel && sel.includes(i));
    b.classList.toggle('hinted', !!hint && hint.cell === i);
    b.classList.toggle('win', !!over && !!over.cells && over.cells.includes(i));
    b.setAttribute('aria-label', `Row ${(i / 6 | 0) + 1}, column ${i % 6 + 1}: ${v ? NAMES[E.owner(v)] + (E.isCat(v) ? ' cat' : ' kitten') : 'empty'}`);
  });
  for (const q of [0, 1]) {
    $('player' + q).classList.toggle('on', !over && q === p);
    for (const c of [0, 1]) {
      const b = $(`pool${q}${c}`), n = s[E.POOL + 2 * q + c];
      b.querySelector('b').textContent = n;
      b.disabled = !(can && q === p && n);
      b.classList.toggle('none', !n);
      b.setAttribute('aria-pressed', can && q === p && c === kind());
    }
  }
  let t;
  if (over) t = over.winner < 0 ? 'Three hundred turns. Everyone is asleep.' : `${NAMES[over.winner]} wins with ${over.kind === 2 ? 'all eight cats on the bed' : 'three cats in a row'}!`;
  else if (choice) t = choice.opts[0].length === 1 ? 'All eight are out. Tap one to lift off the bed.' : 'Tap to choose which three graduate.';
  else if (!human()) t = `${NAMES[p]} is thinking…`;
  else t = hint ? `Try a ${hint.cat ? 'cat' : 'kitten'} on the outlined square.` : `${NAMES[p]}, place a ${kind() ? 'cat' : 'kitten'}.`;
  if (!busy || over) $('status').textContent = t;
  $('confirm').hidden = !choice;
  if (choice) $('confirm').textContent = sel.length === 3 ? 'Graduate these three' : E.isCat(s[sel[0]]) ? 'Take this cat back' : 'Graduate this kitten';
  $('undo').disabled = !(history.length && seats.includes('human'));
  $('hint').disabled = !can;
  $('sound').textContent = sound ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', sound);
  $('showread').checked = read; $('meter').hidden = !read;
  if (read && !choice && !busy) {
    const v = over ? (over.winner < 0 ? 0 : over.winner ? -1 : 1) : judge.value(s) * (p ? -1 : 1), pct = Math.round(50 + 50 * v);
    $('meter').firstElementChild.style.width = pct + '%';
    $('meter').className = pct < 50 ? 'ahead1' : '';
    $('meter').lastElementChild.textContent = pct === 50 ? 'Even' : pct > 50 ? `Marmalade ${pct}%` : `Smoke ${100 - pct}%`;
  }
}

// Preview: a ghost of the piece and arrows on everything it would boop
function clearPreview() { $('pieces').querySelectorAll('.ghost,.arrow').forEach(e => e.remove()); }
function preview(i) {
  clearPreview();
  if (!myTurn() || s[i]) return;
  const t = s.slice(), log = [], c = kind();
  piece(1 + 2 * s[E.TURN] + c, i).classList.add('ghost');
  E.place(t, i, c, log);
  for (const b of log) {
    const dr = (b.from / 6 | 0) - (i / 6 | 0), dc = b.from % 6 - i % 6, a = document.createElement('div');
    a.className = 'arrow'; put(a, (b.from / 6 | 0) + dr * .5, b.from % 6 + dc * .5);
    a.innerHTML = `<i style="transform:rotate(${Math.atan2(dr, dc) * 180 / Math.PI + 45}deg)"></i>`;
    $('pieces').append(a);
  }
}

// ---- playing a turn -------------------------------------------------------------
async function play(cell, cat, botRem) {
  const g = gen, mover = s[E.TURN];
  history.push({ s: s.slice(), last });
  busy = true; hint = null; clearPreview();
  const log = [], next = s.slice();
  E.place(next, cell, cat, log);
  const el = piece(next[cell], cell);
  el.classList.add('in'); els[cell] = el;
  beep(320, 180, .12);
  last = cell; draw();
  await sleep(170); if (g !== gen) return;
  log.forEach((b, k) => {
    const e = els[b.from]; els[b.from] = null;
    const r = b.from / 6 | 0, c = b.from % 6;
    if (b.to >= 0) { put(e, b.to / 6 | 0, b.to % 6); els[b.to] = e; }
    else { put(e, 2 * r - (cell / 6 | 0), 2 * c - cell % 6); e.classList.add('gone'); setTimeout(() => e.remove(), 350); }
    beep(E.isCat(b.piece) ? 420 : 620, E.isCat(b.piece) ? 700 : 1100, .11, k * .05);
  });
  s = next; draw();
  await sleep(log.length ? 380 : 120); if (g !== gen) return;

  const kindOfWin = E.winKind(s);
  if (kindOfWin) {
    const cv = 2 + 2 * mover, line = E.LINES.find(l => l.every(i => s[i] === cv));
    over = { winner: mover, kind: kindOfWin, cells: line || [...s.slice(0, 36).keys()].filter(i => s[i] === cv) };
    busy = false; [523, 659, 784, 1047].forEach((f, i) => beep(f, f, .25, i * .12));
    syncPieces(); draw(); save(); return;
  }
  const opts = E.removals(s);
  if (!opts.length) return finish(null);
  if (botRem) return finish(botRem);
  if (opts.length === 1) return finish(opts[0]);
  choice = { opts, i: 0 }; busy = false; draw();
}
async function finish(rem) {
  const g = gen;
  choice = null; busy = true;
  if (rem) {
    draw(); rem.forEach(i => cells[i].classList.add('pick'));
    await sleep(350); if (g !== gen) return;
    E.remove(s, rem);
    rem.forEach((i, k) => { const e = els[i]; els[i] = null; e.classList.add('up'); setTimeout(() => e.remove(), 460); beep(520 + k * 130, 780 + k * 130, .16, k * .07); });
    draw(); await sleep(400); if (g !== gen) return;
  }
  E.endTurn(s);
  if (!seats.includes('human') && history.length >= 300) over = { winner: -1 };
  busy = false; syncPieces(); draw(); save(); step();
}

async function step() { // let a bot move if it is its turn
  if (over || busy || choice || human()) return;
  const g = gen;
  const [m] = await Promise.all([ask(s.slice(), +seats[s[E.TURN]]), sleep(450)]);
  if (g !== gen || over) return;
  play(m.cell, m.cat, m.rem);
}

// ---- controls -------------------------------------------------------------------
function undoOne() { const h = history.pop(); s = h.s; last = h.last; choice = null; over = null; }
function reset() { gen++; busy = false; hint = null; clearPreview(); $('pieces').replaceChildren(); els.fill(null); }
$('undo').onclick = () => {
  if (!history.length) return;
  undoOne();
  while (!human() && history.length) undoOne();
  reset(); syncPieces(); draw(); save(); step();
};
$('new').onclick = () => { s = E.initial(); history = []; choice = null; over = null; last = -1; want = 0; reset(); draw(); save(); step(); };
$('hint').onclick = async () => {
  const g = gen, n = history.length; $('hint').disabled = true; $('status').textContent = 'Asking the net…';
  const m = await ask(s.slice(), LEVELS.length - 1);
  if (g !== gen || n !== history.length || !myTurn()) return;
  hint = m; want = m.cat; draw();
};
$('sound').onclick = () => { sound = !sound; draw(); save(); };
$('showread').onchange = e => { read = e.target.checked; draw(); save(); };
$('confirm').onclick = () => choice && finish(choice.opts[choice.i]);
$('players').addEventListener('click', e => { const b = e.target.closest('.pool button'); if (b) { want = +b.dataset.c; draw(); } });
$('cells').addEventListener('click', e => {
  const i = +(e.target.dataset.i ?? -1); if (i < 0) return;
  if (choice) { // cycle through the sets that contain this piece
    for (let k = 1; k <= choice.opts.length; k++) {
      const j = (choice.i + k) % choice.opts.length;
      if (choice.opts[j].includes(i)) { choice.i = j; break; }
    }
    return draw();
  }
  if (myTurn() && !s[i]) play(i, kind());
});
$('cells').addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.dataset.i) preview(+e.target.dataset.i); });
$('cells').addEventListener('pointerleave', clearPreview);
$('cells').addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) preview(+e.target.dataset.i); });
$('cells').addEventListener('focusout', clearPreview);
$('cells').addEventListener('keydown', e => {
  const d = { ArrowUp: -6, ArrowDown: 6, ArrowLeft: -1, ArrowRight: 1 }[e.key], i = +e.target.dataset.i;
  if (!d) return;
  e.preventDefault();
  if (Math.abs(d) === 1 && (i / 6 | 0) !== ((i + d) / 6 | 0)) return;
  if (cells[i + d]) cells[i + d].focus();
});

$('about').textContent = W.about;
restore(); drawPlayers(); syncPieces(); draw(); step();
}
