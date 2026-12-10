// Core game state and turn logic for When the Mountain Calls.
// Pure logic: no DOM, no window. The browser shell (main.js) and the
// headless tests both drive the game through this one object.
import { PLAYER_MAX_HP, PLAYER_ATK, WARMTH_MAX, WARMTH_BLIZZARD_DRAIN, WARMTH_FREEZE_HP, HIT_PLAYER, HIT_LEOPARD_DODGE } from './config.js';
import { GEAR, ITEMS, CREATURES, DEATH_CAUSES } from './data.js';
import { generateWorld, applyReturnChanges, tileAt, isWallTile, T, canEnter, creatureAt, cacheAt, clueAt } from './world.js';
import { createRandom } from './rng.js';
import { actCreature, intentOf, lureCreatures } from './ai.js';

export const PHASE = { TITLE: 'title', PLAY: 'play', HELP: 'help', OVER: 'over', WIN: 'win' };

export function createGame(seed) {
  const world = generateWorld(seed);
  const rng = createRandom(seed * 31 + 7);
  const game = {
    seed,
    world,
    rng,
    phase: PHASE.TITLE,
    regionIndex: 0,
    player: {
      x: 0, y: 0,
      hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP,
      warmth: WARMTH_MAX, poison: 0, cursed: false,
    },
    gear: {}, // owned gear ids -> true
    inventory: { bandage: 0, ration: 2, flare: 0, stone: 2, herb: 0 },
    turns: 0,
    kills: 0,
    cluesRead: [],
    trueClueFound: false,
    questDone: false,
    questDoneTurn: 0,
    flareLit: false,
    flareTurns: 0,
    flarePos: null,
    log: [],
    outcome: null,
    deathCause: null,
    visitedRegions: new Set([0]),
    stats: { damageTaken: 0, gearFound: 0, cluesRead: 0 },
    _throwAim: null, // awaiting a direction for a thrown item
  };

  game.region = world.regions[0];
  game.player.x = game.region.entry.x;
  game.player.y = game.region.entry.y;

  game.say = (msg) => {
    game.log.push(msg);
    if (game.log.length > 60) game.log.shift();
  };
  game.recentLog = (n) => game.log.slice(-n);

  // --- damage & death -------------------------------------------------
  game.hurtPlayer = (dmg, note, killerName) => {
    if (game.phase !== PHASE.PLAY) return;
    game.player.hp = Math.max(0, game.player.hp - dmg);
    game.stats.damageTaken += dmg;
    if (note) game.say(note);
    if (game.player.hp <= 0) game.die('slain', killerName || 'the mountain');
  };
  game.die = (cause, detail) => {
    if (game.phase === PHASE.OVER || game.phase === PHASE.WIN) return;
    game.phase = PHASE.OVER;
    const text = DEATH_CAUSES[cause];
    game.deathCause = typeof text === 'function' ? text(detail) : (text || 'Died in the mountains');
    game.say(`You died — ${game.deathCause}. The mountain keeps you.`);
  };

  game.killCreature = (creature, note) => {
    if (!creature.dead) {
      creature.dead = true;
      creature.hp = 0;
      game.kills += 1;
    }
    if (note) game.say(note);
  };

  // --- gear & items ---------------------------------------------------
  game.attackPower = () => {
    let atk = PLAYER_ATK;
    if (game.gear.knife) atk += GEAR.knife.atk;
    if (game.gear.staff) atk += GEAR.staff.atk;
    return atk;
  };

  game.takeCache = (cache) => {
    cache.opened = true;
    game.region.grid[cache.y][cache.x] = T.FLOOR;
    if (cache.gear) {
      game.gear[cache.gear] = true;
      game.stats.gearFound += 1;
      game.say(`You found ${GEAR[cache.gear].name}! ${GEAR[cache.gear].desc}`);
    } else if (cache.item) {
      game.inventory[cache.item] = (game.inventory[cache.item] || 0) + 1;
      game.say(`You found a ${ITEMS[cache.item].name}. (${game.inventory[cache.item]} in your pack.)`);
    }
  };

  game.readClue = (clue) => {
    clue.read = true;
    game.region.grid[clue.y][clue.x] = T.FLOOR;
    game.cluesRead.push(clue.text);
    game.stats.cluesRead += 1;
    if (clue.true) {
      game.trueClueFound = true;
      game.say(clue.text);
      game.say('This one rings true. The other stones lie — trust this one.');
    } else {
      game.say(clue.text);
    }
  };

  game.useItem = (key) => {
    const entry = Object.entries(ITEMS).find(([, v]) => v.key === key);
    if (!entry) return false;
    const [id, def] = entry;
    if (id === 'flare' || id === 'stone') {
      if ((game.inventory[id] || 0) <= 0) { game.say(`No ${def.name} left.`); return false; }
      game._throwAim = id;
      game.say(`${def.name}: choose a direction to throw (arrow keys).`);
      return true;
    }
    if ((game.inventory[id] || 0) <= 0) { game.say(`No ${def.name} left.`); return false; }
    if (id === 'bandage') {
      if (game.player.hp >= game.player.maxHp) { game.say('You are already at full health.'); return false; }
      game.inventory.bandage -= 1;
      game.player.hp = Math.min(game.player.maxHp, game.player.hp + def.heal);
      game.say(`You bind your wounds. +${def.heal} HP.`);
    } else if (id === 'ration') {
      game.inventory.ration -= 1;
      game.player.hp = Math.min(game.player.maxHp, game.player.hp + def.heal);
      game.player.warmth = Math.min(WARMTH_MAX, game.player.warmth + def.warmth);
      game.say(`You eat. +${def.heal} HP, +${def.warmth} warmth.`);
    } else if (id === 'herb') {
      if (!game.player.poison) { game.say('You are not poisoned.'); return false; }
      game.inventory.herb -= 1;
      game.player.poison = 0;
      game.say('The bitter herb burns the poison out.');
    }
    game.endTurn();
    return true;
  };

  game.throwItem = (dx, dy) => {
    const id = game._throwAim;
    game._throwAim = null;
    if (!id) return false;
    if ((game.inventory[id] || 0) <= 0) return false;
    game.inventory[id] -= 1;
    // It lands up to 3 tiles away, in the thrown direction.
    let x = game.player.x;
    let y = game.player.y;
    for (let i = 0; i < 3; i += 1) {
      const nx = x + dx;
      const ny = y + dy;
      if (isWallTile(tileAt(game.region, nx, ny))) break;
      x = nx;
      y = ny;
    }
    if (id === 'flare') {
      game.flareLit = true;
      game.flareTurns = 8;
      game.flarePos = { x, y };
      game.say('The flare bursts into red light. Leopards and crows will not come near it.');
    } else {
      game.say('The stone clatters off the rocks.');
      lureCreatures(game, x, y);
    }
    game.endTurn();
    return true;
  };

  // --- movement & combat ----------------------------------------------
  game.tryMove = (dx, dy) => {
    if (game.phase !== PHASE.PLAY) return false;
    if (game._throwAim) return game.throwItem(dx, dy);
    const nx = game.player.x + dx;
    const ny = game.player.y + dy;
    const foe = creatureAt(game.region, nx, ny);
    if (foe) {
      game.attack(foe, dx, dy);
      return true;
    }
    const check = canEnter(game.region, nx, ny, game.gear);
    if (!check.ok) {
      if (tileAt(game.region, nx, ny) === T.ROCKFALL && game.gear.pick) {
        game.region.grid[ny][nx] = T.FLOOR;
        game.say('Your pick bites into the rockfall — the way is clear.');
        game.endTurn();
        return true;
      }
      game.say(check.why);
      return false; // a blocked move is not a turn
    }
    game.player.x = nx;
    game.player.y = ny;
    game.afterStep();
    return true;
  };

  game.attack = (foe, dx, dy) => {
    const def = CREATURES[foe.kind];
    const staggered = foe.state === 'staggered';
    let dmg = game.attackPower();
    if (staggered) dmg *= 2;
    if (foe.kind === 'leopard' && game.rng.chance(HIT_LEOPARD_DODGE / 100)) {
      game.say('The leopard twists aside — your blow misses!');
    } else if (game.rng.chance(HIT_PLAYER / 100)) {
      foe.hp -= dmg;
      game.say(`You hit the ${def.name} for ${dmg}.${staggered ? ' It was staggered — double damage!' : ''}`);
      if (game.gear.staff) {
        const nx = foe.x + dx;
        const ny = foe.y + dy;
        const ch = tileAt(game.region, nx, ny);
        if (!isWallTile(ch) && ch !== T.ROCKFALL && !creatureAt(game.region, nx, ny) && !(nx === game.player.x && ny === game.player.y)) {
          foe.x = nx;
          foe.y = ny;
          game.say('Your staff knocks it a tile back.');
        }
      }
      if (foe.hp <= 0) {
        game.killCreature(foe, `The ${def.name} falls.`);
        if (foe.kind === 'boss') game.completeQuest('beast');
      }
    } else {
      game.say(`You swing at the ${def.name} — and miss.`);
    }
    game.endTurn();
  };

  game.afterStep = () => {
    const { x, y } = game.player;
    const ch = tileAt(game.region, x, y);
    // Pick up what is underfoot.
    const cache = cacheAt(game.region, x, y);
    if (cache) game.takeCache(cache);
    const clue = clueAt(game.region, x, y);
    if (clue) game.readClue(clue);
    // Cursed ground bites without a ward.
    if (ch === T.CURSED && !game.gear.ward) {
      game.player.hp = Math.max(0, game.player.hp - 1);
      game.stats.damageTaken += 1;
      game.say('The cursed ground burns your feet. (-1 HP — a ward charm would stop this.)');
      if (game.player.hp <= 0) { game.die('cursed'); return; }
    }
    // Campfire: rest and warm up.
    const nearFire = game.region.fires.some((f) => Math.abs(f.x - x) + Math.abs(f.y - y) <= 1);
    if (nearFire) {
      game.player.warmth = Math.min(WARMTH_MAX, game.player.warmth + 5);
      if (game.player.hp < game.player.maxHp) {
        game.player.hp = Math.min(game.player.maxHp, game.player.hp + 1);
        game.say('The campfire warms you. +1 HP, +5 warmth.');
      }
    }
    // Region exits.
    if (ch === T.DOWN) game.changeRegion(game.regionIndex + 1);
    else if (ch === T.UP) game.changeRegion(game.regionIndex - 1);
    else if (ch === T.SHRINE) game.useShrine();
    game.endTurn();
  };

  game.changeRegion = (next) => {
    if (next < 0 || next >= game.world.regions.length) return;
    const goingDown = next > game.regionIndex;
    game.regionIndex = next;
    game.region = game.world.regions[next];
    // Going down the pass you arrive at the entry stair; coming back up
    // you arrive at the exit stair — the way back starts where you left it.
    const dest = goingDown ? game.region.entry : game.region.exit;
    game.player.x = dest.x;
    game.player.y = dest.y;
    game.visitedRegions.add(next);
    const def = game.world.regions[next];
    game.say(`— Region ${next + 1}/9: ${def.name} —`);
    game.say(def.intro || '');
    if (next === 8 && !game.questDone) game.say('The summit. Whatever the mountain called you for is here.');
  };

  game.useShrine = () => {
    const q = game.world.quest;
    if (game.questDone) {
      game.say('The shrine is quiet now. The way home is the way you came.');
      return;
    }
    if (q.id === 'relic') {
      game.say('The Ember Bell sits in the shrine, still warm after a thousand winters.');
      game.completeQuest('relic');
    } else if (q.id === 'curse') {
      if (!game.gear.ward) {
        game.say('The bell will not ring for you — the cursed ground claws at your feet. Bring the ward charm.');
        return;
      }
      game.say('You lift the ward charm and ring the bell. The curse shatters like spring ice.');
      game.completeQuest('curse');
    } else if (q.id === 'beast') {
      game.say('The White Maw\'s lair is empty — drive it out first. It is close.');
    }
  };

  game.completeQuest = (kind) => {
    if (game.questDone) return;
    // The relic quest completes at the shrine; the beast quest when the
    // boss falls; the curse quest when the bell is rung.
    game.questDone = true;
    game.questDoneTurn = game.turns;
    const notes = applyReturnChanges(game.world);
    game.say(game.world.quest.doneText);
    game.say('THE PASS HAS CHANGED. The way back is not the way in.');
    for (const n of notes) game.say(n);
    // A sentinel wakes for the relic, a king for the curse.
    if (kind === 'relic' || kind === 'curse') {
      const bossKind = 'boss';
      const bx = game.region.exit.x;
      const by = game.region.exit.y - 1;
      if (!creatureAt(game.region, bx, by)) {
        game.region.creatures.push({ kind: bossKind, x: bx, y: by, hp: CREATURES.boss.hp, state: 'wander', turns: 0, hidden: false });
        game.say(game.world.quest.bossIntro);
        game.say('Defeat it, then walk home.');
      }
    }
  };

  // --- the turn --------------------------------------------------------
  game.endTurn = () => {
    if (game.phase !== PHASE.PLAY) return;
    game.turns += 1;
    // Poison ticks.
    if (game.player.poison > 0) {
      game.player.poison -= 1;
      game.player.hp = Math.max(0, game.player.hp - 1);
      game.stats.damageTaken += 1;
      game.say('Poison burns. (-1 HP)');
      if (game.player.hp <= 0) { game.die('poison'); return; }
    }
    // Blizzard drains warmth; freezing drains HP.
    if (game.region.blizzard && !game.gear.cloak) {
      game.player.warmth = Math.max(0, game.player.warmth - WARMTH_BLIZZARD_DRAIN);
      if (game.player.warmth === 0) {
        game.player.hp = Math.max(0, game.player.hp - WARMTH_FREEZE_HP);
        game.stats.damageTaken += WARMTH_FREEZE_HP;
        game.say('You are freezing. (-1 HP — find a cloak, a fire, or eat.)');
        if (game.player.hp <= 0) { game.die('frozen'); return; }
      }
    }
    // The flare burns down.
    if (game.flareLit) {
      game.flareTurns -= 1;
      if (game.flareTurns <= 0) { game.flareLit = false; game.flarePos = null; }
    }
    // The creatures take their turns.
    for (const creature of [...game.region.creatures]) {
      if (game.phase !== PHASE.PLAY) break;
      if (creature.hp > 0) actCreature(game, creature);
    }
    // Winning: quest done and back at the trailhead's entry stair — home.
    if (game.phase !== PHASE.PLAY) return;
    if (game.questDone && game.regionIndex === 0) {
      const atHome = game.player.x === game.region.entry.x && game.player.y === game.region.entry.y;
      if (atHome && game.turns > game.questDoneTurn) {
        game.phase = PHASE.WIN;
        game.outcome = `Quest complete: ${game.world.quest.short}. You walked the whole pass and came home.`;
        game.say('You are home. The mountain lets you go — this time.');
      }
    }
  };

  // --- flow ------------------------------------------------------------
  game.start = () => {
    game.phase = PHASE.PLAY;
    game.say(`Seed ${game.seed}. Quest: ${game.world.quest.short}.`);
    game.say('Region 1/9: Trailhead Meadow. Find gear, read the cairns, mind the goats.');
    game.say('Move with arrows / WASD / HJKL. E reads a cairn or uses the shrine. 1-5 use items. H for help.');
  };

  // Nearby creatures with their intents, for the HUD.
  game.nearbyIntents = () => {
    const out = [];
    for (const c of game.region.creatures) {
      if (c.hp <= 0) continue;
      const d = Math.abs(c.x - game.player.x) + Math.abs(c.y - game.player.y);
      if (d <= 8) {
        const dir = c.x > game.player.x ? 'E' : c.x < game.player.x ? 'W' : '';
        const dir2 = c.y > game.player.y ? 'S' : c.y < game.player.y ? 'N' : '';
        out.push({ name: CREATURES[c.kind].name, glyph: CREATURES[c.kind].glyph, dist: d, dir: dir2 + dir, intent: intentOf(game, c), hidden: c.hidden });
      }
    }
    return out.sort((a, b) => a.dist - b.dist).slice(0, 4);
  };

  return game;
}
