// main.js — boot, state, level flow, scoring and sounds for Letter Thief.
// The state S is one plain object; every move snapshots it for Undo.
// Exposes window.LetterThief = { WORDS, LEVELS, validateSteal, state }
// plus the tap handlers input.js calls, for tests and screenshots.

const S = {
  levelIdx: 0,
  words: [],
  movesUsed: 0,
  alarm: 0,
  hot: null,          // letter hot for the NEXT move (L5+ only)
  chain: 0,
  bestChain: 0,
  history: [],        // snapshots for Undo
  hintUsed: false,
  hint: null,         // { donorIdx, letterIdx, recvIdx, slotPos } to highlight
  selected: null,     // { wordIdx, letterIdx, ch }
  preview: null,      // { donorIdx, letterIdx, recvIdx, slotPos, donorWord, recvWord, target }
  feedback: '',
  feedbackKind: '',
  phase: 'play',      // play | won | busted
  bustReason: '',
  winInfo: null,
  stars: {},          // levelIdx -> stars earned (localStorage)
  scores: {},         // levelIdx -> best score earned (localStorage)
  mode: 'campaign',   // campaign | endless
  endlessLevel: null, // the generated round in endless mode { round, start, target, par, hot, bust }
  endlessStats: null, // { totalScore, bestChain, bestRound } (localStorage)
  muted: false,
};

function loadStars() {
  try {
    S.stars = JSON.parse(localStorage.getItem('letter-thief-stars') || '{}');
  } catch { S.stars = {}; }
}
function saveStars() {
  try { localStorage.setItem('letter-thief-stars', JSON.stringify(S.stars)); } catch { /* offline-safe */ }
}
function loadScores() {
  try {
    S.scores = JSON.parse(localStorage.getItem('letter-thief-scores') || '{}');
  } catch { S.scores = {}; }
}
function saveScores() {
  try { localStorage.setItem('letter-thief-scores', JSON.stringify(S.scores)); } catch { /* offline-safe */ }
}

// The level the board is playing right now: the campaign level, or the
// generated endless round. Every render / rules lookup goes through here.
function curLevel() {
  return S.mode === 'endless' ? S.endlessLevel : LEVELS[S.levelIdx];
}

function snapshot() {
  return {
    words: S.words.slice(), movesUsed: S.movesUsed, alarm: S.alarm,
    hot: S.hot, chain: S.chain, bestChain: S.bestChain,
  };
}
// v2 (P3-LITE): Undo rewinds the BOARD but never refunds the Alarm.
// The snapshot's alarm is discarded and the live alarm kept, so a
// dead-end commit stays paid for even after the player rewinds past it.
function restore(snap) {
  const alarmKept = S.alarm;
  S.words = snap.words.slice();
  S.movesUsed = snap.movesUsed;
  S.alarm = alarmKept;
  S.hot = snap.hot;
  S.chain = snap.chain;
  S.bestChain = snap.bestChain;
}

function startLevel(i) {
  const lvl = LEVELS[i];
  S.mode = 'campaign';
  S.endlessLevel = null;
  S.levelIdx = i;
  S.words = lvl.start.slice();
  S.movesUsed = 0;
  S.alarm = 0;
  S.hot = null;
  S.chain = 0;
  S.bestChain = 0;
  S.history = [];
  S.hintUsed = false;
  S.hint = null;
  S.selected = null;
  S.preview = null;
  S.phase = 'play';
  S.bustReason = '';
  S.winInfo = null;
  S.feedback = 'Steal a letter, keep both words real — make the middle word ' + lvl.target + '.';
  S.feedbackKind = 'info';
  closeOverlays();
  render(S);
}

// Start endless round `round` (1-based). With keep=true the already
// generated round is replayed (REPLAY / retry after a bust); otherwise a
// fresh round is generated. Campaign progress is untouched.
function startEndlessRound(round, keep) {
  S.mode = 'endless';
  if (!keep || !S.endlessLevel || S.endlessLevel.round !== round) {
    S.endlessLevel = generateEndlessRound(round, Math.random);
  }
  const lvl = S.endlessLevel;
  S.words = lvl.start.slice();
  S.movesUsed = 0;
  S.alarm = 0;
  S.hot = null;
  S.chain = 0;
  S.bestChain = 0;
  S.history = [];
  S.hintUsed = false;
  S.hint = null;
  S.selected = null;
  S.preview = null;
  S.phase = 'play';
  S.bustReason = '';
  S.winInfo = null;
  S.feedback = 'Endless round ' + lvl.round + ' — make the middle word ' + lvl.target + '.';
  S.feedbackKind = 'info';
  closeOverlays();
  render(S);
}

function tapLetter(w, i) {
  if (S.phase !== 'play') return;
  S.hint = null;
  if (S.preview) { S.preview = null; S.feedback = ''; S.feedbackKind = ''; }
  if (S.selected && S.selected.wordIdx === w && S.selected.letterIdx === i) {
    S.selected = null;
  } else {
    S.selected = { wordIdx: w, letterIdx: i, ch: S.words[w][i] };
    S.feedback = 'Stealing "' + S.words[w][i] + '" — tap a + slot in another word.';
    S.feedbackKind = 'info';
  }
  blip(660);
  render(S);
}

function tapSlot(w, pos) {
  if (S.phase !== 'play' || !S.selected) return;
  const sel = S.selected;
  if (w === sel.wordIdx) { S.selected = null; S.preview = null; render(S); return; }
  // Same slot twice = commit.
  if (S.preview && S.preview.recvIdx === w && S.preview.slotPos === pos) {
    commitSteal();
    return;
  }
  const v = validateSteal(S.words, sel.wordIdx, sel.letterIdx, w, pos);
  if (!v.ok) {
    // Invalid preview: red flash + exact reason, letter snaps back, no move.
    S.feedback = v.reason;
    S.feedbackKind = 'bad';
    S.selected = null;
    S.preview = null;
    blip(140, 'bad');
    render(S);
    return;
  }
  S.preview = {
    donorIdx: sel.wordIdx, letterIdx: sel.letterIdx, recvIdx: w, slotPos: pos,
    donorWord: v.donorWord, recvWord: v.recvWord, target: v.after[1] === curLevel().target,
    donorBefore: S.words[sel.wordIdx], recvBefore: S.words[w],
  };
  // v2 (P3-LITE): the preview shows both resulting words and NOTHING else —
  // no "Clean getaway!", no star hint, no win/lose verdict of any kind.
  // The player must judge the words themselves; the verdict comes only
  // after the commit. (S.preview.target is kept for the commit path, but
  // it is never shown here.)
  S.feedback = 'Tap the same slot again to commit — no verdict until you commit.';
  S.feedbackKind = 'info';
  blip(520);
  render(S);
}

// Commit one steal. Shared by tapSlot's double-tap and by debugCommit
// (?shot= staging), so a staged commit follows exactly the same rules as
// a played one — including the dead-end Alarm. Returns false when invalid.
function doCommit(p) {
  S.history.push(snapshot());
  const lvl = curLevel();
  const res = applySteal(
    { words: S.words, movesUsed: S.movesUsed, alarm: S.alarm, hot: S.hot, chain: S.chain, bestChain: S.bestChain },
    lvl, p.donorIdx, p.letterIdx, p.recvIdx, p.slotPos);
  if (!res.valid) { S.history.pop(); return false; }
  S.words = res.state.words;
  S.movesUsed = res.state.movesUsed;
  S.alarm = res.state.alarm;
  S.hot = res.state.hot;
  S.chain = res.state.chain;
  S.bestChain = res.state.bestChain;
  S.selected = null;
  S.preview = null;
  if (res.won) {
    const stars = starsFor(lvl, S.movesUsed, S.hintUsed);
    const score = scoreFor(stars, S.bestChain);
    S.winInfo = { stars, movesUsed: S.movesUsed, par: lvl.par, bestChain: S.bestChain, score };
    if (S.mode === 'endless') {
      S.endlessStats.totalScore += score;
      S.endlessStats.bestChain = Math.max(S.endlessStats.bestChain, S.bestChain);
      S.endlessStats.bestRound = Math.max(S.endlessStats.bestRound, S.endlessLevel.round);
      saveEndless(S.endlessStats);
    } else {
      S.stars[S.levelIdx] = Math.max(S.stars[S.levelIdx] || 0, stars);
      saveStars();
      S.scores[S.levelIdx] = Math.max(S.scores[S.levelIdx] || 0, score);
      saveScores();
    }
    S.phase = 'won';
    S.feedback = 'VAULT CRACKED! Clean getaway — ' + lvl.target + ' is yours.';
    S.feedbackKind = 'good';
    blip(880, 'win');
  } else if (res.outOfMoves) {
    S.phase = 'busted';
    S.bustReason = 'moves';
    S.feedback = 'Out of moves — busted!';
    S.feedbackKind = 'bad';
    blip(120, 'bad');
  } else {
    // P3-LITE: the solver judges the commit. A DEAD-END — no way left to
    // the getaway word within the paid moves left — raises the Alarm by 1.
    // A move that still leaves a path open costs NO Alarm, even when it is
    // not the target yet: progress (including the first Hot Letter step)
    // is never punished. Invalid steals never reach this code — the
    // preview rejects them with a shake and no Alarm.
    const movesLeft = res.moveLimit - S.movesUsed;
    const dead = isDeadEnd(S.words, lvl.target, S.movesUsed, S.hot, !!lvl.hot, res.moveLimit, WORD_SET);
    if (dead) {
      S.alarm += 1;
      if (lvl.bust && S.alarm >= CONFIG.alarmMax) {
        S.phase = 'busted';
        S.bustReason = 'alarm';
        S.feedback = 'BUSTED! Alarm ' + S.alarm + '/' + CONFIG.alarmMax +
          ' — three dead ends woke the guards.';
        S.feedbackKind = 'bad';
        blip(120, 'bad');
      } else {
        S.feedback = 'DEAD END — Alarm +' + 1 + ' (now ' + S.alarm + '/' + CONFIG.alarmMax +
          '). No way to ' + lvl.target + ' from here with ' +
          movesLeft + (movesLeft === 1 ? ' move' : ' moves') + ' left.';
        S.feedbackKind = 'warn';
        blip(140, 'bad');
      }
    } else {
      S.feedback = (res.free ? 'HOT re-steal — FREE! ' : '') +
        'STEAL STANDS. Moves ' + S.movesUsed + '/' + lvl.par + '.';
      S.feedbackKind = res.free ? 'good' : 'info';
      blip(res.free ? 760 : 600);
    }
  }
  render(S);
  return true;
}

function commitSteal() {
  const p = S.preview;
  if (!p) return;
  if (doCommit(p)) flyLetter(p);
  else { S.preview = null; render(S); }
}

// Direct apply used only by ?shot= staging (deterministic, no animation).
// Same rules as a played commit: history is pushed (so staging can undo),
// and a dead-end staged commit raises the Alarm for real.
function debugCommit(donorIdx, letterIdx, recvIdx, slotPos) {
  return doCommit({ donorIdx, letterIdx, recvIdx, slotPos });
}

function undo() {
  if (S.history.length === 0) return;
  restore(S.history.pop());
  S.selected = null;
  S.preview = null;
  S.phase = 'play';
  S.feedback = 'Undone — board rewound, but the Alarm stays.';
  S.feedbackKind = 'info';
  blip(440);
  render(S);
}

function hint() {
  if (S.phase !== 'play') return;
  const lvl = curLevel();
  // v2.1: budget-aware hint (deadend.js hintMove). The old findHint(depth 6)
  // ignored the paid-move budget: from a dead-end board it suggested a
  // first step whose path could never be paid for (bug #8's neighbour —
  // e.g. Endless round 6 after two dead ends, it pointed at T EVENT->HEART
  // although NEVER was already unreachable in the 2 moves left). A hint
  // must be a move that can actually still win; otherwise: no hint.
  const limit = lvl.par + (lvl.bust ? 0 : CONFIG.slackEarly);
  const h = hintMove(S.words, lvl.target, S.movesUsed, S.hot, !!lvl.hot, limit, WORD_SET);
  if (!h) {
    S.feedback = 'No hint — no short path from here. Undo and try another steal.';
    S.feedbackKind = 'bad';
  } else {
    S.hint = h;
    S.hintUsed = true;
    S.feedback = 'Hint: steal "' + h.ch + '" from ' + S.words[h.donorIdx] +
      ' into ' + S.words[h.recvIdx] + ' (slot ' + (h.slotPos + 1) + '). Hints cap this level at 1 star.';
    S.feedbackKind = 'info';
  }
  blip(520);
  render(S);
}

function cancel() {
  S.selected = null;
  S.preview = null;
  S.feedback = '';
  S.feedbackKind = '';
  render(S);
}

function restartLevel() {
  if (S.mode === 'endless') startEndlessRound(S.endlessLevel.round, true);
  else startLevel(S.levelIdx);
}

function nextLevel() {
  if (S.mode === 'endless') { startEndlessRound(S.endlessLevel.round + 1); return; }
  if (S.levelIdx < LEVELS.length - 1) startLevel(S.levelIdx + 1);
  else openTotal();
}

function toggleMute() {
  S.muted = !S.muted;
  render(S);
}

// Tiny synthesized WebAudio blips — no audio files, no network.
let audioCtx = null;
function blip(freq, kind) {
  if (S.muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = kind === 'bad' ? 'sawtooth' : 'sine';
    o.frequency.value = freq || 600;
    g.gain.setValueAtTime(0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (kind === 'win' ? 0.5 : 0.15));
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + (kind === 'win' ? 0.5 : 0.15));
  } catch { /* audio is a bonus, never a blocker */ }
}

// A red-orange letter flies from donor to receiver on commit.
function flyLetter(p) {
  const stage = document.getElementById('stage');
  const from = document.querySelector('.tile.lifted') || document.querySelector('.tile');
  const fly = document.createElement('div');
  fly.className = 'fly';
  fly.textContent = S.words[p.recvIdx][p.slotPos] || '';
  fly.textContent = p.recvWord[p.slotPos];
  stage.appendChild(fly);
  const cards = document.getElementById('cards').getBoundingClientRect();
  const stageBox = stage.getBoundingClientRect();
  fly.style.left = (cards.left - stageBox.left + cards.width * (0.2 + 0.25 * p.donorIdx)) + 'px';
  fly.style.top = (cards.top - stageBox.top + 90) + 'px';
  requestAnimationFrame(() => {
    fly.style.left = (cards.left - stageBox.left + cards.width * (0.2 + 0.25 * p.recvIdx)) + 'px';
    fly.style.top = (cards.top - stageBox.top + 60) + 'px';
  });
  setTimeout(() => fly.remove(), CONFIG.flyMs + 120);
  void from;
}

window.LetterThief = {
  WORDS, LEVELS, validateSteal, state: S,
  startLevel, startEndlessRound, curLevel, tapLetter, tapSlot, undo, hint, cancel, restartLevel,
  nextLevel, toggleMute, debugCommit,
};

loadStars();
loadScores();
S.endlessStats = loadEndless();
bindInput();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  startLevel(0);
  closeOverlays();
  stageShot(shot);
} else {
  startLevel(0);
  openTitle();
}
