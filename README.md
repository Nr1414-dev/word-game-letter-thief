# Letter Thief

[![make.fun](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Nr1414-dev/word-game-letter-thief/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/Nr1414-dev/word-game-letter-thief/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

Not an anagram. Steal a letter, keep both words real, and chain the hot letter through all three words to crack the vault.

The word game where you steal letters, but you must leave both words alive.

## How to play

1. **Steal a letter** — tap any letter in any word. It lifts off the card.
2. **Drop it in another word** — tap a green `+` slot in a different word. You see a **ghost preview** — BEFORE → AFTER for both words (the stolen letter leaves an empty slot in the donor and merges into the receiver) — but **no verdict**: nothing tells you whether you win or not until you commit. Tap the same slot again to commit — the letter flies across. Tap anywhere else to cancel. A bad drop flashes red with the exact reason (`"TONE isn't a word"`) and costs nothing.
3. **Both words must stay real** — after the steal, the donor word AND the receiver word must both be real English words. Win by making the middle card — marked **GETAWAY** — spell the getaway word.

## The twist

- **Alarm — dead ends wake the guards.** Commit a steal that leaves **no way** to the getaway word in the moves you have left (a dead end, judged by a built-in solver) and the Alarm rises by 1. At 3 alarms the level is busted (from level 5). A move that still leaves a path open costs **no Alarm**, even if it is not the target yet — so read the words before you commit. Vowels are safe: only dead ends raise the Alarm. **Undo rewinds the board but never refunds Alarm.**
- **Hot Letter.** The letter you just stole is HOT (pulsing red-orange). Steal that same letter again on your next move and it costs **0 moves**. Chain it across all three words for the big score.
- **Hint (budget-aware).** The hint only ever points at a steal that can still win within the moves you have left — from a dead-end board there is no hint at all, because no path can be paid for.
- **Stars & score.** 3 stars = solved in par moves · 2 stars = par + 1 · 1 star = a hint was used. Score = 100 × stars + 25 × best chain. Undo is unlimited and free — but it never refunds Alarm. Every level is solvable in par, with no slack: any non-winning commit in par moves can be a dead end. A commit's verdict arrives as a big banner: STEAL STANDS, DEAD END — Alarm +1, or BUSTED at Alarm 3/3.

## Controls

Mouse / touch: tap a letter, tap a slot, tap again to commit. Keyboard: `U` undo, `H` hint, `Esc` cancel / close panels, `?` how-to. Sound: tiny synthesized WebAudio blips with a mute toggle — no audio files. Everything runs offline: no network, no fonts, no images from the web.

## Why original

Not an anagram, not a crossword, not Wordle. Every steal must leave *both* words alive, so each move is a two-word puzzle — a steal that makes a great word but kills the donor is a failed heist. And the hot letter turns one steal into a relay chain across all three words: the same letter travels word to word, free, while the alarm ticks.

## The 10 levels

| # | Level | Words | Getaway | Par |
|---|-------|-------|---------|-----|
| 1 | First Job | PLANT / ART / ONE | TART | 1 |
| 2 | Decoy | BEAST / CAR / DOG | SCAR | 1 |
| 3 | Chain Gang | FAT / MILES / BABE | SMILE | 2 |
| 4 | Two Doors | PER / SHOT / YOUR | HOST | 2 |
| 5 | Hot Letter | RISKS / CAT / HAIR | ACTS | 2 |
| 6 | Hot Vowel | WAY / BETA / SPORT | BREAST | 3 |
| 7 | Three Traps | LINK / POT / DRIVES | SLOT | 3 |
| 8 | Alarm Bells | DAD / HEAD / KINDS | HANDS | 3 |
| 9 | Big Score | TREE / CHAR / SEATS | CHARTS | 3 |
| 10 | The Vault | THERE / SEVEN / SAY | EVENTS | 3 |

3,118 common English words (Google Trillion Word Corpus frequency list + a hand-curated supplement). Every level is solver-verified: solvable in par, with traps that look right but lead nowhere.

## Play it

Open `game/index.html` in a browser, or run `node serve.ts` and open http://localhost:8080. No build step, no dependencies.

## Structure

- `game/index.html` — page shell + styles + overlays
- `game/src/config.js` — colours, sizes, tuning constants
- `game/src/words.js` — generated word list (3,118 words)
- `game/src/levels.js` — the 10 solver-verified levels
- `game/src/steal.js` — pure rules: validate, apply, hot letter, hint search
- `game/src/deadend.js` — dead-end solver (BFS reachability): the only judge of a committed steal; a dead end is the only thing that raises the Alarm. Also `hintMove`: the budget-aware hint search (a hint must still be winnable in the paid moves left)
- `game/src/render.js` — DOM rendering: cards, header, preview, vault, win screen
- `game/src/input.js` — tap handling, preview / commit / cancel, buttons, keys
- `game/src/shots.js` — deterministic staging for `?shot=` screenshots
- `game/src/main.js` — boot, state, level flow, scoring, sounds
- `main.ts` — make.fun entry program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `screenshots/` — 4 real renders of the game's own code (cover first): cover (three words before/after), preview + Hot chain in one state, dead end + Alarm, win with the getaway word as big tiles

## Bounty

Built for the make.fun bounty [Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01).
