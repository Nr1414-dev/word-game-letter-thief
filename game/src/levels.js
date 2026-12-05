// Generated from audit/levels.json (solver-verified). Do not change any level.
const LEVELS = [
  {
    "bust": false,
    "hot": false,
    "n": 1,
    "name": "First Job",
    "notes": "Tutorial. Steal T from PLANT into ART. T pulses; How-to panel shown.",
    "par": 1,
    "start": [
      "PLANT",
      "ART",
      "ONE"
    ],
    "target": "TART",
    "target_slot": 1
  },
  {
    "bust": false,
    "hot": false,
    "n": 2,
    "name": "Decoy",
    "notes": "1 move + decoy: E BEAST->CAR gives BAST/CARE (valid but not the target).",
    "par": 1,
    "start": [
      "BEAST",
      "CAR",
      "DOG"
    ],
    "target": "SCAR",
    "target_slot": 1
  },
  {
    "bust": false,
    "hot": false,
    "n": 3,
    "name": "Chain Gang",
    "notes": "2-move chain: the same letter S travels MILES->FAT->MILE.",
    "par": 2,
    "start": [
      "FAT",
      "MILES",
      "BABE"
    ],
    "target": "SMILE",
    "target_slot": 1
  },
  {
    "bust": false,
    "hot": false,
    "n": 4,
    "name": "Two Doors",
    "notes": "Choice: S SHOT->YOUR solves; R YOUR->SHOT (SHORT) is a trap.",
    "par": 2,
    "start": [
      "PER",
      "SHOT",
      "YOUR"
    ],
    "target": "HOST",
    "target_slot": 1
  },
  {
    "bust": true,
    "hot": true,
    "n": 5,
    "name": "Hot Letter",
    "notes": "Hot Letter debut: C travels CAT->HAIR->AT, second steal FREE. Hot is REQUIRED (no 2-move solution without it). Decoys: S RISKS->CAT (CAST/CATS) are traps.",
    "par": 2,
    "start": [
      "RISKS",
      "CAT",
      "HAIR"
    ],
    "target": "ACTS",
    "target_slot": 1
  },
  {
    "bust": true,
    "hot": true,
    "n": 6,
    "name": "Hot Vowel",
    "notes": "Hot chain on a VOWEL: A travels BETA->WAY->BET (first A is paid, the hot re-steal is free). Hot REQUIRED. Trap: S SPORT->WAY (WAYS). Vowels are not loud any more — only a dead-end commit raises the Alarm.",
    "par": 3,
    "start": [
      "WAY",
      "BETA",
      "SPORT"
    ],
    "target": "BREAST",
    "target_slot": 1
  },
  {
    "bust": true,
    "hot": true,
    "n": 7,
    "name": "Three Traps",
    "notes": "Relay chain L->P->S across all three words. 3 traps (S DRIVES->LINK/POT dead-end).",
    "par": 3,
    "start": [
      "LINK",
      "POT",
      "DRIVES"
    ],
    "target": "SLOT",
    "target_slot": 1
  },
  {
    "bust": true,
    "hot": true,
    "n": 8,
    "name": "Alarm Bells",
    "notes": "A vowel steal is REQUIRED (E HEAD->DAD first move). Trap: S KINDS->HEAD (HEADS). Only a dead-end commit raises the Alarm now — vowels are safe.",
    "par": 3,
    "start": [
      "DAD",
      "HEAD",
      "KINDS"
    ],
    "target": "HANDS",
    "target_slot": 1
  },
  {
    "bust": true,
    "hot": true,
    "n": 9,
    "name": "Big Score",
    "notes": "Finale 1: 5-6 letter words, relay chain, 1 trap (H CHAR->TREE = CAR/THREE).",
    "par": 3,
    "start": [
      "TREE",
      "CHAR",
      "SEATS"
    ],
    "target": "CHARTS",
    "target_slot": 1
  },
  {
    "bust": true,
    "hot": true,
    "n": 10,
    "name": "The Vault",
    "notes": "Finale 2 (Vault): 6-letter target, relay chain, 1 trap (T THERE->SAY = HERE/STAY). Solve in par for 3 stars.",
    "par": 3,
    "start": [
      "THERE",
      "SEVEN",
      "SAY"
    ],
    "target": "EVENTS",
    "target_slot": 1
  }
];
