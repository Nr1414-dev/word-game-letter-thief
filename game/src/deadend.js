// deadend.js — dead-end detection for Letter Thief v2 (P3-LITE).
// One job: answer "from this board, can the getaway word still be reached
// within the paid moves left?" A committed steal is a DEAD-END exactly when
// the answer is no. "Not the target yet" is NOT a dead-end — progress moves
// (including the first step of a Hot Letter chain) are reachable by
// definition, so they are never punished.
//
// v2 rules (no vowel alarm any more): Alarm comes ONLY from a dead-end
// commit. A steal costs 1 paid move, except stealing the HOT letter again
// on the very next move, which costs 0. The letter just stolen becomes HOT
// (on hot levels). The solver therefore tracks only (words, hot, paid moves
// used); Alarm never appears on a winning path, so it cannot affect
// reachability and is deliberately NOT part of the state.
//
// Method: breadth-first search over the state graph from the given board.
// A state is (three words, hot letter, paid moves used). Free hot moves
// cost 0, so the search cannot be depth-limited by paid moves alone — a
// visited set on the full state key is what keeps it finite (a free move
// that returns to an already-seen state is skipped). First win found ends
// the search immediately.
//
// Pure functions: the word list is passed in (browser: the global WORD_SET;
// Node tests: an explicit Set). No DOM, no game state, no imports.

function deRemoveAt(word, idx) {
  return word.slice(0, idx) + word.slice(idx + 1);
}

function deInsertAt(word, pos, ch) {
  return word.slice(0, pos) + ch + word.slice(pos);
}

// Every valid steal from a 3-word board: remove one letter from a donor,
// insert it into a receiver, both results real words. Moves that lead to
// the same three resulting words are one move for reachability purposes,
// so they are collapsed. Each move: { ch, donorWord, recvWord, after }.
function deadendMoves(words, wordSet) {
  const out = [];
  const seen = new Set();
  for (let d = 0; d < 3; d++) {
    for (let li = 0; li < words[d].length; li++) {
      const ch = words[d][li];
      const donorWord = deRemoveAt(words[d], li);
      if (!wordSet.has(donorWord.toLowerCase())) continue;
      for (let r = 0; r < 3; r++) {
        if (r === d) continue;
        for (let pos = 0; pos <= words[r].length; pos++) {
          const recvWord = deInsertAt(words[r], pos, ch);
          if (!wordSet.has(recvWord.toLowerCase())) continue;
          const after = words.slice();
          after[d] = donorWord;
          after[r] = recvWord;
          const key = after.join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ ch, donorWord, recvWord, after });
        }
      }
    }
  }
  return out;
}

function deStateKey(words, hot, movesUsed) {
  return words.join('|') + '#' + (hot || '-') + '#' + movesUsed;
}

// True iff the target (middle word) can be reached from this board within
// the paid-move budget. `hot` is the letter hot for the next move (null
// when none); `hotOn` is whether hot rules apply on this level at all;
// `limit` is the paid-move cap (par, or par + slack on early levels).
function isReachable(words, target, movesUsed, hot, hotOn, limit, wordSet) {
  if (words[1] === target) return true;
  if (movesUsed >= limit) return false;
  const seen = new Set([deStateKey(words, hot, movesUsed)]);
  const queue = [{ words: words.slice(), hot, movesUsed }];
  let head = 0;
  while (head < queue.length) {
    const st = queue[head++];
    for (const m of deadendMoves(st.words, wordSet)) {
      const free = hotOn && st.hot !== null && st.hot === m.ch;
      const nextUsed = st.movesUsed + (free ? 0 : 1);
      if (m.after[1] === target) return true;
      if (nextUsed >= limit) continue;
      const nextHot = hotOn ? m.ch : null;
      const key = deStateKey(m.after, nextHot, nextUsed);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ words: m.after, hot: nextHot, movesUsed: nextUsed });
    }
  }
  return false;
}

// True iff committing the board `words` (just after a steal) is a dead-end:
// the target is already there (a win) is never a dead-end; otherwise the
// target must be unreachable within the paid moves left.
function isDeadEnd(words, target, movesUsed, hot, hotOn, limit, wordSet) {
  if (words[1] === target) return false;
  return !isReachable(words, target, movesUsed, hot, hotOn, limit, wordSet);
}

// First move of a shortest path to the target that fits the PAID-move
// budget (movesUsed .. limit), or null when no such path exists. This is
// the budget-aware hint: unlike a plain depth-limited search, a path that
// needs more paid moves than remain — e.g. from a board that is already a
// dead end, where a longer steal sequence exists but cannot be paid for —
// correctly yields NO hint instead of pointing the player down a doomed
// road. Enumerates moves with donor/letter/receiver/slot indices (the
// collapsed deadendMoves cannot, so this walks validateSteal's shape
// directly against wordSet). A winning steal at exactly the limit counts:
// the game checks the win before out-of-moves, and so does this search.
function hintMove(words, target, movesUsed, hot, hotOn, limit, wordSet) {
  if (words[1] === target) return null;
  if (movesUsed >= limit) return null;
  const start = { words: words.slice(), hot, movesUsed, first: null };
  const seen = new Set([deStateKey(words, hot, movesUsed)]);
  const queue = [start];
  let head = 0;
  while (head < queue.length) {
    const st = queue[head++];
    for (let d = 0; d < 3; d++) {
      for (let li = 0; li < st.words[d].length; li++) {
        const ch = st.words[d][li];
        const donorWord = deRemoveAt(st.words[d], li);
        if (!wordSet.has(donorWord.toLowerCase())) continue;
        for (let r = 0; r < 3; r++) {
          if (r === d) continue;
          for (let pos = 0; pos <= st.words[r].length; pos++) {
            const recvWord = deInsertAt(st.words[r], pos, ch);
            if (!wordSet.has(recvWord.toLowerCase())) continue;
            const after = st.words.slice();
            after[d] = donorWord;
            after[r] = recvWord;
            const step = { donorIdx: d, letterIdx: li, recvIdx: r, slotPos: pos, ch };
            const first = st.first || step;
            const free = hotOn && st.hot !== null && st.hot === ch;
            const nextUsed = st.movesUsed + (free ? 0 : 1);
            if (after[1] === target) return first;
            if (nextUsed >= limit) continue;
            const nextHot = hotOn ? ch : null;
            const key = deStateKey(after, nextHot, nextUsed);
            if (seen.has(key)) continue;
            seen.add(key);
            queue.push({ words: after, hot: nextHot, movesUsed: nextUsed, first });
          }
        }
      }
    }
  }
  return null;
}

// Browser classic-script export: also expose to Node tests when loaded
// with require (the guard is false in the browser, where `module` is
// undefined, so nothing changes there).
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { deadendMoves, isReachable, isDeadEnd, hintMove };
}
