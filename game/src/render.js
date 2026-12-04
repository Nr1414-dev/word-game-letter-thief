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
  const lbl = el('span', 'alarm-lbl', 'ALARM');
  wrap.prepend(lbl);
  return wrap;
}

function renderHeader(S) {
  const h = document.getElementById('hud');
  h.innerHTML = '';
  h.appendChild(el('span', 'title', 'LETTER THIEF'));
  const lvl = LEVELS[S.levelIdx];
  h.appendChild(el('span', 'lvl', 'L' + lvl.n + ' · ' + lvl.name));
  const limit = lvl.par + (lvl.bust ? 0 : CONFIG.slackEarly);
  h.appendChild(el('span', 'moves', 'MOVES ' + S.movesUsed + '/' + lvl.par + ' (max ' + limit + ')'));
  h.appendChild(alarmLights(S.alarm, lvl.bust));
  if (S.chain > 0) h.appendChild(el('span', 'chain', 'CHAIN x' + (S.chain + 1)));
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
  const lvl = LEVELS[S.levelIdx];
  S.words.forEach((word, wi) => {
    const card = el('div', 'card' + (wi === 1 ? ' getaway' : ''));
    if (wi === 1) {
      const tag = el('div', 'gtag', '★ GETAWAY ★');
      card.appendChild(tag);
      card.appendChild(el('div', 'target', 'Make this word: ' + lvl.target));
    } else {
      card.appendChild(el('div', 'ctag', wi === 0 ? 'DONOR' : 'WORD ' + (wi + 1)));
    }
    const row = el('div', 'letters');
    const selecting = S.selected && S.selected.wordIdx !== wi;
    for (let pos = 0; pos <= word.length; pos++) {
      if (selecting) {
        const slot = el('button', 'slot', '+');
        slot.dataset.w = wi;
        slot.dataset.pos = pos;
        if (S.preview && S.preview.recvIdx === wi && S.preview.slotPos === pos) slot.classList.add('preview-slot');
        row.appendChild(slot);
      }
      if (pos < word.length) {
        const ch = word[pos];
        const t = el('button', 'tile', ch);
        t.dataset.w = wi;
        t.dataset.i = pos;
        if (isVowel(ch)) t.classList.add('vowel');
        if (S.hot && S.hot === ch && wi !== -1) t.classList.add('hotable');
        if (S.selected && S.selected.wordIdx === wi && S.selected.letterIdx === pos) t.classList.add('lifted');
        if (S.levelIdx === 0 && wi === 0 && pos === 4) t.classList.add('pulse');
        if (S.hint && S.hint.donorIdx === wi && S.hint.letterIdx === pos) t.classList.add('hint-pulse');
        if (S.hint && S.hint.recvIdx === wi) t.classList.add('hint-card');
        row.appendChild(t);
      }
    }
    card.appendChild(row);
    wrap.appendChild(card);
  });
  // Ghost preview: show both resulting words ghosted under the cards.
  const ghost = document.getElementById('ghost');
  ghost.innerHTML = '';
  if (S.preview) {
    const p = S.preview;
    const line = el('div', 'ghost-line',
      p.donorWord + '  +  ' + p.recvWord + (p.target ? '  ★ GETAWAY!' : ''));
    ghost.appendChild(line);
  }
}

function renderFeedback(S) {
  const f = document.getElementById('verdict');
  f.textContent = S.feedback || '';
  f.className = 'verdict' + (S.feedbackKind ? ' ' + S.feedbackKind : '');
  const hot = document.getElementById('hotline');
  if (S.hot && LEVELS[S.levelIdx].hot) {
    hot.textContent = '🔥 HOT LETTER "' + S.hot + '" — steal it again FREE on your next move!';
    hot.className = 'hotline on';
  } else if (LEVELS[S.levelIdx].hot) {
    hot.textContent = 'Steal a letter — it turns HOT. Steal it again next move for FREE.';
    hot.className = 'hotline';
  } else {
    hot.textContent = '';
    hot.className = 'hotline';
  }
  document.getElementById('undoBtn').disabled = S.history.length === 0;
  document.getElementById('chainLine').textContent =
    S.bestChain > 0 ? 'Best chain this level: x' + (S.bestChain + 1) : '';
}

function renderOverlays(S) {
  const win = document.getElementById('win');
  const bust = document.getElementById('bust');
  win.classList.toggle('show', S.phase === 'won');
  bust.classList.toggle('show', S.phase === 'busted');
  if (S.phase === 'won' && S.winInfo) {
    const w = S.winInfo;
    document.getElementById('winStars').textContent = '★'.repeat(w.stars) + '☆'.repeat(3 - w.stars);
    document.getElementById('winStats').textContent =
      'Solved in ' + w.movesUsed + ' / par ' + w.par + ' moves · Best chain x' + (w.bestChain + 1) +
      ' · Score ' + w.score;
    document.getElementById('winNext').textContent =
      S.levelIdx < LEVELS.length - 1 ? 'NEXT LEVEL ▶' : 'PLAY AGAIN ↻';
  }
  if (S.phase === 'busted') {
    document.getElementById('bustTitle').textContent = S.bustReason || 'Busted!';
    document.getElementById('bustText').textContent =
      S.bustReason === 'alarm' ? 'The alarm hit 3 — the guards woke up. Vowels are LOUD: steal them sparingly, or re-steal a HOT letter for free.'
      : 'Out of moves — the vault stayed shut. Undo is free: rewind and try a different steal.';
  }
}

function renderLevelSelect(S) {
  const grid = document.getElementById('levelGrid');
  grid.innerHTML = '';
  LEVELS.forEach((lvl, i) => {
    const b = el('button', 'lvlbtn', '');
    const stars = S.stars[i] || 0;
    b.innerHTML = '<b>L' + lvl.n + ' ' + lvl.name + '</b><span>' + lvl.start.join(' · ') +
      ' → ' + lvl.target + ' · par ' + lvl.par + '</span><span class="lstars">' +
      '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</span>';
    b.onclick = () => { window.LetterThief.startLevel(i); closeOverlays(); };
    grid.appendChild(b);
  });
}

function openHowto() { document.getElementById('howto').classList.add('show'); }
function closeHowto() { document.getElementById('howto').classList.remove('show'); }
function openLevels() {
  renderLevelSelect(window.LetterThief.state);
  document.getElementById('levels').classList.add('show');
}
function closeOverlays() {
  document.getElementById('levels').classList.remove('show');
  closeHowto();
}

function render(S) {
  renderHeader(S);
  renderCards(S);
  renderFeedback(S);
  renderOverlays(S);
}
