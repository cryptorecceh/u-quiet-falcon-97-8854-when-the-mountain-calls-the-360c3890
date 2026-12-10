// Content data for When the Mountain Calls: the nine regions, the three
// quests, the gear, the creatures and the clues. All of it is written here
// as data so the world builder and the game logic stay dumb and the content
// can be counted at a glance: 9 regions, 3 quests, 9 gear, 7 creatures,
// 3 true clues + 6 false ones.

// The nine regions of the pass, in the order the adventurer crosses them.
// `theme` picks the terrain palette; `dark` means torchlight matters;
// `blizzard` drains warmth; `hazard` is the region's signature danger.
export const REGIONS = [
  { name: 'Trailhead Meadow', theme: 'meadow', dark: false, blizzard: false, hazard: null,
    intro: 'Grass, a cold wind, and the mountain waiting. The trail starts here.' },
  { name: 'Pinewood Slope', theme: 'forest', dark: false, blizzard: false, hazard: 'crevasse',
    intro: 'Pines close overhead. A crevasse cuts the trail — the way across needs rope.' },
  { name: 'Goat Crags', theme: 'crags', dark: false, blizzard: false, hazard: 'rockfall',
    intro: 'Loose rock underfoot. Goats watch from the ledges, pawing the ground.' },
  { name: 'Mist Hollow', theme: 'mist', dark: true, blizzard: false, hazard: 'cursed',
    intro: 'Fog thick as wool. Something pale drifts between the stones.' },
  { name: 'Frozen Tarn', theme: 'ice', dark: false, blizzard: false, hazard: 'thin-ice',
    intro: 'A lake frozen twice over. The ice holds — or it does not. Crampons decide.' },
  { name: 'Old Shrine Pass', theme: 'shrine', dark: false, blizzard: false, hazard: 'cursed',
    intro: 'A shrine older than the trail. The ground here remembers every pilgrim.' },
  { name: 'The Scree', theme: 'scree', dark: false, blizzard: false, hazard: 'rockfall',
    intro: 'A slope of sliding stone. Things hide in it. Step carefully.' },
  { name: 'Windcut Ridge', theme: 'ridge', dark: false, blizzard: true, hazard: 'wind',
    intro: 'Wind like a blade. Without a warm cloak the cold eats you alive.' },
  { name: 'The Hollow Peak', theme: 'summit', dark: false, blizzard: false, hazard: null,
    intro: 'The top of the world. Whatever the mountain called you for waits here.' },
];

// The seed picks exactly one quest. Each one names its objective, the tile
// it sits on, and what "done" looks like on the way back.
export const QUESTS = {
  relic: {
    id: 'relic',
    verb: 'Recover',
    name: 'the Ember Bell',
    short: 'Recover the Ember Bell',
    objective: 'Take the Ember Bell from the summit shrine, then walk home.',
    doneText: 'The Ember Bell is yours. Now walk home — the pass has changed.',
    boss: null,
    bossName: 'Stone Sentinel',
    bossIntro: 'A sentinel of stacked stone wakes as you lift the bell.',
  },
  curse: {
    id: 'curse',
    verb: 'Break',
    name: "the Pilgrim's Curse",
    short: "Break the Pilgrim's Curse",
    objective: 'Ring the summit bell with the ward charm in hand, then walk home.',
    doneText: 'The curse breaks like ice in spring. Now walk home.',
    boss: null,
    bossName: 'Hollow King',
    bossIntro: 'The Hollow King rises from the altar, wearing every pilgrim at once.',
  },
  beast: {
    id: 'beast',
    verb: 'Drive out',
    name: 'the White Maw',
    short: 'Drive out the White Maw',
    objective: 'Drive the White Maw from the summit, then walk home.',
    doneText: 'The White Maw flees howling into the storm. Now walk home.',
    boss: 'beast',
    bossName: 'the White Maw',
    bossIntro: 'The White Maw unfolds from the snow — teeth first, then the rest.',
  },
};

// Gear: what it is, what danger it opens, and where it can be found.
// `gates` names the hazard it beats; `passive` gear works by owning it.
export const GEAR = {
  torch: { name: 'Torch', glyph: 'i', color: '#ff9a3d',
    desc: 'Light in the dark. Sight 3 → 7, and wisps keep their distance.',
    gates: 'dark', passive: true },
  rope: { name: 'Rope', glyph: 'o', color: '#d8b28a',
    desc: 'Cross a crevasse at the plank bridges. Without it the gap is a wall.',
    gates: 'crevasse', passive: true },
  crampons: { name: 'Crampons', glyph: 'n', color: '#7fd4e6',
    desc: 'Spikes for the ice. Walk the Frozen Tarn without sliding or falling through.',
    gates: 'thin-ice', passive: true },
  cloak: { name: 'Warm Cloak', glyph: 'C', color: '#6bcBff',
    desc: 'The blizzard on Windcut Ridge cannot drain your warmth while you wear it.',
    gates: 'wind', passive: true },
  pick: { name: 'Climbing Pick', glyph: 'P', color: '#c9a7ff',
    desc: 'Clear rockfall (bump it with the pick) and climb the blocked passes.',
    gates: 'rockfall', passive: false },
  ward: { name: 'Ward Charm', glyph: 'w', color: '#ffd866',
    desc: 'Walk cursed ground unharmed, and ring the summit bell to break the curse.',
    gates: 'cursed', passive: true },
  knife: { name: 'Hunting Knife', glyph: 'K', color: '#e8e8e8',
    desc: 'Attack +2. A short blade, kept sharp for goats and worse.',
    gates: null, passive: true, atk: 2 },
  staff: { name: 'Iron-headed Staff', glyph: 'S', color: '#b8c7dd',
    desc: 'Attack +3 and knocks what you hit one tile back. Good for ledges.',
    gates: null, passive: true, atk: 3, knockback: true },
  flare: { name: 'Flare', glyph: '*', color: '#ff6b6b',
    desc: 'A thrown light (key 3, then a direction). Leopards and crows flee from it.',
    gates: null, passive: false, consumable: true },
};

// Consumables: key, heal, and what they do.
export const ITEMS = {
  bandage: { name: 'Bandage', key: '1', heal: 8, desc: 'Bind a wound: +8 HP.' },
  ration: { name: 'Ration', key: '2', heal: 4, warmth: 20, desc: 'Hard bread and tea: +4 HP, +20 warmth.' },
  flare: { name: 'Flare', key: '3', desc: 'Throw a burning light: scares leopards and crows.' },
  stone: { name: 'Stone', key: '4', desc: 'Throw it: the noise lures creatures to where it lands.' },
  herb: { name: 'Herb', key: '5', desc: 'Bitter mountain herb: cures poison.' },
};

// Creatures: glyph, colour, HP, attack, behaviour. `intent` is what the
// game tells the player a creature will do next — the tactical read.
export const CREATURES = {
  goat: { name: 'Mountain Goat', glyph: 'g', color: '#d8b28a', hp: 6, atk: 2,
    desc: 'Paws the ground, then charges in a straight line. Sidestep and it stumbles — or falls.',
    xp: 1 },
  crow: { name: 'Rock Crow', glyph: 'c', color: '#7a7f8c', hp: 3, atk: 1,
    desc: 'Flies over anything. Steals a ration if it can reach you.',
    xp: 1 },
  wisp: { name: 'Ice Wisp', glyph: 'w', color: '#a8d8ff', hp: 4, atk: 2,
    desc: 'A pale drift of cold. Torchlight keeps it away; darkness is its home.',
    xp: 1 },
  snake: { name: 'Scree Snake', glyph: 's', color: '#7ddc7d', hp: 4, atk: 2,
    desc: 'Hides in the scree until you are close. Its bite poisons.',
    xp: 1 },
  leopard: { name: 'Snow Leopard', glyph: 'L', color: '#e8c87a', hp: 8, atk: 3,
    desc: 'Stalks at a distance, pounces, retreats. A flare sends it running.',
    xp: 2 },
  pilgrim: { name: 'Cursed Pilgrim', glyph: 'p', color: '#b78ae6', hp: 6, atk: 2,
    desc: 'Walks the cursed ground forever. Its touch curses: max HP -2 until cleansed.',
    xp: 2 },
  boss: { name: 'the White Maw', glyph: 'B', color: '#ff4d6d', hp: 20, atk: 4,
    desc: 'Teeth first, then the rest. Rears back before a crushing blow — move.',
    xp: 5 },
};

// Clues. One TRUE clue per seed (it names the quest's real region and the
// gear that opens it); the false ones point at the wrong region or gear.
// The game never lies about which is which once you read it: a true clue
// says TRUE, a false one says FALSE in the log.
export const TRUE_CLUES = {
  relic: [
    'TRUE CLUE — "The Ember Bell waits beneath the Hollow Peak, past ice that only crampons cross."',
    'TRUE CLUE — "The bell sleeps at the summit shrine. The Tarn\'s ice is the only road — bring crampons."',
  ],
  curse: [
    'TRUE CLUE — "The curse breaks where the bell rings, and only a ward charm lets you stand on the cursed ground to ring it."',
    'TRUE CLUE — "Carry the ward charm to the summit. The cursed ground parts for it, and the bell answers it."',
  ],
  beast: [
    'TRUE CLUE — "The White Maw dens at the Hollow Peak. It fears fire — a flare turns it, and a staff keeps it off you."',
    'TRUE CLUE — "The beast nests at the top. Bring a flare: light makes it flinch, and that is when you strike."',
  ],
};
export const FALSE_CLUES = [
  'FALSE CLUE — "The relic is buried in the Mist Hollow, under the third pine." (The mountain lies.)',
  'FALSE CLUE — "The beast fears only cold iron — leave your torch behind." (The mountain lies.)',
  'FALSE CLUE — "The curse lifts if you sleep one night in the Frozen Tarn." (The mountain lies.)',
  'FALSE CLUE — "A short cut runs under Goat Crags. No rope is needed." (The mountain lies.)',
  'FALSE CLUE — "The summit bell rings itself at dawn. Just wait." (The mountain lies.)',
  'FALSE CLUE — "Feed the White Maw a ration and it will let you pass." (The mountain lies.)',
];

// Deaths, named by cause — the run's end says exactly what killed you.
export const DEATH_CAUSES = {
  slain: (name) => `Slain by ${name}`,
  frozen: 'Frozen on Windcut Ridge',
  crevasse: 'Lost to the crevasse',
  poison: 'Poisoned in the scree',
  cursed: 'Taken by the Pilgrim\'s Curse',
  fell: 'Fell through the thin ice',
};
