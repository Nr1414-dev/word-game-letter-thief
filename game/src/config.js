// config.js — colours, sizes and the tuning constants for Letter Thief.
// One job: every magic number the game uses lives here, so render.js and
// steal.js never hard-code a colour, a limit or a score value.
const CONFIG = {
  // Palette (v2.1): warm cream paper, dark ink, red-orange for HOT/Alarm.
  // High contrast throughout: ink on cream, white on red-orange.
  bg: '#f6efdc',
  bg2: '#fffdf4',
  card: '#fffdf4',
  cardEdge: '#22252e',
  ink: '#22252e',
  muted: '#5a5f6b',
  hot: '#d93a17',
  sand: '#b09a6a',
  red: '#c22a12',
  green: '#1d7a4d',
  blue: '#1d4e7a',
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
