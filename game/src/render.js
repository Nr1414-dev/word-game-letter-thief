// render.js — every pixel of Letter Thief's DOM: header, word cards,
// ghost preview, verdict line, vault / win screen, level select and the
// How-to panel. It only draws what the state says; all decisions live in
// steal.js and main.js. Called as render(S) after every state change.

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function alarmLights(alarm, active) {
  const wrap = el('span', 'alarms');
  for (let i = 0; i < CONFIG.alarmMax; i++) {
    const dot = el('span', 'alarm' + (i < alarm ? ' on' : ''));
    dot.textContent = '●';
    wrap.appendChild(dot);
  }
  // Numeric count beside the dots: "2/3" reads at thumbnail size, where
  // dots alone blur into decoration. Red once any alarm is lit.
  const cnt = el('span', 'alarm-count' + (alarm > 0 ? ' lit' : ''), alarm + '/' + CONFIG.alarmMax);
  wrap.appendChild(cnt);
  const lbl = el('span', 'alarm-lbl', 'ALARM');
  wrap.prepend(lbl);
  return wrap;
}

function renderHeader(S) {
  const h = document.getElementById('hud');
  h.innerHTML = '';
  h.appendChild(el('span', 'title', 'LETTER THIEF'));
  const lvl = curLevel();
  if (S.mode === 'endless') {
    h.appendChild(el('span', 'lvl', 'ENDLESS · ROUND ' + lvl.round));
    h.appendChild(el('span', 'moves', 'TOTAL ' + S.endlessStats.totalScore));
  } else {
    h.appendChild(el('span', 'lvl', 'L' + lvl.n + ' · ' + lvl.name));
  }
  h.appendChild(el('span', 'moves', 'MOVES ' + S.movesUsed + '/' + lvl.par));
  h.appendChild(el('span', 'hud-break', ''));
  h.appendChild(alarmLights(S.alarm, lvl.bust));
  if (S.chain > 0) h.appendChild(el('span', 'chain', 'CHAIN x' + S.chain));
  const mute = el('button', 'hbtn', S.muted ? '🔇' : '🔊');
  mute.id = 'muteBtn';
  mute.title = 'Sound on/off';
  h.appendChild(mute);
  const help = el('button', 'hbtn', '?');
  help.id = 'helpBtn';
  help.title = 'How to play';
  h.appendChild(help);
  const grid = el('button', 'hbtn', '☰');
  grid.id = 'levelsBtn';
  grid.title = 'Level select';
  h.appendChild(grid);
}

function renderCards(S) {
  const wrap = document.getElementById('cards');
  wrap.innerHTML = '';
  const lvl = curLevel();
  S.words.forEach((word, wi) => {
    const card = el('div', 'card' + (wi === 1 ? ' getaway' : ''));
    if (S.hint && S.hint.recvIdx === wi) card.classList.add('hint-card');
    if (wi === 1) {
      const tag = el('div', 'gtag', '★ GETAWAY ★');
      card.appendChild(tag);
      card.appendChild(el('div', 'target', 'Make this word: ' + lvl.target));
    } else {
      card.appendChild(el('div', 'ctag', wi === 0 ? 'DONOR' : 'WORD ' + (wi + 1)));
    }
    const row = el('div', 'letters');
    const selecting = S.selected && S.selected.wordIdx !== wi;
    if (selecting) row.classList.add('selecting');
    for (let pos = 0; pos <= word.length; pos++) {
      if (selecting) {
        // v2.1: the preview slot shows the stolen letter MERGED into the
        // receiver word (a dashed tile with the letter), not a bare "+".
        // Clicking it commits, exactly like the "+" slot it replaces.
        const isPreviewSlot = S.preview && S.preview.recvIdx === wi && S.preview.slotPos === pos;
        const slot = el('button', 'slot' + (isPreviewSlot ? ' preview-slot' : ''),
          isPreviewSlot ? S.selected.ch : '+');
        slot.dataset.w = wi;
        slot.dataset.pos = pos;
        row.appendChild(slot);
      } else {
        // Faint slot marker at every gap, even with no letter picked:
        // zero layout width (the "+" overflows the gap) so the row never
        // wraps, and pointer-events off so it can never eat a tile tap.
        row.appendChild(el('span', 'slot-faint', '+'));
      }
      if (pos < word.length) {
        const ch = word[pos];
        // v2.1 preview: once a drop slot is picked, the stolen letter has
        // LEFT its donor word — the donor tile becomes an empty dashed
        // slot (clicking it still cancels, same coordinates as the tile).
        if (S.preview && S.preview.donorIdx === wi && S.preview.letterIdx === pos) {
          const empty = el('button', 'tile empty-slot', '');
          empty.dataset.w = wi;
          empty.dataset.i = pos;
          empty.title = 'Stolen letter — tap to cancel';
          row.appendChild(empty);
          continue;
        }
        const t = el('button', 'tile', ch);
        t.dataset.w = wi;
        t.dataset.i = pos;
        if (isVowel(ch)) t.classList.add('vowel');
        if (S.hot && S.hot === ch && wi !== -1) t.classList.add('hotable');
        if (S.selected && S.selected.wordIdx === wi && S.selected.letterIdx === pos) t.classList.add('lifted');
        if (S.mode === 'campaign' && S.levelIdx === 0 && wi === 0 && pos === 4) t.classList.add('pulse');
        if (S.hint && S.hint.donorIdx === wi && S.hint.letterIdx === pos) t.classList.add('hint-pulse');
        row.appendChild(t);
      }
    }
    card.appendChild(row);
    wrap.appendChild(card);
  });
  // Ghost preview (v2.1): BEFORE -> AFTER for BOTH words, stolen letter
  // in red-orange. The donor loses the letter, the receiver gains it —
  // and still no verdict of any kind until the commit.
  const ghost = document.getElementById('ghost');
  ghost.innerHTML = '';
  if (S.preview) {
    const p = S.preview;
    ghost.appendChild(el('div', 'ghost-label', 'PREVIEW — TAP THE SAME SLOT AGAIN TO COMMIT'));
    ghost.appendChild(ghostLine(p.donorBefore, p.donorWord, p.letterIdx, -1));
    ghost.appendChild(ghostLine(p.recvBefore, p.recvWord, -1, p.slotPos));
  }
}

// One BEFORE -> AFTER line: the moved letter is coloured in the word
// that still holds it (donor BEFORE at letterIdx, receiver AFTER at
// slotPos); the other side is plain.
function ghostLine(before, after, hotBefore, hotAfter) {
  const line = el('div', 'ghost-line');
  line.appendChild(wordSpan(before, hotBefore));
  const arrow = el('span', '', '  →  ');
  line.appendChild(arrow);
  line.appendChild(wordSpan(after, hotAfter));
  return line;
}
function wordSpan(word, hotPos) {
  const s = el('span', '');
  for (let i = 0; i < word.length; i++) {
    s.appendChild(el('span', i === hotPos ? 'mv' : '', word[i]));
  }
  return s;
}

function renderFeedback(S) {
  const f = document.getElementById('verdict');
  f.textContent = S.feedback || '';
  f.className = 'verdict' + (S.feedbackKind ? ' ' + S.feedbackKind : '');
  const hot = document.getElementById('hotline');
  if (S.hot && curLevel().hot) {
    hot.textContent = '🔥 HOT LETTER "' + S.hot + '" — steal it again FREE on your next move!';
    hot.className = 'hotline on';
  } else if (curLevel().hot) {
    hot.textContent = 'Steal a letter — it turns HOT. Steal it again next move for FREE.';
    hot.className = 'hotline';
  } else {
    hot.textContent = '';
    hot.className = 'hotline';
  }
  document.getElementById('undoBtn').disabled = S.history.length === 0;
  document.getElementById('chainLine').textContent =
    S.bestChain > 0 ? 'Best chain this level: x' + S.bestChain : '';
  // L1 contextual hint: a pulsing arrow + one line above the board, only
  // until the first steal. The How-to modal no longer auto-opens over L1.
  const l1hint = document.getElementById('l1hint');
  l1hint.classList.toggle('show',
    S.mode === 'campaign' && S.levelIdx === 0 && S.movesUsed === 0 && !S.selected && S.phase === 'play');
}

function renderOverlays(S) {
  const win = document.getElementById('win');
  const bust = document.getElementById('bust');
  win.classList.toggle('show', S.phase === 'won');
  bust.classList.toggle('show', S.phase === 'busted');
  if (S.phase === 'won' && S.winInfo) {
    const w = S.winInfo;
    document.getElementById('winStars').textContent = '★'.repeat(w.stars) + '☆'.repeat(3 - w.stars);
    // v2.1: the getaway word as BIG tiles in the win modal.
    const ww = document.getElementById('winWord');
    ww.innerHTML = '';
    const target = curLevel().target;
    for (const ch of target) ww.appendChild(el('span', 'win-tile', ch));
    ww.setAttribute('aria-label', 'Getaway word: ' + target);
    document.getElementById('winStats').textContent =
      'Solved in ' + w.movesUsed + ' / par ' + w.par + ' moves · Best chain x' + w.bestChain +
      ' · Score ' + w.score;
    const lastCampaign = S.mode === 'campaign' && S.levelIdx === LEVELS.length - 1;
    document.getElementById('winNext').textContent =
      S.mode === 'endless' ? 'NEXT ROUND ▶'
      : lastCampaign ? 'CAMPAIGN TOTAL 🏆'
      : 'NEXT LEVEL ▶';
    document.getElementById('winRetry').style.display = lastCampaign ? 'none' : '';
    document.getElementById('winSub').textContent =
      S.mode === 'endless' ? 'Round ' + S.endlessLevel.round + ' cleared — total score ' + S.endlessStats.totalScore + '. The loot piles up…'
      : lastCampaign ? "That's all 10 heists — the vault is empty. Play Endless for more loot."
      : 'The getaway word is yours. The loot is safe… until the next level.';
  }
  if (S.phase === 'busted') {
    document.getElementById('bustTitle').textContent = 'BUSTED!';
    document.getElementById('bustText').textContent =
      S.bustReason === 'alarm' ? 'The alarm hit 3 — three dead-end steals woke the guards. A steal that leaves no way to the getaway word raises the Alarm, and undo never refunds it.'
      : 'Out of moves — the vault stayed shut. Undo is free: rewind and try a different steal.';
  }
}

function renderLevelSelect(S) {
  const grid = document.getElementById('levelGrid');
  grid.innerHTML = '';
  LEVELS.forEach((lvl, i) => {
    const b = el('button', 'lvlbtn', '');
    const stars = S.stars[i] || 0;
    // Never spoil the target: start words + par + stars only. A level is
    // locked until the previous one is solved (L1 is always open).
    const unlocked = i === 0 || (S.stars[i - 1] || 0) > 0;
    b.innerHTML = '<b>' + (unlocked ? '' : '🔒 ') + 'L' + lvl.n + ' ' + lvl.name + '</b><span>' + lvl.start.join(' · ') +
      ' · par ' + lvl.par + '</span><span class="lstars">' +
      '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</span>';
    if (unlocked) b.onclick = () => { window.LetterThief.startLevel(i); closeOverlays(); };
    else b.disabled = true;
    grid.appendChild(b);
  });
}

function openTotal() {
  const totalScore = LEVELS.reduce((sum, _lvl, i) => sum + (window.LetterThief.state.scores[i] || 0), 0);
  const totalStars = LEVELS.reduce((sum, _lvl, i) => sum + (window.LetterThief.state.stars[i] || 0), 0);
  document.getElementById('totalBig').textContent = totalScore.toLocaleString('en-US');
  document.getElementById('totalStats').textContent =
    'Stars ' + totalStars + ' / 30 · 10 heists · best score per level added up';
  document.getElementById('total').classList.add('show');
}
function closeTotal() { document.getElementById('total').classList.remove('show'); }

function openTitle() { document.getElementById('title').classList.add('show'); }
function closeTitle() { document.getElementById('title').classList.remove('show'); }

function openHowto() { document.getElementById('howto').classList.add('show'); }
function closeHowto() { document.getElementById('howto').classList.remove('show'); }
function openLevels() {
  renderLevelSelect(window.LetterThief.state);
  document.getElementById('levels').classList.add('show');
}
function closeOverlays() {
  document.getElementById('levels').classList.remove('show');
  closeHowto();
  closeTitle();
  closeTotal();
}

function render(S) {
  renderHeader(S);
  renderCards(S);
  renderFeedback(S);
  renderOverlays(S);
}
