// steal.js — the pure rules of Letter Thief. No DOM, no state object:
// every function takes plain words and returns plain values, so the logic
// test can drive it with node and no browser.
//
// A steal: remove ONE letter from a donor word, insert it into a receiver
// word at a chosen slot. Both resulting words must be real words (in
// WORD_SET). The middle word (slot 1) is the getaway target.
//
// Costs (v2, P3-LITE): a steal normally costs 1 paid move. There is NO
// vowel alarm any more — stealing a vowel is just a steal. The ONLY thing
// that raises the Alarm is committing a DEAD-END steal (see deadend.js):
// a valid steal after which the getaway word can no longer be reached
// within the paid moves left. That check lives in main.js, not here,
// because it needs the solver. The letter just stolen is HOT (L5+ levels
// only): stealing that same letter again on the very next move costs 0
// moves. After the next steal (hot or not) the hot letter becomes the
// letter just stolen. Undo restores the snapshot, hot state included —
// but NOT the Alarm (main.js keeps it; see restore()/undo() there).

function isVowel(ch) {
  return CONFIG.vowels.indexOf(ch) >= 0;
}

function removeAt(word, idx) {
  return word.slice(0, idx) + word.slice(idx + 1);
}

function insertAt(word, pos, ch) {
  return word.slice(0, pos) + ch + word.slice(pos);
}

// Validate one steal. Returns { ok, donorWord, recvWord, reason, target }.
// reason is the exact verdict line the game shows; target is true only
// when the steal makes the middle card the getaway word.
function validateSteal(words, donorIdx, letterIdx, recvIdx, slotPos) {
  const ch = words[donorIdx][letterIdx];
  const donorWord = removeAt(words[donorIdx], letterIdx);
  const recvWord = insertAt(words[recvIdx], slotPos, ch);
  if (!WORD_SET.has(donorWord.toLowerCase())) {
    return { ok: false, donorWord, recvWord, reason: '"' + donorWord + '" isn\'t a word', target: false, ch };
  }
  if (!WORD_SET.has(recvWord.toLowerCase())) {
    return { ok: false, donorWord, recvWord, reason: '"' + recvWord + '" isn\'t a word', target: false, ch };
  }
  const after = words.slice();
  after[donorIdx] = donorWord;
  after[recvIdx] = recvWord;
  return { ok: true, donorWord, recvWord, reason: '', target: false, ch, after };
}

// Apply a validated steal to a state snapshot and return the new state.
// state: { words, movesUsed, alarm, hot, chain, bestChain }.
// hot is the letter that is hot for THIS move (null when none), and the
// level decides whether hot rules apply at all (level.hot).
// Returns { state, free, won, outOfMoves, moveLimit } — free = hot
// re-steal (0 cost). The alarm is NOT touched here: only a dead-end commit
// raises it, and that verdict comes from the solver in main.js.
function applySteal(state, level, donorIdx, letterIdx, recvIdx, slotPos) {
  const v = validateSteal(state.words, donorIdx, letterIdx, recvIdx, slotPos);
  if (!v.ok) return { state, valid: false, reason: v.reason };
  const free = level.hot && state.hot !== null && state.hot === v.ch;
  const movesUsed = state.movesUsed + (free ? 0 : 1);
  const chain = state.chain + 1;
  const next = {
    words: v.after,
    movesUsed,
    alarm: state.alarm,
    hot: level.hot ? v.ch : null,
    chain,
    bestChain: Math.max(state.bestChain, chain),
  };
  const won = next.words[1] === level.target;
  const moveLimit = level.par + (level.bust ? 0 : CONFIG.slackEarly);
  const outOfMoves = !won && movesUsed >= moveLimit;
  return { state: next, valid: true, free, won, outOfMoves, moveLimit };
}

// Stars for a finished level: 3 in par, 2 in par+1, else 1; any hint caps 1.
function starsFor(level, movesUsed, hintUsed) {
  if (hintUsed) return 1;
  if (movesUsed <= level.par) return 3;
  if (movesUsed <= level.par + 1) return 2;
  return 1;
}

function scoreFor(stars, bestChain) {
  return CONFIG.scorePerStar * stars + CONFIG.scorePerChain * bestChain;
}

// Hint: breadth-first search from the current words for the shortest
// sequence of valid steals that makes the middle word the target.
// Returns the first move { donorIdx, letterIdx, recvIdx, slotPos, ch }
// or null when no solution exists within the depth cap.
function findHint(words, target, maxDepth) {
  const key = (ws) => ws.join('|');
  const seen = new Set([key(words)]);
  const queue = [{ words: words.slice(), path: [] }];
  while (queue.length > 0) {
    const node = queue.shift();
    if (node.path.length >= maxDepth) continue;
    for (let d = 0; d < 3; d++) {
      for (let li = 0; li < node.words[d].length; li++) {
        for (let r = 0; r < 3; r++) {
          if (r === d) continue;
          for (let pos = 0; pos <= node.words[r].length; pos++) {
            const v = validateSteal(node.words, d, li, r, pos);
            if (!v.ok) continue;
            const step = { donorIdx: d, letterIdx: li, recvIdx: r, slotPos: pos, ch: v.ch };
            if (v.after[1] === target) return node.path.length === 0 ? step : node.path[0];
            const k = key(v.after);
            if (!seen.has(k)) {
              seen.add(k);
              queue.push({ words: v.after, path: node.path.concat([step]) });
            }
          }
        }
      }
    }
  }
  return null;
}
