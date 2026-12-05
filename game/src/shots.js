// shots.js — deterministic staging for ?shot= screenshots.
// Each scene sets the game to an exact, readable state and then sets
// window.__shotReady = true so the screenshot tool knows it is done.
//   title   : title screen over the L1 board (the cover shot)
//   start   : L1 tutorial (PLANT / ART / ONE, T pulsing, How-to visible)
//   howto   : How-to panel open over L5 (rules, controls, why original)
//   endless : Endless round 6, seeded — Alarm 2/3 staged with TWO REAL
//             dead-end commits (never fabricated): commit a dead-end steal
//             (Alarm 1), UNDO (board rewinds, Alarm stays — the v2 rule),
//             commit a second dead-end steal (Alarm 2), then stage the
//             ghost preview of a third move. HUD shows ALARM 2/3 + MOVES.
//   steal   : L5 mid-heist — first steal done, HOT letter C, ghost preview
//             of the free re-steal + a letter frozen on the target slot
//   win     : L10 vault-open win screen with 3 stars
// URL form: ?shot=title|start|howto|endless|steal|win&seed=N (seed is
// accepted and ignored — the scenes are fully deterministic; the endless
// scene uses its own fixed seed below, not the URL seed).

// mulberry32 — tiny seeded RNG (staging only). generateEndlessRound takes
// any () => [0,1) rng; a fixed seed makes the endless shot byte-stable.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// First valid NON-winning steal from these words, in fixed scan order
// (donor, letter, receiver, slot). Deterministic, so a staged scene is
// the same every run. Returns { donorIdx, letterIdx, recvIdx, slotPos }
// or null when every valid steal wins at once.
function pickNonWinningSteal(words, target) {
  for (let d = 0; d < 3; d++) {
    for (let li = 0; li < words[d].length; li++) {
      for (let r = 0; r < 3; r++) {
        if (r === d) continue;
        for (let pos = 0; pos <= words[r].length; pos++) {
          const v = validateSteal(words, d, li, r, pos);
          if (!v.ok) continue;
          if (v.after[1] === target) continue;
          return { donorIdx: d, letterIdx: li, recvIdx: r, slotPos: pos };
        }
      }
    }
  }
  return null;
}

// First valid steal from these words that the solver calls a DEAD-END
// (a real wrong commit: no way to the target within the moves left).
// `except` skips one move (so the second dead-end differs from the first).
// Returns the move or null when no dead-end first move exists.
function pickDeadEndSteal(words, target, except) {
  const lvl = window.LetterThief.curLevel();
  const limit = lvl.par + (lvl.bust ? 0 : CONFIG.slackEarly);
  for (let d = 0; d < 3; d++) {
    for (let li = 0; li < words[d].length; li++) {
      for (let r = 0; r < 3; r++) {
        if (r === d) continue;
        for (let pos = 0; pos <= words[r].length; pos++) {
          if (except && except.donorIdx === d && except.letterIdx === li &&
              except.recvIdx === r && except.slotPos === pos) continue;
          const v = validateSteal(words, d, li, r, pos);
          if (!v.ok) continue;
          if (v.after[1] === target) continue;
          const free = lvl.hot && window.LetterThief.state.hot !== null &&
            window.LetterThief.state.hot === v.ch;
          const used = window.LetterThief.state.movesUsed + (free ? 0 : 1);
          if (isDeadEnd(v.after, target, used, v.ch, !!lvl.hot, limit, WORD_SET)) {
            return { donorIdx: d, letterIdx: li, recvIdx: r, slotPos: pos };
          }
        }
      }
    }
  }
  return null;
}

function stageShot(kind) {
  const LT = window.LetterThief;
  const S = LT.state;
  if (kind === 'title') {
    LT.startLevel(0);
    closeOverlays();
    openTitle();
  } else if (kind === 'start') {
    // L1 tutorial board on its own (T pulsing) — the How-to panel lives
    // in the howto shot, so the four screenshots are four distinct scenes.
    LT.startLevel(0);
    closeOverlays();
  } else if (kind === 'howto') {
    LT.startLevel(4);
    openHowto();
  } else if (kind === 'endless') {
    // Endless round 6, seeded: TOE / EVEN / HEART -> NEVER, par 3, hot + bust.
    // Two DISTINCT dead-end first moves (verified by the solver in the
    // v2 build log): R HEART->TOE (TORE/EVEN/HEAT) and T HEART->EVEN
    // (TOE/EVENT/HEAR). Both are real commits through debugCommit, so
    // each raises the Alarm for real; the UNDO between them rewinds the
    // board but keeps Alarm 1 (the v2 rule in action, not a staged number).
    S.endlessLevel = generateEndlessRound(6, mulberry32(20261212));
    LT.startEndlessRound(6, true);
    const dead1 = pickDeadEndSteal(S.words, S.endlessLevel.target);
    if (dead1) {
      LT.debugCommit(dead1.donorIdx, dead1.letterIdx, dead1.recvIdx, dead1.slotPos);
      LT.undo();
      const dead2 = pickDeadEndSteal(S.words, S.endlessLevel.target, dead1);
      if (dead2) {
        LT.debugCommit(dead2.donorIdx, dead2.letterIdx, dead2.recvIdx, dead2.slotPos);
        const m3 = pickNonWinningSteal(S.words, S.endlessLevel.target);
        if (m3) {
          LT.tapLetter(m3.donorIdx, m3.letterIdx);
          LT.tapSlot(m3.recvIdx, m3.slotPos);
        }
      }
    }
  } else if (kind === 'steal') {
    LT.startLevel(4);
    // First steal of the L5 solver path: C from CAT into HAIR -> CHAIR.
    // Paid move 1 of par 2; C is now HOT, so the re-steal is FREE.
    LT.debugCommit(1, 0, 2, 0);
    // Stage the preview: C in CHAIR, dropped into AT at slot 1 -> ACT.
    LT.tapLetter(2, 0);
    LT.tapSlot(1, 1);
    // Freeze a gold C ON the target slot (slot 1 in AT, middle card):
    // measure the real slot element and park the fly just above it,
    // overlapping its top edge, so the hand -> slot link reads
    // spatially instead of floating mid-board. The fly is shrunk to
    // 40x46 and parked in the 48px gap between the "Make this word"
    // line (bottom 177) and the slot's "+" glyph (top ~225), so it
    // covers neither the target line nor the A / T letters beside it.
    const slotEl = document.querySelector('.slot[data-w="1"][data-pos="1"]');
    const stageEl = document.getElementById('stage');
    const fly = document.createElement('div');
    fly.className = 'fly freeze';
    fly.textContent = 'C';
    if (slotEl && stageEl) {
      const sr = slotEl.getBoundingClientRect();
      const br = stageEl.getBoundingClientRect();
      fly.style.width = '40px';
      fly.style.height = '46px';
      fly.style.lineHeight = '46px';
      fly.style.fontSize = '24px';
      fly.style.left = (sr.left - br.left + sr.width / 2 - 20) + 'px';
      fly.style.top = (sr.top - br.top - 15) + 'px';
    } else {
      fly.style.left = '46%';
      fly.style.top = '44%';
    }
    stageEl.appendChild(fly);
    // The verdict line stays what tapSlot set: neutral, no win/lose call.
    render(S);
  } else if (kind === 'win') {
    LT.startLevel(9);
    // Apply the L10 solver path, then force the win screen.
    LT.debugCommit(1, 0, 2, 4);   // S SEVEN->EVEN into SAY->SAYS
    LT.debugCommit(0, 0, 1, 4);   // T THERE->HERE into EVEN->EVENT
    LT.debugCommit(2, 3, 1, 5);   // S SAYS->SAY into EVENT->EVENTS (win)
    S.stars[9] = 3;
    render(S);
  } else {
    LT.startLevel(0);
  }
  window.__shotReady = true;
}
