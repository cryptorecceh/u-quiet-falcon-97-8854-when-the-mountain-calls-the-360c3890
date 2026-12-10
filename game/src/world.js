// World generation for When the Mountain Calls.
// A seeded world is nine regions in a chain, each one carved from rooms and
// corridors, each with its own hazard, its cache of gear, and its creatures.
// The pass is always completable: the gear that opens a gate is found in an
// earlier region than the gate itself. Nothing here touches the DOM.
import { MAP_W, MAP_H, REGION_COUNT } from './config.js';
import { REGIONS, QUESTS, TRUE_CLUES, FALSE_CLUES, CREATURES } from './data.js';
import { createRandom } from './rng.js';

// Tile glyphs. The renderer colours them; the logic reads them.
export const T = {
  WALL: '#', FLOOR: '.', TREE: 'T', SNOW: ',', ICE: '=', CREVASSE: '~',
  SCREE: '^', CURSED: '%', ROCKFALL: 'X', CACHE: '*', CLUE: '!',
  SHRINE: '+', FIRE: 'o', DOWN: '>', UP: '<',
};

// Which region holds which gear (the run is completable by construction).
// The pick must come before the FIRST rockfall (Goat Crags, region 3),
// so it sits in Pinewood with the rope.
const GEAR_BY_REGION = {
  0: ['torch'],
  1: ['rope', 'pick'],
  2: ['crampons', 'knife'],
  3: ['cloak'],
  4: [],
  5: ['ward', 'staff'],
  6: ['flare'],
  7: [],
  8: [],
};
// Extra consumables tucked into the alcoves.
const LOOT_BY_REGION = {
  0: ['ration', 'ration'],
  1: ['bandage'],
  2: ['stone', 'stone', 'herb'],
  3: ['herb'],
  4: ['ration', 'flare', 'herb'],
  5: ['bandage'],
  6: ['flare', 'bandage', 'herb'],
  7: ['ration', 'ration', 'bandage'],
  8: [],
};
// Which creatures live in each region (kind, count).
const CREATURES_BY_REGION = {
  0: [['goat', 2]],
  1: [['crow', 2], ['goat', 1]],
  2: [['goat', 3]],
  3: [['wisp', 2], ['pilgrim', 1]],
  4: [['leopard', 1], ['wisp', 1]],
  5: [['pilgrim', 2], ['wisp', 1]],
  6: [['snake', 3], ['goat', 1]],
  7: [['leopard', 2], ['crow', 1]],
  8: [],
};

function blankGrid() {
  return Array.from({ length: MAP_H }, () => Array(MAP_W).fill(T.WALL));
}

function carveRoom(grid, x, y, w, h) {
  for (let j = y; j < y + h; j += 1) {
    for (let i = x; i < x + w; i += 1) {
      if (i > 0 && i < MAP_W - 1 && j > 0 && j < MAP_H - 1) grid[j][i] = T.FLOOR;
    }
  }
}

function carveCorridor(grid, x0, y0, x1, y1, path) {
  let x = x0;
  let y = y0;
  const step = (nx, ny) => {
    grid[ny][nx] = T.FLOOR;
    if (path) path.push({ x: nx, y: ny });
  };
  while (x !== x1) {
    x += Math.sign(x1 - x);
    step(x, y);
  }
  while (y !== y1) {
    y += Math.sign(y1 - y);
    step(x, y);
  }
}

function roomCentre(room) {
  return { x: room.x + Math.floor(room.w / 2), y: room.y + Math.floor(room.h / 2) };
}

// Find a floor tile at or near `spot`, spiralling out. Gear caches and clue
// stones MUST land somewhere — a run with no rope is no run at all.
function placeNear(grid, spot) {
  for (let r = 0; r <= 6; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const x = spot.x + dx;
        const y = spot.y + dy;
        if (x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1 && grid[y][x] === T.FLOOR) return { x, y };
      }
    }
  }
  return null;
}

function randomFloor(grid, rng, margin = 1) {
  for (let tries = 0; tries < 200; tries += 1) {
    const x = rng.range(margin, MAP_W - 1 - margin);
    const y = rng.range(margin, MAP_H - 1 - margin);
    if (grid[y][x] === T.FLOOR) return { x, y };
  }
  return { x: 2, y: 2 };
}

function scatter(grid, rng, glyph, count, avoid) {
  let placed = 0;
  for (let tries = 0; tries < count * 20 && placed < count; tries += 1) {
    const p = randomFloor(grid, rng);
    if (avoid && avoid.some((a) => a.x === p.x && a.y === p.y)) continue;
    if (grid[p.y][p.x] !== T.FLOOR) continue;
    grid[p.y][p.x] = glyph;
    placed += 1;
  }
  return placed;
}

// Build one region. `questId` picks the quest; `trueClueAt` (region index)
// says which clue stone tells the truth.
function buildRegion(rng, index, questId, trueClueAt) {
  const def = REGIONS[index];
  const grid = blankGrid();
  const path = [];
  const rooms = [];
  // Three rooms across the map: entry, middle, exit. The pass winds.
  const roomDefs = [
    { x: 2, y: rng.range(2, 6), w: rng.range(7, 10), h: rng.range(4, 6) },
    { x: rng.range(16, 20), y: rng.range(8, 13), w: rng.range(8, 11), h: rng.range(4, 6) },
    { x: MAP_W - 12, y: rng.range(2, 6), w: rng.range(7, 10), h: rng.range(4, 6) },
  ];
  for (const r of roomDefs) {
    carveRoom(grid, r.x, r.y, r.w, r.h);
    rooms.push(r);
  }
  const centres = rooms.map(roomCentre);
  carveCorridor(grid, centres[0].x, centres[0].y, centres[1].x, centres[1].y, path);
  carveCorridor(grid, centres[1].x, centres[1].y, centres[2].x, centres[2].y, path);
  // One alcove off the middle room: a quiet pocket with loot.
  const alcove = { x: centres[1].x - 5, y: Math.min(MAP_H - 6, centres[1].y + 3), w: 5, h: 4 };
  if (alcove.x > 1) {
    carveRoom(grid, alcove.x, alcove.y, alcove.w, alcove.h);
    carveCorridor(grid, centres[1].x, centres[1].y, alcove.x + 2, alcove.y + 1, path);
  }

  const entry = { x: centres[0].x, y: centres[0].y };
  const exit = { x: centres[2].x, y: centres[2].y };

  // Theme dressing (never on the main corridor path).
  const avoidPath = (list) => [...list, ...path.map((p) => ({ x: p.x, y: p.y }))];
  if (def.theme === 'forest') scatter(grid, rng, T.TREE, 14, avoidPath([entry, exit]));
  if (def.theme === 'crags' || def.theme === 'scree') scatter(grid, rng, T.SCREE, 12, [entry, exit]);
  if (def.theme === 'ice' || def.theme === 'ridge' || def.theme === 'summit') scatter(grid, rng, T.SNOW, 16, [entry, exit]);
  if (def.theme === 'mist') scatter(grid, rng, T.TREE, 8, avoidPath([entry, exit]));

  // The region's signature hazard, laid across the corridor to the exit.
  const hazard = { kind: def.hazard, cells: [] };
  if (def.hazard === 'crevasse') {
    // A chasm band across the map; the corridor crosses it on planks.
    const bandY = Math.floor((centres[1].y + centres[2].y) / 2);
    for (let x = 2; x < MAP_W - 2; x += 1) {
      if (grid[bandY][x] === T.FLOOR || grid[bandY][x] === T.WALL) grid[bandY][x] = T.CREVASSE;
    }
    for (const p of path) {
      if (p.y === bandY) {
        grid[p.y][p.x] = T.ICE; // the plank bridge: crossable only with rope
        hazard.cells.push({ x: p.x, y: p.y });
      }
    }
  }
  if (def.hazard === 'thin-ice') {
    // A frozen lake in the middle room; the corridor crosses it as ice.
    const lake = { x: centres[1].x - 4, y: centres[1].y - 2, w: 9, h: 5 };
    for (let j = lake.y; j < lake.y + lake.h; j += 1) {
      for (let i = lake.x; i < lake.x + lake.w; i += 1) {
        if (grid[j] && grid[j][i] === T.FLOOR) grid[j][i] = T.ICE;
      }
    }
    for (const p of path) if (grid[p.y][p.x] === T.ICE) hazard.cells.push({ x: p.x, y: p.y });
  }
  if (def.hazard === 'cursed') {
    // The shrine room's floor is cursed ground.
    const room = rooms[2];
    for (let j = room.y; j < room.y + room.h; j += 1) {
      for (let i = room.x; i < room.x + room.w; i += 1) {
        if (grid[j][i] === T.FLOOR) grid[j][i] = T.CURSED;
      }
    }
  }
  if (def.hazard === 'rockfall') {
    // Rockfall blocks the corridor just before the exit room.
    const blockAt = path.filter((p) => p.x >= centres[2].x - 4 && p.x < centres[2].x).slice(0, 3);
    for (const p of blockAt) {
      grid[p.y][p.x] = T.ROCKFALL;
      hazard.cells.push({ x: p.x, y: p.y });
    }
  }
  if (def.hazard === 'wind') {
    // Wind-swept snow across the open stretch: standing on it drains warmth.
    for (const p of path) {
      if (grid[p.y][p.x] === T.FLOOR) grid[p.y][p.x] = T.SNOW;
    }
    scatter(grid, rng, T.SNOW, 10, [entry, exit]);
  }

  // Stairs: up is where you came in, down is where you go on.
  if (index > 0) grid[entry.y][entry.x] = T.UP;
  if (index < REGION_COUNT - 1) grid[exit.y][exit.x] = T.DOWN;
  else grid[exit.y][exit.x] = T.SHRINE; // the summit shrine is the objective

  // Campfires: a warm rest at the trailhead and at the tarn.
  const fires = [];
  if (index === 0 || index === 4) {
    const p = randomFloor(grid, rng);
    grid[p.y][p.x] = T.FIRE;
    fires.push(p);
  }

  // Caches: gear first (the run's spine), then loot in the alcove.
  // Gear ALWAYS lands in the entry room — before this region's hazard.
  // A rope on the far side of its own crevasse is not a gate, it is a wall.
  const caches = [];
  const gearHere = GEAR_BY_REGION[index] || [];
  const lootHere = LOOT_BY_REGION[index] || [];
  const entrySpots = [
    { x: rooms[0].x + 1, y: rooms[0].y + 1 },
    { x: rooms[0].x + rooms[0].w - 2, y: rooms[0].y + 1 },
    { x: rooms[0].x + 1, y: rooms[0].y + rooms[0].h - 2 },
    { x: rooms[0].x + rooms[0].w - 2, y: rooms[0].y + rooms[0].h - 2 },
  ];
  const lootSpots = [roomCentre(rooms[1]), { x: alcove.x + 2, y: alcove.y + 1 }];
  gearHere.forEach((g, i) => {
    const p = placeNear(grid, entrySpots[i % entrySpots.length]);
    if (p) {
      grid[p.y][p.x] = T.CACHE;
      caches.push({ x: p.x, y: p.y, gear: g, opened: false });
    }
  });
  lootHere.forEach((item, i) => {
    const p = placeNear(grid, lootSpots[i % lootSpots.length]);
    if (p) {
      grid[p.y][p.x] = T.CACHE;
      caches.push({ x: p.x, y: p.y, item, opened: false });
    }
  });

  // Clue stones: one in Pinewood, one in Mist Hollow, one in the Shrine.
  // The seed picks which one tells the truth.
  const clues = [];
  if (index === 1 || index === 3 || index === 5) {
    const isTrue = index === trueClueAt;
    const p = placeNear(grid, roomCentre(rooms[1]));
    if (p) {
      grid[p.y][p.x] = T.CLUE;
      const text = isTrue
        ? rng.pick(TRUE_CLUES[questId])
        : rng.pick(FALSE_CLUES);
      clues.push({ x: p.x, y: p.y, true: isTrue, text, read: false });
    }
  }

  // Creatures, kept off the entry tile and off caches.
  const creatures = [];
  const busy = [...caches.map((c) => ({ x: c.x, y: c.y })), ...clues.map((c) => ({ x: c.x, y: c.y })), entry];
  for (const [kind, count] of CREATURES_BY_REGION[index] || []) {
    for (let i = 0; i < count; i += 1) {
      const p = randomFloor(grid, rng);
      if (busy.some((b) => b.x === p.x && b.y === p.y)) continue;
      if (grid[p.y][p.x] !== T.FLOOR && grid[p.y][p.x] !== T.SCREE && grid[p.y][p.x] !== T.SNOW) continue;
      creatures.push({ kind, x: p.x, y: p.y, hp: CREATURES[kind].hp, state: 'wander', turns: 0, hidden: kind === 'snake' });
    }
  }

  return {
    index, name: def.name, theme: def.theme, dark: def.dark, blizzard: def.blizzard,
    grid, entry, exit, path, rooms, hazard, caches, clues, creatures, fires,
    objective: index === REGION_COUNT - 1 ? { x: exit.x, y: exit.y } : null,
  };
}

// Build the whole pass from a seed. The quest, the true clue's region and
// every placement all come from this one seed.
export function generateWorld(seed) {
  const rng = createRandom(seed);
  const questIds = ['relic', 'curse', 'beast'];
  const questId = questIds[seed % 3];
  const trueClueAt = [1, 3, 5][rng.int(3)];
  const regions = [];
  for (let i = 0; i < REGION_COUNT; i += 1) regions.push(buildRegion(rng, i, questId, trueClueAt));
  // The summit's guardian depends on the quest.
  const summit = regions[REGION_COUNT - 1];
  if (questId === 'beast') {
    summit.creatures.push({ kind: 'boss', x: summit.exit.x, y: summit.exit.y - 1, hp: CREATURES.boss.hp, state: 'wander', turns: 0, hidden: false });
  }
  return {
    seed, quest: QUESTS[questId], questId, trueClueAt, regions,
    changed: false, // set when the pass changes on the way back
  };
}

// The pass changes behind you. Called once, when the quest is done:
// an avalanche blocks the old road in the Scree and a new way opens,
// the crevasse widens and its bridge moves, the mist thickens, the ice
// spreads — and fresh creatures move into the empty rooms.
export function applyReturnChanges(world) {
  if (world.changed) return [];
  world.changed = true;
  const notes = [];
  const rng = createRandom(world.seed + 777);

  // The Scree: avalanche. The old corridor to the exit is buried; a new
  // passage is cut around it through the alcove side.
  const scree = world.regions[6];
  const oldPath = scree.path.filter((p) => p.x >= scree.exit.x - 6);
  for (const p of oldPath) {
    if (scree.grid[p.y][p.x] === T.FLOOR) scree.grid[p.y][p.x] = T.ROCKFALL;
  }
  const detour = [];
  let x = scree.rooms[1].x + 2;
  let y = scree.rooms[1].y + scree.rooms[1].h - 1;
  while (y < scree.exit.y + 2) { y += 1; if (scree.grid[y]) { scree.grid[y][x] = T.FLOOR; detour.push({ x, y }); } }
  while (x < scree.exit.x) { x += 1; scree.grid[y][x] = T.FLOOR; detour.push({ x, y }); }
  scree.path.push(...detour);
  notes.push('Avalanche in the Scree — the old road is buried. A new way winds around it.');

  // Pinewood: the crevasse widens; the bridge is gone, a new one stands
  // west. The new crossing is carved as a real corridor — a vertical cut
  // through the band, joined to the old road on both sides — and the
  // region is checked for a way through afterwards. If the carve somehow
  // strands the pass, the old bridge is put back and the band just
  // widens instead: a changed pass must stay a passable one.
  const pine = world.regions[1];
  const bridge = pine.hazard.cells.slice();
  const bandY = bridge.length > 0 ? bridge[0].y : 10;
  const oldX = bridge.length > 0 ? bridge[0].x : 20;
  const newX = Math.max(4, Math.min(MAP_W - 5, oldX - 6));
  const saved = [];
  for (const p of bridge) { saved.push({ x: p.x, y: p.y, ch: pine.grid[p.y][p.x] }); pine.grid[p.y][p.x] = T.CREVASSE; }
  const carveH = (y, x0, x1) => {
    const step = Math.sign(x1 - x0) || 1;
    for (let x = x0; ; x += step) {
      if (pine.grid[y][x] === T.FLOOR || pine.grid[y][x] === T.ICE || pine.grid[y][x] === T.DOWN || pine.grid[y][x] === T.UP) break;
      pine.grid[y][x] = T.FLOOR;
      if (x === x1) break;
    }
  };
  for (let y = bandY - 2; y <= bandY + 2; y += 1) {
    if (!pine.grid[y]) continue;
    pine.grid[y][newX] = y === bandY ? T.ICE : T.FLOOR;
  }
  carveH(bandY - 2, newX, oldX);
  carveH(bandY + 2, newX, oldX);
  if (!regionConnected(pine)) {
    // Fallback: put the old bridge back, widen the band by one row.
    for (const s of saved) pine.grid[s.y][s.x] = s.ch;
    for (let x = 2; x < MAP_W - 2; x += 1) {
      if (pine.grid[bandY + 1] && pine.grid[bandY + 1][x] === T.FLOOR) pine.grid[bandY + 1][x] = T.CREVASSE;
    }
    for (const p of pine.path) if (p.y === bandY + 1 && pine.grid[p.y][p.x] === T.CREVASSE) pine.grid[p.y][p.x] = T.ICE;
    notes.push('The crevasse has widened — the crossing is longer now, and the far bank is further.');
  } else {
    pine.hazard.cells = [{ x: newX, y: bandY }];
    notes.push('The crevasse has widened — the old bridge is gone; a new plank bridge stands west.');
  }

  // Mist Hollow: the fog thickens and two more wisps drift in.
  const mist = world.regions[3];
  mist.dark = true;
  for (let i = 0; i < 2; i += 1) {
    const p = randomFloor(mist.grid, rng);
    mist.creatures.push({ kind: 'wisp', x: p.x, y: p.y, hp: CREATURES.wisp.hp, state: 'wander', turns: 0, hidden: false });
  }
  notes.push('The mist in the Hollow has thickened. More wisps drift between the stones.');

  // Frozen Tarn: a cold snap spreads the ice.
  const tarn = world.regions[4];
  let spread = 0;
  for (let tries = 0; tries < 60 && spread < 8; tries += 1) {
    const p = randomFloor(tarn.grid, rng);
    if (tarn.grid[p.y][p.x] === T.FLOOR) { tarn.grid[p.y][p.x] = T.ICE; spread += 1; }
  }
  notes.push('A cold snap grips the Tarn — the ice has spread.');

  // Fresh creatures move into the emptied rooms.
  for (const [regionIdx, kind] of [[2, 'goat'], [5, 'pilgrim'], [7, 'leopard']]) {
    const region = world.regions[regionIdx];
    const p = randomFloor(region.grid, rng);
    region.creatures.push({ kind, x: p.x, y: p.y, hp: CREATURES[kind].hp, state: 'wander', turns: 0, hidden: false });
  }
  notes.push('Something has moved into the empty rooms behind you.');
  return notes;
}

// --- tile helpers (shared by the game logic, the AI and the autopilot) ---

// Breadth-first check: with every piece of gear, can the adventurer walk
// from this region's entry to its exit (or its shrine)? Used after the
// pass changes, so a changed pass is never a sealed one.
export function regionConnected(region) {
  const allGear = { torch: true, rope: true, crampons: true, cloak: true, pick: true, ward: true };
  const target = region.index === REGION_COUNT - 1 ? T.SHRINE : T.DOWN;
  const key = (x, y) => `${x},${y}`;
  const seen = new Set([key(region.entry.x, region.entry.y)]);
  const queue = [{ x: region.entry.x, y: region.entry.y }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (tileAt(region, cur.x, cur.y) === target) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (seen.has(key(nx, ny))) continue;
      // Rockfall is passable with the pick: the pilot bumps it clear.
      if (tileAt(region, nx, ny) === T.ROCKFALL && allGear.pick) {
        seen.add(key(nx, ny));
        queue.push({ x: nx, y: ny });
        continue;
      }
      const check = canEnter(region, nx, ny, allGear);
      if (!check.ok) continue;
      seen.add(key(nx, ny));
      queue.push({ x: nx, y: ny });
    }
  }
  return false;
}

export function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return T.WALL;
  return region.grid[y][x];
}

export function isWallTile(ch) {
  return ch === T.WALL || ch === T.TREE;
}

// Can the adventurer (with this gear) step onto the tile?
// Returns {ok} or {ok:false, why} so the game can explain the block.
export function canEnter(region, x, y, gear) {
  const ch = tileAt(region, x, y);
  if (isWallTile(ch)) return { ok: false, why: 'Rock and pine block the way.' };
  if (ch === T.ROCKFALL) return { ok: false, why: gear.pick ? 'Rockfall. Bump it with your pick to clear it.' : 'Rockfall blocks the way. You need a climbing pick.' };
  if (ch === T.CREVASSE) return { ok: false, why: 'A black gap. No crossing here.' };
  if (ch === T.ICE && region.hazard.kind === 'crevasse') {
    return gear.rope ? { ok: true } : { ok: false, why: 'Plank bridge over the crevasse — you need rope to cross.' };
  }
  if (ch === T.ICE) {
    return gear.crampons ? { ok: true } : { ok: false, why: 'Thin ice. Without crampons it will not hold you.' };
  }
  return { ok: true };
}

export function creatureAt(region, x, y) {
  return region.creatures.find((c) => c.x === x && c.y === y && c.hp > 0);
}

export function cacheAt(region, x, y) {
  return region.caches.find((c) => c.x === x && c.y === y && !c.opened);
}

export function clueAt(region, x, y) {
  return region.clues.find((c) => c.x === x && c.y === y && !c.read);
}
