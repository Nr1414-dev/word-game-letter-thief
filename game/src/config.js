// config.js — colours, sizes and the tuning constants for Letter Thief.
// One job: every magic number the game uses lives here, so render.js and
// steal.js never hard-code a colour, a limit or a score value.
const CONFIG = {
  // Palette: navy / charcoal table, gold for stolen letters, red for busts.
  bg: '#0e1626',
  bg2: '#16233a',
  card: '#1d2c47',
  cardEdge: '#31456b',
  ink: '#f2f5fb',
  muted: '#9fb0cc',
  gold: '#f5c542',
  goldDim: '#8a6d1f',
  red: '#ff5a5a',
  green: '#58d68d',
  blue: '#6db3ff',
  // Gameplay constants.
  alarmMax: 3,          // 3 alarm lights; the 3rd busts the level (L5+ only)
  slackEarly: 0,        // v2: NO slack — L1-4 move limit = par, so a wrong
                        // commit can cost an Alarm from level 1 (v1: par + 2,
                        // which left the Alarm with nothing to bite on)
  vowels: 'AEIOU',
  // Scoring: 100 per star + 25 per best chain link.
  scorePerStar: 100,
  scorePerChain: 25,
  // Flight animation for a committed steal, milliseconds.
  flyMs: 380,
  // Screenshot viewport the shots are staged for.
  shotWidth: 1280,
  shotHeight: 720,
};
