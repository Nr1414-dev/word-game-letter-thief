// endless.js — procedural Endless mode for Letter Thief. One job: build a
// solvable round and keep its persistent stats. No DOM here; main.js owns
// the screen. This file only generates rounds and reads/writes the
// 'letter-thief-endless' localStorage record.
//
// Construction is BACKWARDS (reverse): start from the solved state (three
// valid words, middle = target), then apply `par` reverse-steals — each one
// removes a letter from one word and inserts it into another, both results
// still real words. Reading the steps forward is a valid solution, so
// solvability is guaranteed by construction. findHint (steal.js) then
// verifies each candidate independently: a solution within par, no solution
// in par-1 (exact par), and at least one trap — a valid steal off the
// shortest path (from its result, findHint at depth par-1 finds nothing).
// A candidate that fails any check is discarded and generation retries.
//
// Two facts shape the construction. First, the word graph is sparse:
// 25-56% of words have no one-letter neighbour at all, so a random solved
// triple usually admits no reverse step — the middle word is therefore
// built FIRST, as a random walk through the neighbour graph (each step one
// letter inserted or deleted, no word repeated, so no two steps cancel),
// and side words are fitted to that chain backwards from the solved state.
// Second, every reverse step must move a letter through the middle word:
// the win only cares about the middle word, so a side-only step would be
// work the player can skip and would leave a shortcut.
//
// Difficulty rises per round: par = 1 + floor(round/3), capped at 3;
// target words grow from 3-4 letters to 5-6; the hot letter is active
// from round 3 and the alarm bust from round 4.

const ENDLESS_KEY = 'letter-thief-endless';

// Par for a round: 1 for rounds 1-2, 2 for rounds 3-5, 3 from round 6 on.
function endlessPar(round) {
  return Math.min(3, 1 + Math.floor(round / 3));
}

// Target word lengths for a round: 3-4 early, 4-5 mid, 5-6 late.
function endlessTargetLens(round) {
  if (round <= 2) return [3, 4];
  if (round <= 5) return [4, 5];
  return [5, 6];
}

// Words grouped by length, built once from the shipped WORDS list.
let WORDS_BY_LEN = null;
function wordsByLen() {
  if (WORDS_BY_LEN) return WORDS_BY_LEN;
  WORDS_BY_LEN = {};
  for (const w of WORDS) {
    const n = w.length;
    if (!WORDS_BY_LEN[n]) WORDS_BY_LEN[n] = [];
    WORDS_BY_LEN[n].push(w.toUpperCase());
  }
  return WORDS_BY_LEN;
}

// All one-letter neighbours of a word: every word reachable by deleting
// one letter (dir 'lose', the deleted letter) or inserting one letter
// (dir 'gain', the inserted letter), lengths 2..7. The word graph is
// sparse — 25-56% of words have no neighbour at all — so the generator
// walks this graph instead of guessing random triples: a random target
// usually cannot be reached by any reverse step.
function wordNeighbors(w) {
  const out = [];
  for (let p = 0; p < w.length; p++) {
    const d = w.slice(0, p) + w.slice(p + 1);
    if (d.length >= 2 && WORD_SET.has(d.toLowerCase())) out.push({ w: d, letter: w[p], dir: 'lose' });
  }
  for (let q = 0; q <= w.length; q++) {
    for (let c = 0; c < 26; c++) {
      const ch = String.fromCharCode(65 + c);
      const ins = w.slice(0, q) + ch + w.slice(q);
      if (ins.length <= 7 && WORD_SET.has(ins.toLowerCase())) out.push({ w: ins, letter: ch, dir: 'gain' });
    }
  }
  return out;
}

// Side words that make good steal partners: many valid one-letter
// deletions (they can donate a letter and stay real) and many valid
// insertions (they can receive one). Computed once, lazily — scoring the
// whole list is ~500k set lookups. Top 300, lengths 3-6.
let FLEX_SIDES = null;
function flexSides() {
  if (FLEX_SIDES) return FLEX_SIDES;
  const scored = WORDS.map((w) => {
    const u = w.toUpperCase();
    let tot = 0;
    for (let p = 0; p < u.length; p++) {
      if (WORD_SET.has((u.slice(0, p) + u.slice(p + 1)).toLowerCase())) tot++;
    }
    for (let q = 0; q <= u.length; q++) {
      for (let c = 0; c < 26; c++) {
        const ch = String.fromCharCode(65 + c);
        if (WORD_SET.has((u.slice(0, q) + ch + u.slice(q)).toLowerCase())) tot++;
      }
    }
    return { w: u, tot };
  }).filter((s) => s.w.length >= 3 && s.w.length <= 6).sort((a, b) => b.tot - a.tot);
  FLEX_SIDES = scored.slice(0, 300).map((s) => s.w);
  return FLEX_SIDES;
}

// Random-walk the middle word `par` steps through the neighbour graph:
// chain[0] is the start middle word, chain[par] is the target. No word
// repeats (a repeat would cancel two steps and leave a shortcut), all
// chain words are 3-6 letters, and the target length must be in
// `targetLens`. Returns the chain, or null when the walk dead-ends.
function walkMiddleChain(par, startLen, targetLens, rng) {
  const pool = wordsByLen()[startLen] || [];
  if (pool.length === 0) return null;
  let m = pool[Math.floor(rng() * pool.length)];
  const chain = [m];
  const seen = new Set([m]);
  for (let i = 0; i < par; i++) {
    const nbs = wordNeighbors(m).filter((nb) => !seen.has(nb.w) && nb.w.length >= 3 && nb.w.length <= 6);
    if (nbs.length === 0) return null;
    const nb = nbs[Math.floor(rng() * nbs.length)];
    chain.push(nb.w);
    seen.add(nb.w);
    m = nb.w;
  }
  if (targetLens.indexOf(chain[par].length) < 0) return null;
  return chain;
}

// Fit side words to a middle chain, working BACKWARDS from the solved
// state (middle = target). Each backward step moves one letter between
// the middle word and a side word: when the middle gains the letter going
// backwards, a side word must lose it and stay real; when the middle loses
// it, a side word must gain it and stay real. Tries random side-word
// pairs from the flexible pool (up to `tries` pairs). Returns
// { start, target } — the start triple and the target — or null.
function fitSides(chain, rng, tries) {
  const par = chain.length - 1;
  const flex = flexSides();
  for (let t = 0; t < (tries || 100); t++) {
    const a = flex[Math.floor(rng() * flex.length)];
    const b = flex[Math.floor(rng() * flex.length)];
    if (a === b) continue;
    const sides = [a, b];
    let ok = true;
    for (let i = par; i >= 1; i--) {
      const from = chain[i], to = chain[i - 1];
      let L, dir;
      if (to.length === from.length + 1) { // middle gains a letter backwards
        dir = 'gain';
        for (let p = 0; p < to.length; p++) {
          if (to.slice(0, p) + to.slice(p + 1) === from) { L = to[p]; break; }
        }
      } else { // middle loses a letter backwards
        dir = 'lose';
        for (let p = 0; p < from.length; p++) {
          if (from.slice(0, p) + from.slice(p + 1) === to) { L = from[p]; break; }
        }
      }
      const opts = [];
      for (let s = 0; s < 2; s++) {
        const S = sides[s];
        if (dir === 'gain') {
          for (let p = 0; p < S.length; p++) {
            if (S[p] !== L) continue;
            const after = S.slice(0, p) + S.slice(p + 1);
            if (after.length >= 2 && WORD_SET.has(after.toLowerCase())) opts.push([s, after]);
          }
        } else {
          for (let q = 0; q <= S.length; q++) {
            const after = S.slice(0, q) + L + S.slice(q);
            if (after.length <= 7 && WORD_SET.has(after.toLowerCase())) opts.push([s, after]);
          }
        }
      }
      if (opts.length === 0) { ok = false; break; }
      const pick = opts[Math.floor(rng() * opts.length)];
      sides[pick[0]] = pick[1];
    }
    if (!ok) continue;
    const start = [sides[0], chain[0], sides[1]];
    const target = chain[par];
    if (start[0] === start[1] || start[1] === start[2] || start[0] === start[2]) continue;
    if (start[0] === target || start[2] === target || start[1] === target) continue;
    return { start, target };
  }
  return null;
}

// True when some valid steal from this state is NOT on a shortest path:
// it does not win at once, and from its result no solution exists within
// par-1 moves (findHint depth par-1 returns null).
function hasTrap(words, target, par) {
  for (let d = 0; d < 3; d++) {
    for (let li = 0; li < words[d].length; li++) {
      for (let r = 0; r < 3; r++) {
        if (r === d) continue;
        for (let pos = 0; pos <= words[r].length; pos++) {
          const v = validateSteal(words, d, li, r, pos);
          if (!v.ok) continue;
          if (v.after[1] === target) continue; // a winning steal is no trap
          if (findHint(v.after, target, par - 1) === null) return true;
        }
      }
    }
  }
  return false;
}

// Build one endless round. `rng` is a () => [0,1) function (Math.random
// in the game, a seeded one in tests). Returns
// { round, start, target, par, hot, bust, attempts }.
function generateEndlessRound(round, rng) {
  rng = rng || Math.random;
  const par = endlessPar(round);
  const hot = round >= 3;
  const bust = round >= 4;
  const targetLens = endlessTargetLens(round);
  const startLens = round <= 2 ? [3, 4] : [4, 5];
  // Pass 1: exact par + trap. Pass 2: solvable in par + trap (par may be
  // shorter than the constructed path when a shortcut exists).
  for (let pass = 0; pass < 2; pass++) {
    for (let attempt = 1; attempt <= 300; attempt++) {
      const startLen = startLens[Math.floor(rng() * startLens.length)];
      const chain = walkMiddleChain(par, startLen, targetLens, rng);
      if (!chain) continue;
      const fitted = fitSides(chain, rng, 100);
      if (!fitted) continue;
      const words = fitted.start;
      const target = fitted.target;
      if (pass === 0 && par > 1 && findHint(words, target, par - 1) !== null) continue;
      if (findHint(words, target, par) === null) continue;
      if (!hasTrap(words, target, par)) continue;
      return { round, start: words, target, par, hot, bust, attempts: attempt + pass * 300 };
    }
  }
  // Last resort (never reached in testing): a known-good tutorial round,
  // so the game never hard-fails to produce a round.
  return { round, start: ['PLANT', 'ART', 'ONE'], target: 'TART', par: 1, hot, bust, attempts: 601 };
}

// Persistent endless stats: { totalScore, bestChain, bestRound }.
function newEndlessRecord() {
  return { totalScore: 0, bestChain: 0, bestRound: 0 };
}
function loadEndless() {
  try {
    const raw = localStorage.getItem(ENDLESS_KEY);
    if (!raw) return newEndlessRecord();
    const rec = JSON.parse(raw);
    return {
      totalScore: rec.totalScore | 0,
      bestChain: rec.bestChain | 0,
      bestRound: rec.bestRound | 0,
    };
  } catch { return newEndlessRecord(); }
}
function saveEndless(rec) {
  try { localStorage.setItem(ENDLESS_KEY, JSON.stringify(rec)); } catch { /* offline-safe */ }
}
