// Bannerfall Tactics — static game data: terrain, unit classes and the three chapters.
// Everything here is plain data; engine.js turns it into a playable battle.

export const BOARD_W = 14;
export const BOARD_H = 10;

// Terrain legend for the chapter maps. cost = movement points to enter (Infinity = impassable),
// def = damage soaked by the unit standing there, avoid = hit-chance penalty for attackers,
// heal = hit points restored at the start of the owner's phase.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, avoid: 0, heal: 0, blurb: 'Open ground. No cover.' },
  '=': { name: 'Old Road', cost: 1, def: 0, avoid: 0, heal: 0, blurb: 'A worn road. Fast and exposed.' },
  'F': { name: 'Thornwood', cost: 2, def: 2, avoid: 20, heal: 0, blurb: 'Forest: +2 DEF, attackers suffer −20% hit.' },
  'H': { name: 'High Hill', cost: 2, def: 1, avoid: 15, heal: 0, blurb: 'Hill: +1 DEF, attackers suffer −15% hit.' },
  '~': { name: 'River', cost: Infinity, def: 0, avoid: 0, heal: 0, blurb: 'Deep water. Nobody crosses here.' },
  'B': { name: 'Stone Bridge', cost: 1, def: 0, avoid: 0, heal: 0, blurb: 'The only dry crossing. A choke point.' },
  'V': { name: 'Village', cost: 1, def: 1, avoid: 10, heal: 6, blurb: 'Village: +1 DEF, restores 6 HP each phase.' },
  'K': { name: 'Keep', cost: 1, def: 3, avoid: 20, heal: 8, blurb: 'Keep: +3 DEF, restores 8 HP each phase.' },
  '^': { name: 'Crags', cost: Infinity, def: 0, avoid: 0, heal: 0, blurb: 'Sheer rock. Impassable.' },
  '#': { name: 'Keep Wall', cost: Infinity, def: 0, avoid: 0, heal: 0, blurb: 'A curtain wall. Impassable.' },
  '*': { name: 'Ember Pit', cost: Infinity, def: 0, avoid: 0, heal: 0, blurb: 'Smouldering ash. Impassable.' },
};

// Unit classes. rng is [min, max] Manhattan distance. ability names a special action
// engine.js knows how to resolve; every hero class has one, foes fight plain.
export const CLASSES = {
  knight:   { label: 'Knight',    glyph: 'K', hp: 34, atk: 11, def: 7, mov: 4, spd: 5, rng: [1, 1], weapon: 'Oathblade',
              ability: 'shieldwall', abilityName: 'Shieldwall', abilityText: 'Brace: +4 DEF until your next turn.' },
  cavalier: { label: 'Cavalier',  glyph: 'C', hp: 28, atk: 10, def: 5, mov: 7, spd: 8, rng: [1, 1], weapon: 'Banner Lance',
              ability: 'charge', abilityName: 'Thunder Charge', abilityText: 'Strike after riding 3+ tiles: +5 damage and stun the foe for a phase.' },
  archer:   { label: 'Archer',    glyph: 'A', hp: 24, atk: 10, def: 3, mov: 5, spd: 7, rng: [2, 3], weapon: 'Yew Longbow',
              ability: 'pierce', abilityName: 'Piercing Shot', abilityText: 'Ignore terrain cover, +3 damage. Range 2–3.' },
  mage:     { label: 'Pyromancer', glyph: 'M', hp: 22, atk: 12, def: 2, mov: 4, spd: 6, rng: [1, 2], weapon: 'Ember Tome',
              ability: 'fireball', abilityName: 'Fireball', abilityText: 'Blast a tile and its neighbours; survivors burn (−2 DEF). Range 1–2.' },
  cleric:   { label: 'Cleric',    glyph: '✚', hp: 25, atk: 7, def: 4, mov: 5, spd: 6, rng: [1, 1], weapon: 'Dawn Mace',
              ability: 'heal', abilityName: 'Dawnlight Heal', abilityText: 'Restore 13 HP to an ally. Range 1–2.' },
  pikeman:  { label: 'Pikeman',   glyph: 'P', hp: 30, atk: 10, def: 6, mov: 5, spd: 4, rng: [1, 2], weapon: 'Ash Pike',
              ability: 'brace', abilityName: 'Brace Pike', abilityText: 'Set the pike: counterattacks deal +6 damage.' },
  orc:      { label: 'Orc Mauler', glyph: 'O', hp: 30, atk: 11, def: 4, mov: 4, spd: 4, rng: [1, 1], weapon: 'Notched Axe' },
  goblin:   { label: 'Goblin Skirmisher', glyph: 'G', hp: 20, atk: 8, def: 2, mov: 6, spd: 9, rng: [1, 1], weapon: 'Rusty Shiv' },
  wolf:     { label: 'Ash Wolf',   glyph: 'W', hp: 22, atk: 10, def: 2, mov: 7, spd: 10, rng: [1, 1], weapon: 'Fangs' },
  hexer:    { label: 'Hexer',      glyph: 'X', hp: 21, atk: 11, def: 2, mov: 4, spd: 6, rng: [1, 2], weapon: 'Hex Rod' },
  slinger:  { label: 'Goblin Slinger', glyph: 'S', hp: 20, atk: 9, def: 2, mov: 5, spd: 7, rng: [2, 3], weapon: 'Sling' },
  brute:    { label: 'Ogre Brute', glyph: 'B', hp: 38, atk: 13, def: 5, mov: 3, spd: 2, rng: [1, 1], weapon: 'Tree Trunk' },
  warlord:  { label: 'Warlord',    glyph: '★', hp: 42, atk: 13, def: 7, mov: 4, spd: 5, rng: [1, 1], weapon: 'Fallen Banner' },
};

// The six heroes march through every chapter; wounds carry over, the fallen return at half HP.
export const HEROES = [
  { name: 'Aldric', cls: 'knight' },
  { name: 'Mira', cls: 'cavalier' },
  { name: 'Fen', cls: 'archer' },
  { name: 'Pyra', cls: 'mage' },
  { name: 'Tomas', cls: 'cleric' },
  { name: 'Bram', cls: 'pikeman' },
];

// Each chapter: a 14×10 map, hero start tiles (same order as HEROES), and the foe roster.
export const CHAPTERS = [
  {
    title: 'The Thorn Ford',
    intro: 'Raiders hold the far bank of the Thorn river. Cross the bridge, break their line, and rout every foe before they burn the villages.',
    objective: 'Objective: rout every foe. Hold the bridge and the villages heal your wounded.',
    map: [
      '..FF....~..HH.',
      '.F....F.~.H...',
      'V....FF.~..F..',
      '....F...~....F',
      '..H.....B..FF.',
      '....FF..B.....',
      '.F......~..H..',
      '....H.F.~...K.',
      '..FF....~.F...',
      '....V...~....H',
    ],
    heroes: [[1, 4], [2, 5], [1, 3], [2, 6], [1, 6], [2, 4]],
    foes: [
      { name: 'Ghorza', cls: 'orc', x: 10, y: 4 },
      { name: 'Snag', cls: 'goblin', x: 9, y: 3 },
      { name: 'Retch', cls: 'goblin', x: 10, y: 6 },
      { name: 'Vex', cls: 'hexer', x: 11, y: 5 },
      { name: 'Pell', cls: 'slinger', x: 11, y: 2 },
      { name: 'Maw', cls: 'wolf', x: 12, y: 7 },
      { name: 'Durg', cls: 'orc', x: 12, y: 4 },
      { name: 'Skrit', cls: 'goblin', x: 12, y: 1 },
    ],
  },
  {
    title: 'Ashen Hollow',
    intro: 'The hollow still smoulders from the last war. Ash wolves hunt between the crags while hexers rain curses from the high ground.',
    objective: 'Objective: rout every foe. Hills blunt arrows — take the high ground first.',
    map: [
      '.HH..^^....FF.',
      '....H^^..F....',
      '..F....**...H.',
      '.V..FF.**..F..',
      '....F.....^...',
      '..HH....^..K..',
      '.....F......F.',
      '.F....**..HH..',
      '...H..**......',
      '..V....^^..FF.',
    ],
    heroes: [[1, 4], [2, 5], [1, 3], [2, 6], [1, 6], [2, 4]],
    foes: [
      { name: 'Ashmaw', cls: 'wolf', x: 9, y: 4 },
      { name: 'Cinder', cls: 'wolf', x: 10, y: 6 },
      { name: 'Morvain', cls: 'hexer', x: 11, y: 3 },
      { name: 'Tallow', cls: 'slinger', x: 12, y: 2 },
      { name: 'Ghorza II', cls: 'orc', x: 10, y: 5 },
      { name: 'Nix', cls: 'goblin', x: 9, y: 7 },
      { name: 'Boulder', cls: 'brute', x: 12, y: 5 },
      { name: 'Sable', cls: 'hexer', x: 12, y: 8 },
      { name: 'Pounce', cls: 'wolf', x: 11, y: 1 },
    ],
  },
  {
    title: 'Bannerfall Keep',
    intro: 'Warlord Kharvash planted his stolen banner on the keep steps. Take the courtyard, pull the banner down, and end the raiding season.',
    objective: 'Objective: defeat Warlord Kharvash and rout his guard. The keep restores whoever holds it.',
    map: [
      '..FF...##..HH.',
      '.F.....##.....',
      'V...F..##..F..',
      '....FF.....K..',
      '..H....==.....',
      '....F.====.F..',
      '.F....==......',
      '....H.##...H..',
      '..FF..##..F...',
      '....V.##......',
    ],
    heroes: [[1, 4], [2, 5], [1, 3], [2, 6], [1, 6], [2, 4]],
    foes: [
      { name: 'Kharvash', cls: 'warlord', x: 11, y: 4 },
      { name: 'Durgath', cls: 'orc', x: 9, y: 4 },
      { name: 'Morgha', cls: 'orc', x: 10, y: 6 },
      { name: 'Vexara', cls: 'hexer', x: 12, y: 3 },
      { name: 'Pellin', cls: 'slinger', x: 12, y: 6 },
      { name: 'Snaggle', cls: 'goblin', x: 8, y: 3 },
      { name: 'Retchin', cls: 'goblin', x: 8, y: 6 },
      { name: 'Grond', cls: 'brute', x: 11, y: 7 },
      { name: 'Howl', cls: 'wolf', x: 10, y: 1 },
    ],
  },
];
