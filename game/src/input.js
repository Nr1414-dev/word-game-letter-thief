// input.js — tap / click handling for Letter Thief.
// Flow: tap a letter -> it lifts and drop slots glow on the OTHER two
// cards -> tap a slot = GHOST PREVIEW (BEFORE -> AFTER for both words, the
// stolen letter gone from the donor and merged into the receiver, and NO
// verdict) -> tap the SAME slot again = COMMIT (the letter flies)
// -> tap anywhere else = cancel the preview. Invalid preview: red flash
// + the exact reason, letter snaps back, NO move consumed.
// Keyboard: U undo, H hint, Esc cancel / close panels, ? how-to.

function bindInput() {
  const LT = window.LetterThief;
  document.getElementById('cards').addEventListener('click', (ev) => {
    const tile = ev.target.closest('.tile');
    const slot = ev.target.closest('.slot');
    if (tile) {
      LT.tapLetter(Number(tile.dataset.w), Number(tile.dataset.i));
      return;
    }
    if (slot) {
      LT.tapSlot(Number(slot.dataset.w), Number(slot.dataset.pos));
      return;
    }
  });
  document.getElementById('undoBtn').addEventListener('click', () => LT.undo());
  document.getElementById('hintBtn').addEventListener('click', () => LT.hint());
  document.getElementById('restartBtn').addEventListener('click', () => LT.restartLevel());
  document.getElementById('winNext').addEventListener('click', () => LT.nextLevel());
  document.getElementById('winRetry').addEventListener('click', () => LT.restartLevel());
  document.getElementById('bustRetry').addEventListener('click', () => LT.restartLevel());
  document.getElementById('howtoClose').addEventListener('click', closeHowto);
  document.getElementById('levelsClose').addEventListener('click', closeOverlays);
  document.getElementById('titlePlay').addEventListener('click', closeTitle);
  document.getElementById('titleEndless').addEventListener('click', () => { closeTitle(); LT.startEndlessRound(1); });
  document.getElementById('totalEndless').addEventListener('click', () => { closeOverlays(); LT.startEndlessRound(1); });
  document.getElementById('totalLevels').addEventListener('click', () => { closeOverlays(); openLevels(); });
  document.getElementById('totalClose').addEventListener('click', closeTotal);
  document.addEventListener('click', (ev) => {
    if (ev.target.id === 'muteBtn') LT.toggleMute();
    if (ev.target.id === 'helpBtn') openHowto();
    if (ev.target.id === 'levelsBtn') openLevels();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { LT.cancel(); closeOverlays(); }
    else if (ev.key === 'u' || ev.key === 'U') LT.undo();
    else if (ev.key === 'h' || ev.key === 'H') LT.hint();
    else if (ev.key === '?') openHowto();
  });
}
