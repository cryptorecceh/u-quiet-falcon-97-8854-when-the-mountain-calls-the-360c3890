// Enemy behaviour for When the Mountain Calls.
// Every creature announces its intent a turn before it acts — the game
// tells you what is coming, and the tactical choice is what you do about
// it. Nothing here touches the DOM; it works on the game state.
import { CREATURES } from './data.js';
import { tileAt, isWallTile, T, canEnter, creatureAt } from './world.js';

// Breadth-first steps from (sx, sy) toward (tx, ty) on tiles the creature
// can cross. Creatures fly over crevasses (crows) or walk the floor;
// none of them crosses rockfall, walls or the summit shrine.
function bfsStep(region, sx, sy, tx, ty, flies) {
  const key = (x, y) => `${x},${y}`;
  const prev = new Map();
  const seen = new Set([key(sx, sy)]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === tx && cur.y === ty) {
      let node = cur;
      while (prev.get(key(node.x, node.y)) && !(prev.get(key(node.x, node.y)).x === sx && prev.get(key(node.x, node.y)).y === sy)) {
        node = prev.get(key(node.x, node.y));
      }
      return { dx: Math.sign(node.x - sx), dy: Math.sign(node.y - sy) };
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (seen.has(key(nx, ny))) continue;
      const ch = tileAt(region, nx, ny);
      if (isWallTile(ch) || ch === T.ROCKFALL || ch === T.SHRINE) continue;
      if (!flies && ch === T.CREVASSE) continue;
      if (!flies && ch === T.ICE && region.hazard.kind === 'crevasse') continue;
      seen.add(key(nx, ny));
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

function dist(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function clearLine(region, x0, y0, x1, y1) {
  // Straight lines only (same row or column): any wall in between blocks it.
  if (x0 !== x1 && y0 !== y1) return false;
  const dx = Math.sign(x1 - x0);
  const dy = Math.sign(y1 - y0);
  let x = x0 + dx;
  let y = y0 + dy;
  while (x !== x1 || y !== y1) {
    if (isWallTile(tileAt(region, x, y))) return false;
    x += dx;
    y += dy;
  }
  return true;
}

// What the creature will do next turn, in words the player can act on.
export function intentOf(game, creature) {
  const player = game.player;
  const d = dist(creature.x, creature.y, player.x, player.y);
  switch (creature.kind) {
    case 'goat': {
      if (creature.state === 'aim') return 'will CHARGE in a straight line — sidestep!';
      if ((creature.x === player.x || creature.y === player.y) && d <= 5 && clearLine(game.region, creature.x, creature.y, player.x, player.y)) {
        return 'is pawing the ground — it will charge next turn';
      }
      return d <= 6 ? 'is watching you' : 'is grazing';
    }
    case 'crow':
      return d <= 1 ? 'will peck — or steal a ration' : d <= 6 ? 'is circling overhead' : 'is perched';
    case 'wisp':
      return game.gear.torch && d <= 7 ? 'shies from your torchlight' : d <= 4 ? 'is drifting toward you — it drains warmth' : 'is drifting';
    case 'snake':
      return creature.hidden ? 'something moves in the scree…' : d <= 1 ? 'will strike — its bite poisons' : 'is coiled, watching';
    case 'leopard':
      if (creature.state === 'pounce') return 'is crouched to POUNCE — move or light a flare!';
      return d <= 4 ? 'is stalking you' : 'is a shadow in the snow';
    case 'pilgrim':
      return d <= 1 ? 'will touch you — its touch curses (max HP -2)' : d <= 5 ? 'is shambling toward you' : 'is praying to nothing';
    case 'boss': {
      if (creature.state === 'windup') return 'REARS BACK — a crushing blow is coming! MOVE.';
      if (creature.state === 'staggered') return 'is staggered — hit it now, it takes double';
      return d <= 2 ? 'is circling for a blow' : 'is waiting at the summit';
    }
    default:
      return 'is waiting';
  }
}

// One enemy turn. `game` carries the world, the player, the gear and a
// `say` log function. Returns nothing; damage and deaths go through
// game.hurtPlayer / game.killCreature so the log stays in one place.
export function actCreature(game, creature) {
  const region = game.region;
  const player = game.player;
  if (creature.hp <= 0) return;
  creature.turns += 1;
  const d = dist(creature.x, creature.y, player.x, player.y);
  const def = CREATURES[creature.kind];

  const tryMove = (nx, ny) => {
    if (nx === player.x && ny === player.y) return false;
    if (creatureAt(region, nx, ny)) return false;
    const ch = tileAt(region, nx, ny);
    if (isWallTile(ch) || ch === T.ROCKFALL || ch === T.SHRINE) return false;
    if (creature.kind !== 'crow' && ch === T.CREVASSE) return false;
    if (creature.kind !== 'crow' && ch === T.ICE && region.hazard.kind === 'crevasse') return false;
    creature.x = nx;
    creature.y = ny;
    return true;
  };
  const stepToward = () => {
    const step = bfsStep(region, creature.x, creature.y, player.x, player.y, creature.kind === 'crow');
    if (step) tryMove(creature.x + step.dx, creature.y + step.dy);
  };
  const hitPlayer = (dmg, note) => {
    game.hurtPlayer(dmg, `${def.name} ${note}`, def.name);
  };

  switch (creature.kind) {
    case 'goat': {
      if (creature.state === 'aim') {
        // Charge in a straight line toward where the player was.
        const dx = creature.aimDx;
        const dy = creature.aimDy;
        creature.state = 'wander';
        for (let i = 0; i < 3; i += 1) {
          const nx = creature.x + dx;
          const ny = creature.y + dy;
          const ch = tileAt(region, nx, ny);
          if (ch === T.CREVASSE || (ch === T.ICE && region.hazard.kind === 'crevasse')) {
            game.killCreature(creature, 'The goat charges straight into the crevasse and is gone!');
            return;
          }
          if (isWallTile(ch) || ch === T.ROCKFALL || ch === T.SHRINE) {
            creature.hp -= 2;
            creature.state = 'staggered';
            game.say('The goat slams into the rock and stumbles — it is staggered!');
            if (creature.hp <= 0) game.killCreature(creature, 'The goat breaks its neck on the rock.');
            return;
          }
          if (nx === player.x && ny === player.y) {
            hitPlayer(def.atk, 'gores you as it charges past.');
            creature.x = nx;
            creature.y = ny;
            return;
          }
          if (creatureAt(region, nx, ny)) return;
          creature.x = nx;
          creature.y = ny;
        }
        return;
      }
      if (creature.state === 'staggered') {
        creature.state = 'wander';
        return; // a staggered goat loses its turn
      }
      if ((creature.x === player.x || creature.y === player.y) && d <= 5 && clearLine(region, creature.x, creature.y, player.x, player.y)) {
        creature.state = 'aim';
        creature.aimDx = Math.sign(player.x - creature.x);
        creature.aimDy = Math.sign(player.y - creature.y);
        game.say('The goat paws the ground and lowers its horns — it will charge!');
        return;
      }
      if (d <= 6) stepToward();
      return;
    }
    case 'crow': {
      if (d <= 1) {
        if (game.inventory.ration > 0 && !game.rng.chance(0.5)) {
          game.inventory.ration -= 1;
          game.say('The crow snatches a ration from your pack and flaps away!');
        } else {
          hitPlayer(def.atk, 'pecks at you.');
        }
        return;
      }
      if (d <= 7) stepToward();
      return;
    }
    case 'wisp': {
      // Torchlight repels it: it will not close within the light.
      if (game.gear.torch && d <= 7) {
        const away = bfsStep(region, creature.x, creature.y, player.x + (creature.x - player.x) * 2, player.y + (creature.y - player.y) * 2, false);
        if (away) tryMove(creature.x + away.dx, creature.y + away.dy);
        return;
      }
      if (d <= 1) {
        hitPlayer(def.atk, 'brushes you — the cold bites deep.');
        game.player.warmth = Math.max(0, game.player.warmth - 5);
        return;
      }
      if (d <= 5) stepToward();
      return;
    }
    case 'snake': {
      if (creature.hidden) {
        if (d <= 2) {
          creature.hidden = false;
          game.say('A scree snake uncoils beside you!');
        }
        return;
      }
      if (d <= 1) {
        hitPlayer(def.atk, 'bites you — venom burns in the wound.');
        game.player.poison = 3;
        return;
      }
      if (d <= 4) stepToward();
      return;
    }
    case 'leopard': {
      if (creature.state === 'pounce') {
        creature.state = 'retreat';
        // Two quick steps at the player, then it is gone.
        for (let i = 0; i < 2; i += 1) {
          if (dist(creature.x, creature.y, player.x, player.y) <= 1) break;
          const step = bfsStep(region, creature.x, creature.y, player.x, player.y, false);
          if (!step) break;
          if (!tryMove(creature.x + step.dx, creature.y + step.dy)) break;
        }
        if (dist(creature.x, creature.y, player.x, player.y) <= 1) hitPlayer(def.atk, 'pounces and rakes you!');
        return;
      }
      if (creature.state === 'retreat') {
        creature.state = 'wander';
        const away = bfsStep(region, creature.x, creature.y, player.x + (creature.x - player.x) * 2, player.y + (creature.y - player.y) * 2, false);
        if (away) tryMove(creature.x + away.dx, creature.y + away.dy);
        return;
      }
      if (game.flareLit && d <= 5) {
        game.say('The leopard flinches from the flare and melts into the snow.');
        const away = bfsStep(region, creature.x, creature.y, player.x + (creature.x - player.x) * 3, player.y + (creature.y - player.y) * 3, false);
        if (away) tryMove(creature.x + away.dx, creature.y + away.dy);
        return;
      }
      if (d <= 4) {
        creature.state = 'pounce';
        game.say('The snow leopard crouches low — it will pounce!');
        return;
      }
      if (d <= 7) stepToward();
      return;
    }
    case 'pilgrim': {
      if (d <= 1) {
        hitPlayer(def.atk, 'lays a cold hand on you.');
        if (!game.gear.ward && !game.player.cursed) {
          game.player.cursed = true;
          game.player.maxHp -= 2;
          game.say('The curse sinks in: your max HP falls by 2. A ward charm would have stopped it.');
        }
        return;
      }
      if (d <= 5) stepToward();
      return;
    }
    case 'boss': {
      if (creature.state === 'windup') {
        creature.state = 'wander';
        creature.swings = (creature.swings || 0) + 1;
        // The crushing blow lands where the player WAS standing — and
        // next to it. Moving away dodges it entirely.
        if (dist(creature.x, creature.y, player.x, player.y) <= 2) {
          hitPlayer(6, 'is crushed by the White Maw\'s blow!');
        } else {
          game.say('The White Maw\'s blow smashes the ground where you stood.');
        }
        return;
      }
      if (creature.state === 'staggered') {
        creature.state = 'wander';
        return;
      }
      if (d <= 1) {
        creature.swings = (creature.swings || 0) + 1;
        if (creature.swings % 3 === 0) {
          creature.state = 'windup';
          game.say('The White Maw rears back, jaws wide — a crushing blow is coming! MOVE.');
        } else {
          hitPlayer(def.atk, 'slashes you.');
        }
        return;
      }
      stepToward();
      return;
    }
    default:
      if (d <= 6) stepToward();
  }
}

// A stone's noise pulls creatures toward where it landed.
export function lureCreatures(game, x, y) {
  for (const creature of game.region.creatures) {
    if (creature.hp <= 0 || creature.kind === 'boss') continue;
    if (dist(creature.x, creature.y, x, y) <= 6) {
      const step = bfsStep(game.region, creature.x, creature.y, x, y, creature.kind === 'crow');
      if (step) {
        const nx = creature.x + step.dx;
        const ny = creature.y + step.dy;
        if (!(nx === game.player.x && ny === game.player.y) && !creatureAt(game.region, nx, ny)) {
          creature.x = nx;
          creature.y = ny;
        }
      }
    }
  }
}
