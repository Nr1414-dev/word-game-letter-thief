// shots.js — deterministic staging for ?shot= screenshots.
// Each scene sets the game to an exact, readable state and then sets
// window.__shotReady = true so the screenshot tool knows it is done.
//   start : L1 tutorial (PLANT / ART / ONE, T pulsing, How-to visible)
//   howto : How-to panel open over L5 (rules, controls, why original)
//   steal : L5 mid-heist — first steal done, HOT letter C, ghost preview
//           of the free re-steal + a letter frozen mid-flight
//   win   : L10 vault-open win screen with 3 stars
// URL form: ?shot=start|howto|steal|win&seed=N (seed is accepted and
// ignored — the scenes are fully deterministic).

function stageShot(kind) {
  const LT = window.LetterThief;
  const S = LT.state;
  if (kind === 'start') {
    // L1 tutorial board on its own (T pulsing) — the How-to panel lives
    // in the howto shot, so the four screenshots are four distinct scenes.
    LT.startLevel(0);
    closeOverlays();
  } else if (kind === 'howto') {
    LT.startLevel(4);
    openHowto();
  } else if (kind === 'steal') {
    LT.startLevel(4);
    // First steal of the L5 solver path: C from CAT into HAIR -> CHAIR.
    // Paid move 1 of par 2; C is now HOT, so the re-steal is FREE.
    LT.debugCommit(1, 0, 2, 0);
    // Stage the preview: C in CHAIR, dropped into AT at slot 1 -> ACT.
    LT.tapLetter(2, 0);
    LT.tapSlot(1, 1);
    // Freeze a gold C mid-flight between the cards for the cover shot.
    const fly = document.createElement('div');
    fly.className = 'fly freeze';
    fly.textContent = 'C';
    fly.style.left = '46%';
    fly.style.top = '44%';
    document.getElementById('stage').appendChild(fly);
    S.feedback = 'Both real words — but not the getaway word';
    S.feedbackKind = 'info';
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
