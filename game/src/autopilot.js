// Autopilot for When the Mountain Calls.
// It plays the real game with legal moves only — the same key presses a
// human would make — so the screenshots are frames a real run produces,
// and a full autopilot win proves the game is winnable. Nothing here
// touches the DOM; the headless tests drive the same code.
import { MAP_W, MAP_H } from './config.js';
import { CREATURES } from './data.js';
import { tileAt, isWallTile, T, canEnter, creatureAt } from './world.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Cheapest path from (sx, sy) to any tile satisfying `isGoal`, over tiles
// the player can enter with the current gear. Cursed ground costs extra
// (the pilot would rather walk around it); enemy tiles are blocked — the
// pilot fights what stands in the corridor instead. Returns a list of
// steps ([dx, dy] pairs), or null when nothing reaches the goal.
export function findPath(game, sx, sy, isGoal) {
  const key = (x, y) => `${x},${y}`;
  const cost = new Map([[key(sx, sy), 0]]);
  const prev = new Map();
  const open = [{ x: sx, y: sy, c: 0 }];
  const inOpen = new Set([key(sx, sy)]);
  const visited = new Set();
  while (open.length > 0) {
    // Cheapest first (the maps are tiny; a linear scan is fine).
    let best = 0;
    for (let i = 1; i < open.length; i += 1) if (open[i].c < open[best].c) best = i;
    const cur = open.splice(best, 1)[0];
    inOpen.delete(key(cur.x, cur.y));
    if (visited.has(key(cur.x, cur.y))) continue;
    visited.add(key(cur.x, cur.y));
    if (isGoal(cur.x, cur.y) && !(cur.x === sx && cur.y === sy)) {
      const steps = [];
      let node = cur;
      while (!(node.x === sx && node.y === sy)) {
        const p = prev.get(key(node.x, node.y));
        steps.unshift([node.x - p.x, node.y - p.y]);
        node = p;
      }
      return steps;
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const k = key(nx, ny);
      if (visited.has(k) || inOpen.has(k)) continue;
      const ch = tileAt(game.region, nx, ny);
      if (isWallTile(ch) || ch === T.CREVASSE) continue;
      if (ch === T.ROCKFALL && !game.gear.pick) continue;
      if (ch === T.ICE && game.region.hazard.kind === 'crevasse' && !game.gear.rope) continue;
      if (ch === T.ICE && game.region.hazard.kind !== 'crevasse' && !game.gear.crampons) continue;
      // A creature in the way is not a wall: the pilot walks up to it and
      // fights. It just costs more than an empty tile.
      const foeHere = creatureAt(game.region, nx, ny);
      const stepCost = (ch === T.CURSED && !game.gear.ward ? 8 : 1) + (foeHere ? 6 : 0);
      const nc = cur.c + stepCost;
      if (!cost.has(k) || nc < cost.get(k)) {
        cost.set(k, nc);
        prev.set(k, cur);
        open.push({ x: nx, y: ny, c: nc });
        inOpen.add(k);
      }
    }
  }
  return null;
}

// A straight step toward a creature: the axis with the greater distance,
// so a bump lands on whatever stands between you and it (a crow in the
// way gets hit, not walked around). Falls back to null when a wall
// blocks that axis, so the caller can path around instead.
function stepTowardCreature(game, tx, ty) {
  const p = game.player;
  const dx = Math.sign(tx - p.x);
  const dy = Math.sign(ty - p.y);
  const step = Math.abs(tx - p.x) >= Math.abs(ty - p.y) ? [dx, 0] : [0, dy];
  const other = step[0] !== 0 ? [0, dy] : [dx, 0];
  if (canEnter(game.region, p.x + step[0], p.y + step[1], game.gear).ok) return step;
  // The other axis is only a real alternative when it actually moves.
  if ((other[0] !== 0 || other[1] !== 0) && canEnter(game.region, p.x + other[0], p.y + other[1], game.gear).ok) return other;
  return null;
}

function adjacentFoe(game) {
  for (const [dx, dy] of DIRS) {
    const foe = creatureAt(game.region, game.player.x + dx, game.player.y + dy);
    if (foe) return { foe, dx, dy };
  }
  return null;
}

// One autopilot action. Returns 'moved' | 'attacked' | 'used' | 'waited' |
// 'done' (the run ended) | 'stuck'.
const recentPositions = new WeakMap();

export function autopilotStep(game) {
  if (game.phase !== 'play') return 'done';
  const p = game.player;

  // Survival first: poison, low HP, freezing.
  if (p.poison > 0 && game.inventory.herb > 0) { game.useItem('5'); return 'used'; }
  if (p.hp <= 12 && game.inventory.bandage > 0) { game.useItem('1'); return 'used'; }
  if (p.hp <= 16 && p.warmth <= 20 && game.inventory.ration > 0) { game.useItem('2'); return 'used'; }
  if (p.hp <= 12 && game.inventory.ration > 0 && game.inventory.bandage === 0) { game.useItem('2'); return 'used'; }

  // Rest at a campfire when hurt: the fire heals +1 a turn, and a rested
  // adventurer survives the summit. Only when this region has a fire and
  // nothing is close enough to hit you while you rest.
  const foeClose = game.region.creatures.some((c) => c.hp > 0 && Math.abs(c.x - p.x) + Math.abs(c.y - p.y) <= 2);
  if (p.hp <= 14 && !foeClose && game.region.fires.length > 0) {
    const fire = game.region.fires[0];
    const fd = Math.abs(fire.x - p.x) + Math.abs(fire.y - p.y);
    if (fd <= 1) {
      game.tryMove(0, 0); // wait a turn by the fire
      return 'moved';
    }
    const toFire = findPath(game, p.x, p.y, (x, y) => Math.abs(x - fire.x) + Math.abs(y - fire.y) <= 1);
    if (toFire && toFire.length > 0 && toFire.length <= 12) {
      game.tryMove(toFire[0][0], toFire[0][1]);
      return 'moved';
    }
  }

  // A creature shadowing you at close range is not something to walk
  // around: it will mirror your column forever and the pathfinder will
  // ping-pong. Step up to it and fight instead. The boss counts too when
  // you are healthy enough to face it — running from it just lets it
  // hit you from behind while you walk away. Crows do not count: they
  // fly, and chasing one is a walk the crow always wins.
  const nearFoe = game.region.creatures
    .filter((c) => c.hp > 0 && c.kind !== 'crow' && Math.abs(c.x - p.x) + Math.abs(c.y - p.y) <= 3 && (c.kind !== 'boss' || p.hp > 10))
    .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0];
  if (nearFoe) {
    const adj = DIRS.find(([dx, dy]) => p.x + dx === nearFoe.x && p.y + dy === nearFoe.y);
    if (adj) {
      game.tryMove(adj[0], adj[1]);
      return 'attacked';
    }
    // Close in: a straight step at it — a crow between you and it gets
    // hit, not walked around. When no straight step exists (a wall stands
    // between you), leave it alone and walk on: pathing around to fight
    // something behind a wall just makes the pilot pace back and forth.
    const direct = stepTowardCreature(game, nearFoe.x, nearFoe.y);
    if (direct) { game.tryMove(direct[0], direct[1]); return 'moved'; }
  }

  // Stuck detector, checked EARLY: if this tile keeps coming back, the
  // plan is looping (a shadowing creature, a flipping path). Break it by
  // fighting the nearest creature instead of pathing.
  const trail = recentPositions.get(game) || [];
  trail.push(`${p.x},${p.y}`);
  if (trail.length > 8) trail.shift();
  recentPositions.set(game, trail);
  const repeats = trail.filter((t) => t === `${p.x},${p.y}`).length;
  if (repeats >= 3) {
    const nearest = game.region.creatures
      .filter((c) => c.hp > 0 && c.kind !== 'crow')
      .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0];
    if (nearest) {
      const direct = stepTowardCreature(game, nearest.x, nearest.y);
      if (direct) { game.tryMove(direct[0], direct[1]); return 'moved'; }
      const step = findPath(game, p.x, p.y, (x, y) => x === nearest.x && y === nearest.y);
      if (step && step.length > 0) {
        game.tryMove(step[0][0], step[0][1]);
        return 'moved';
      }
    }
  }

  // A goat is about to charge down your line: sidestep — but only while
  // it is still at range. Next to you, the answer is your blade, not
  // your feet (otherwise the pilot dances around the goat forever).
  const aiming = game.region.creatures.find((c) => c.kind === 'goat' && c.state === 'aim' && c.hp > 0);
  if (aiming && Math.abs(aiming.x - p.x) + Math.abs(aiming.y - p.y) > 1) {
    const dx = aiming.aimDx;
    const dy = aiming.aimDy;
    const sidesteps = dx !== 0 ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
    for (const [sx, sy] of sidesteps) {
      const nx = p.x + sx;
      const ny = p.y + sy;
      if (canEnter(game.region, nx, ny, game.gear).ok && !creatureAt(game.region, nx, ny)) {
        game.tryMove(sx, sy);
        return 'moved';
      }
    }
  }

  // The boss is winding up a crushing blow: get out of range.
  const boss = game.region.creatures.find((c) => c.kind === 'boss' && c.hp > 0);
  if (boss && boss.state === 'windup') {
    const away = DIRS.map(([dx, dy]) => [dx, dy])
      .filter(([dx, dy]) => canEnter(game.region, p.x + dx, p.y + dy, game.gear).ok && !creatureAt(game.region, p.x + dx, p.y + dy))
      .sort((a, b) => {
        const da = Math.abs(p.x + a[0] - boss.x) + Math.abs(p.y + a[1] - boss.y);
        const db = Math.abs(p.x + b[0] - boss.x) + Math.abs(p.y + b[1] - boss.y);
        return db - da;
      });
    if (away.length > 0) { game.tryMove(away[0][0], away[0][1]); return 'moved'; }
  }

  // Fight what is next to you — unless it is a boss at full strength and
  // you are hurt, in which case step back and heal first.
  const adj = adjacentFoe(game);
  if (adj) {
    if (adj.foe.kind === 'boss' && p.hp <= 8 && game.inventory.bandage > 0) { game.useItem('1'); return 'used'; }
    game.tryMove(adj.dx, adj.dy);
    return 'attacked';
  }

  // A leopard is crouched to pounce: a flare turns it.
  const pouncer = game.region.creatures.find((c) => c.kind === 'leopard' && c.state === 'pounce' && c.hp > 0);
  if (pouncer && game.inventory.flare > 0) {
    const dx = Math.sign(pouncer.x - p.x);
    const dy = Math.sign(pouncer.y - p.y);
    game.useItem('3');
    if (game._throwAim) { game.throwItem(dx, dy); return 'used'; }
  }

  // Pick a destination, in priority order.
  const region = game.region;
  let steps = null;
  const goTo = (isGoal) => findPath(game, p.x, p.y, isGoal);

  if (game.questDone) {
    // Walk home: up through the regions, then onto the trailhead stair.
    if (game.regionIndex === 0) {
      steps = goTo((x, y) => x === region.entry.x && y === region.entry.y);
    } else {
      steps = goTo((x, y) => tileAt(region, x, y) === T.UP);
    }
  } else if (game.regionIndex === 8) {
    // The summit: the shrine, or the beast.
    const bossAlive = game.region.creatures.find((c) => c.kind === 'boss' && c.hp > 0);
    if (bossAlive && game.world.questId === 'beast') {
      steps = goTo((x, y) => Math.abs(x - bossAlive.x) + Math.abs(y - bossAlive.y) === 1);
    } else if (game.world.questId === 'beast' && bossAlive) {
      steps = goTo((x, y) => Math.abs(x - bossAlive.x) + Math.abs(y - bossAlive.y) === 1);
    } else {
      steps = goTo((x, y) => tileAt(region, x, y) === T.SHRINE);
    }
  } else {
    // Outbound: sweep this region's caches and clue stones, then go down.
    const cache = region.caches.find((c) => !c.opened);
    if (cache) steps = goTo((x, y) => x === cache.x && y === cache.y);
    if (!steps) {
      const clue = region.clues.find((c) => !c.read);
      if (clue) steps = goTo((x, y) => x === clue.x && y === clue.y);
    }
    if (!steps) steps = goTo((x, y) => tileAt(region, x, y) === T.DOWN);
  }

  if (steps && steps.length > 0) {
    const [dx, dy] = steps[0];
    // A rockfall with the pick in hand: bump it to clear it.
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (tileAt(region, nx, ny) === T.ROCKFALL && game.gear.pick) {
      game.tryMove(dx, dy);
      return 'moved';
    }
    if (game.tryMove(dx, dy)) return 'moved';
  }

  // No path: something stands in the corridor. Attack it, or wait.
  const foe2 = adjacentFoe(game);
  if (foe2) { game.tryMove(foe2.dx, foe2.dy); return 'attacked'; }
  // Last resort: a random legal step, so the pilot never freezes.
  // Never wander onto a stair by accident — that just bounces regions.
  const legal = DIRS.filter(([dx, dy]) => {
    const ch = tileAt(game.region, p.x + dx, p.y + dy);
    if (ch === T.UP || ch === T.DOWN || ch === T.SHRINE) return false;
    return canEnter(game.region, p.x + dx, p.y + dy, game.gear).ok && !creatureAt(game.region, p.x + dx, p.y + dy);
  });
  if (legal.length > 0) {
    const [dx, dy] = legal[game.rng.int(legal.length)];
    game.tryMove(dx, dy);
    return 'moved';
  }
  return 'stuck';
}

// Play until `predicate(game)` is true, the run ends, or `maxTurns`
// autopilot steps pass. Returns { ok, turns }.
export function playUntil(game, predicate, maxTurns = 3000) {
  let turns = 0;
  while (turns < maxTurns) {
    if (predicate(game)) return { ok: true, turns };
    if (game.phase !== 'play') return { ok: predicate(game), turns };
    const before = game.turns;
    autopilotStep(game);
    turns += 1;
    if (game.turns === before && game.phase === 'play') {
      // A step that spent no turn (a blocked move): count it anyway so
      // the loop still terminates.
    }
  }
  return { ok: predicate(game), turns };
}

// A full run: start, play to the end, and report what happened.
export function playFullRun(game, maxTurns = 6000) {
  game.start();
  const result = playUntil(game, (g) => g.phase === 'win' || g.phase === 'over', maxTurns);
  return {
    phase: game.phase,
    turns: game.turns,
    kills: game.kills,
    questDone: game.questDone,
    regionsVisited: game.visitedRegions.size,
    gearFound: game.stats.gearFound,
    cluesRead: game.stats.cluesRead,
    outcome: game.outcome || game.deathCause,
    ok: result.ok,
    steps: result.turns,
  };
}
