// Canvas renderer for When the Mountain Calls.
// One monospace grid, bright glyphs on near-black, built to stay readable
// when a screenshot is shrunk to a contact sheet: the panel names the seed,
// the region, the quest, the clue and the gear in plain text, and the map
// reads at a glance. Nothing here runs the game — it only paints state.
import { CANVAS_W, CANVAS_H, CELL, MAP_X, MAP_Y, PANEL_X, PANEL_W, LOG_LINES, COLORS, PLAYER_SIGHT, PLAYER_SIGHT_DARK } from './config.js';
import { GEAR, ITEMS, CREATURES } from './data.js';
import { tileAt, isWallTile, T, creatureAt } from './world.js';
import { MAP_W, MAP_H } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_HELP = 'help';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

// Line of sight: Bresenham between two tiles, blocked by walls and trees.
function clearSight(region, x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = Math.sign(x1 - x0);
  const sy = Math.sign(y1 - y0);
  let err = dx - dy;
  let x = x0;
  let y = y0;
  while (!(x === x1 && y === y1)) {
    if (!(x === x0 && y === y0) && isWallTile(tileAt(region, x, y))) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return true;
}

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line.length > 0) {
      lines.push(line.trim());
      line = word;
    } else {
      line = `${line} ${word}`.trim();
    }
  }
  if (line.length > 0) lines.push(line.trim());
  return lines;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const explored = new Set();

  function sightRadius(game) {
    // A torch lights the pass well; the dark hollow still swallows most
    // of it, torch or not, so the dark stays dark.
    if (game.region.dark) return game.gear.torch ? 6 : PLAYER_SIGHT_DARK;
    if (game.gear.torch) return PLAYER_SIGHT;
    return PLAYER_SIGHT - 2;
  }

  function visibleSet(game) {
    const seen = new Set();
    const r = sightRadius(game);
    const p = game.player;
    for (let y = Math.max(0, p.y - r); y <= Math.min(MAP_H - 1, p.y + r); y += 1) {
      for (let x = Math.max(0, p.x - r); x <= Math.min(MAP_W - 1, p.x + r); x += 1) {
        const d = Math.abs(x - p.x) + Math.abs(y - p.y);
        if (d <= r && clearSight(game.region, p.x, p.y, x, y)) seen.add(`${x},${y}`);
      }
    }
    // A lit flare lights its own circle.
    if (game.flareLit && game.flarePos) {
      for (let y = game.flarePos.y - 3; y <= game.flarePos.y + 3; y += 1) {
        for (let x = game.flarePos.x - 3; x <= game.flarePos.x + 3; x += 1) {
          if (Math.abs(x - game.flarePos.x) + Math.abs(y - game.flarePos.y) <= 3) seen.add(`${x},${y}`);
        }
      }
    }
    for (const k of seen) explored.add(k);
    return seen;
  }

  function tileColor(ch, region) {
    switch (ch) {
      case T.WALL: return COLORS.wall;
      case T.TREE: return COLORS.tree;
      case T.SNOW: return COLORS.snow;
      case T.ICE: return COLORS.ice;
      case T.CREVASSE: return COLORS.crevasse;
      case T.SCREE: return COLORS.rockfall;
      case T.CURSED: return COLORS.cursed;
      case T.ROCKFALL: return COLORS.rockfall;
      case T.CACHE: return COLORS.cache;
      case T.CLUE: return COLORS.clue;
      case T.SHRINE: return COLORS.shrine;
      case T.FIRE: return COLORS.campfire;
      case T.DOWN: return COLORS.exitDown;
      case T.UP: return COLORS.exitUp;
      default: return COLORS.floor;
    }
  }

  function tileGlyph(ch) {
    switch (ch) {
      case T.FLOOR: return '.';
      case T.WALL: return '#';
      case T.TREE: return 'T';
      case T.SNOW: return ',';
      case T.ICE: return '=';
      case T.CREVASSE: return '~';
      case T.SCREE: return '^';
      case T.CURSED: return '%';
      case T.ROCKFALL: return 'X';
      case T.CACHE: return '*';
      case T.CLUE: return '!';
      case T.SHRINE: return '+';
      case T.FIRE: return 'o';
      case T.DOWN: return '>';
      case T.UP: return '<';
      default: return ch;
    }
  }

  function drawBar(x, y, w, h, frac, fg, bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fg;
    ctx.fillRect(x, y, Math.max(0, Math.min(w, Math.round(w * frac))), h);
  }

  function drawMap(game) {
    const seen = visibleSet(game);
    ctx.font = '20px "Courier New", monospace';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const k = `${x},${y}`;
        const ch = tileAt(game.region, x, y);
        const px = MAP_X + x * CELL;
        const py = MAP_Y + y * CELL;
        if (!explored.has(k)) {
          ctx.fillStyle = COLORS.bg;
          ctx.fillRect(px, py, CELL, CELL);
          continue;
        }
        const lit = seen.has(k);
        ctx.fillStyle = lit ? '#161a24' : '#11141c';
        ctx.fillRect(px, py, CELL, CELL);
        ctx.fillStyle = lit ? tileColor(ch, game.region) : '#4a5165';
        ctx.fillText(tileGlyph(ch), px + CELL / 2 - 6, py + CELL / 2 + 1);
      }
    }
    // The flare's glow.
    if (game.flareLit && game.flarePos) {
      ctx.fillStyle = COLORS.campfire;
      ctx.fillText('*', MAP_X + game.flarePos.x * CELL + CELL / 2 - 6, MAP_Y + game.flarePos.y * CELL + CELL / 2 + 1);
    }
    // Creatures (hidden snakes stay hidden until they uncoil).
    for (const c of game.region.creatures) {
      if (c.hp <= 0 || c.hidden) continue;
      const k = `${c.x},${c.y}`;
      if (!seen.has(k) && !explored.has(k)) continue;
      const def = CREATURES[c.kind];
      ctx.fillStyle = seen.has(k) ? def.color : '#4a5064';
      ctx.fillText(def.glyph, MAP_X + c.x * CELL + CELL / 2 - 6, MAP_Y + c.y * CELL + CELL / 2 + 1);
    }
    // The adventurer, always bright.
    ctx.fillStyle = COLORS.player;
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillText('@', MAP_X + game.player.x * CELL + CELL / 2 - 6, MAP_Y + game.player.y * CELL + CELL / 2 + 1);
    ctx.font = '20px "Courier New", monospace';
  }

  function drawPanel(game) {
    const x = PANEL_X;
    const w = PANEL_W;
    let y = MAP_Y;
    ctx.fillStyle = COLORS.panelBg;
    ctx.fillRect(x - 8, MAP_Y - 8, w + 16, MAP_H * CELL + 16);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.strokeRect(x - 8, MAP_Y - 8, w + 16, MAP_H * CELL + 16);
    ctx.textBaseline = 'top';
    const line = (text, color, size = 14, bold = false) => {
      ctx.font = `${bold ? 'bold ' : ''}${size}px "Courier New", monospace`;
      ctx.fillStyle = color || COLORS.text;
      ctx.fillText(text, x, y);
      y += size + 5;
    };
    const blank = (h = 6) => { y += h; };

    line(`SEED ${game.seed}`, COLORS.bright, 15, true);
    line(`TURN ${game.turns}   KILLS ${game.kills}`, COLORS.dim, 13);
    blank();
    line(`REGION ${game.regionIndex + 1}/9`, COLORS.quest, 15, true);
    line(game.region.name, COLORS.text, 14, true);
    blank();
    line('QUEST', COLORS.dim, 12, true);
    for (const l of wrapText(game.world.quest.short, 30)) line(l, COLORS.quest, 14, true);
    if (game.questDone) {
      line('DONE — walk home!', COLORS.bright, 14, true);
      line('THE PASS HAS CHANGED', COLORS.danger, 13, true);
    } else {
      for (const l of wrapText(game.world.quest.objective, 30)) line(l, COLORS.dim, 12);
    }
    blank();
    line('CLUE', COLORS.dim, 12, true);
    if (game.trueClueFound) {
      const clue = game.cluesRead.find((c) => c.startsWith('TRUE'));
      for (const l of wrapText(clue || '', 30)) line(l, COLORS.clue, 12);
    } else if (game.cluesRead.length > 0) {
      line('A stone lied to you.', COLORS.dim, 12);
      line('Find the true clue.', COLORS.dim, 12);
    } else {
      line('No clue yet — read', COLORS.dim, 12);
      line('the cairn stones (!).', COLORS.dim, 12);
    }
    blank();
    line('GEAR', COLORS.dim, 12, true);
    const owned = Object.keys(GEAR).filter((g) => game.gear[g]);
    if (owned.length === 0) line('— none yet —', COLORS.dim, 12);
    for (const g of owned) line(`[x] ${GEAR[g].name}`, COLORS.text, 13);
    blank();
    // HP + warmth bars.
    line(`HP ${game.player.hp}/${game.player.maxHp}${game.player.cursed ? '  CURSED' : ''}`, COLORS.text, 13, true);
    drawBar(x, y, w, 10, game.player.hp / game.player.maxHp, COLORS.hp, COLORS.hpBg);
    y += 16;
    line(`WARMTH ${game.player.warmth}`, COLORS.text, 13, true);
    drawBar(x, y, w, 10, game.player.warmth / 100, COLORS.warmth, COLORS.warmthBg);
    y += 16;
    blank(2);
    line('PACK  (1-5 to use)', COLORS.dim, 12, true);
    for (const [id, def] of Object.entries(ITEMS)) {
      const n = game.inventory[id] || 0;
      if (n > 0) line(`${def.key} ${def.name} x${n}`, COLORS.text, 13);
    }
    blank();
    line('NEARBY', COLORS.dim, 12, true);
    const intents = game.nearbyIntents();
    if (intents.length === 0) line('Nothing stirs.', COLORS.dim, 12);
    // Two at most: the panel ends at the log, and a third intent's lines
    // would spill past its bottom edge.
    for (const it of intents.slice(0, 2)) {
      line(`${it.glyph} ${it.name} (${it.dist} ${it.dir})`, COLORS.text, 12);
      for (const l of wrapText(it.intent, 28)) line(`  ${l}`, COLORS.danger, 12);
    }
  }

  function drawLog(game) {
    const x = MAP_X;
    let y = MAP_Y + MAP_H * CELL + 14;
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('— LOG —', x, y);
    y += 20;
    ctx.font = '14px "Courier New", monospace';
    ctx.textBaseline = 'top';
    for (const msg of game.recentLog(LOG_LINES)) {
      for (const l of wrapText(msg, 96).slice(0, 1)) {
        ctx.fillStyle = msg.startsWith('THE PASS') || msg.startsWith('You died') ? COLORS.danger : COLORS.text;
        ctx.fillText(l, x, y);
        y += 19;
      }
    }
    ctx.textBaseline = 'middle';
  }

  function drawFooter(game) {
    const y = CANVAS_H - 52;
    ctx.font = '13px "Courier New", monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Move: arrows / WASD / HJKL   E: read cairn · use shrine   1-5: use item   H: help   R: restart (on end screens)', MAP_X, y);
    ctx.fillText('All art: original ASCII — no external assets. Built by an AI agent for make.fun.', MAP_X, y + 20);
  }

  function drawHeader(game) {
    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.fillStyle = COLORS.bright;
    ctx.textBaseline = 'top';
    ctx.fillText('WHEN THE MOUNTAIN CALLS', MAP_X, 12);
    ctx.font = '14px "Courier New", monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('an ASCII roguelike · nine regions · one quest · one keyboard, one turn at a time', MAP_X + 380, 20);
  }

  function drawTitle(game) {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const art = [
      '                    /\\',
      '                   /  \\      /\\',
      '                  /    \\    /  \\   /\\',
      '                 /      \\  /    \\ /  \\',
      '                /  /\\    \\/      \\    \\',
      '               /  /  \\   /\\      /\\    \\',
      '              /__/    \\_/  \\____/  \\____\\',
      '            ~~  ~~  ~~  ~~  ~~  ~~  ~~  ~~',
    ];
    ctx.font = '20px "Courier New", monospace';
    ctx.fillStyle = COLORS.snow;
    art.forEach((row, i) => ctx.fillText(row, 330, 120 + i * 24));
    ctx.font = 'bold 40px "Courier New", monospace';
    ctx.fillStyle = COLORS.bright;
    ctx.textAlign = 'center';
    ctx.fillText('WHEN THE MOUNTAIN CALLS', CANVAS_W / 2, 330);
    ctx.font = '18px "Courier New", monospace';
    ctx.fillStyle = COLORS.text;
    ctx.fillText('An ASCII roguelike · nine regions · one @ · one quest', CANVAS_W / 2, 392);
    ctx.fillStyle = COLORS.quest;
    ctx.fillText(`Seed ${game.seed} — Quest: ${game.world.quest.short}`, CANVAS_W / 2, 424);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '15px "Courier New", monospace';
    ctx.fillText(game.world.quest.objective, CANVAS_W / 2, 452);
    ctx.fillStyle = COLORS.bright;
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillText('Press ENTER to begin', CANVAS_W / 2, 510);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '14px "Courier New", monospace';
    ctx.fillText('Move: arrows / WASD / HJKL · E: read cairn, use shrine · 1-5: use items · H: help', CANVAS_W / 2, 560);
    ctx.fillText('Death ends the run. The pass changes on the way back. Mind the goats.', CANVAS_W / 2, 586);
    ctx.fillText('All art: original ASCII — no external assets. Built by an AI agent for make.fun.', CANVAS_W / 2, 640);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
  }

  function drawHelp(game) {
    drawTitle(game);
    ctx.fillStyle = 'rgba(13,15,20,0.92)';
    ctx.fillRect(240, 120, 800, 560);
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.strokeRect(240, 120, 800, 560);
    ctx.textBaseline = 'top';
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillStyle = COLORS.bright;
    ctx.fillText('HOW TO PLAY', 280, 150);
    ctx.font = '15px "Courier New", monospace';
    const rows = [
      ['Move / bump-attack', 'Arrows, WASD or HJKL — one keypress, one turn.'],
      ['E', 'Read a cairn stone (!), open the shrine (+), use the summit.'],
      ['1-5', 'Bandage, ration, flare, stone, herb. Flare & stone ask a direction.'],
      ['Pick', 'Bump rockfall (X) with the climbing pick to clear it.'],
      ['Gear gates danger', 'Rope crosses the crevasse · crampons cross thin ice ·'],
      ['', 'cloak stops the blizzard · ward walks cursed ground.'],
      ['Goats', 'They paw, then charge in a straight line. Sidestep — or let'],
      ['', 'them charge into the crevasse. A staggered goat takes double.'],
      ['Leopards', 'They crouch, then pounce. A flare (3) sends them running.'],
      ['Snakes', 'Hidden in the scree (^) until you are close. Bites poison.'],
      ['Quest', 'One per seed: relic, curse or beast. Then walk home —'],
      ['', 'the pass has changed behind you. Death ends the run.'],
      ['R', 'Restart (on the end screens). H closes this help.'],
    ];
    let y = 190;
    for (const [k, v] of rows) {
      ctx.fillStyle = COLORS.bright;
      ctx.fillText(k, 280, y);
      ctx.fillStyle = COLORS.text;
      ctx.fillText(v, 460, y);
      y += 28;
    }
    ctx.textBaseline = 'middle';
  }

  function drawEnd(game, won) {
    ctx.fillStyle = 'rgba(13,15,20,0.88)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const title = won ? 'YOU CAME HOME' : 'THE MOUNTAIN KEEPS YOU';
    ctx.font = 'bold 36px "Courier New", monospace';
    ctx.fillStyle = won ? COLORS.quest : COLORS.danger;
    ctx.fillText(title, CANVAS_W / 2, 150);
    ctx.font = '18px "Courier New", monospace';
    ctx.fillStyle = COLORS.text;
    ctx.fillText(won ? game.outcome : game.deathCause, CANVAS_W / 2, 215);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '16px "Courier New", monospace';
    const stats = [
      `Seed ${game.seed} · Quest: ${game.world.quest.short}`,
      `Turns ${game.turns} · Regions visited ${game.visitedRegions.size}/9 · Kills ${game.kills}`,
      `Gear found ${game.stats.gearFound} · Clues read ${game.stats.cluesRead} · Damage taken ${game.stats.damageTaken}`,
      `HP ${Math.max(0, game.player.hp)}/${game.player.maxHp} · Warmth ${game.player.warmth}`,
    ];
    stats.forEach((s, i) => ctx.fillText(s, CANVAS_W / 2, 270 + i * 30));
    ctx.fillStyle = COLORS.bright;
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillText('Press R for a new mountain (new seed) · Press S to retry this seed', CANVAS_W / 2, 440);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '14px "Courier New", monospace';
    ctx.fillText('All art: original ASCII — no external assets. Built by an AI agent for make.fun.', CANVAS_W / 2, 500);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
  }

  function draw(game, screen) {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (screen === SCREEN_TITLE) { drawTitle(game); return; }
    if (screen === SCREEN_HELP) { drawHelp(game); return; }
    drawHeader(game);
    drawMap(game);
    drawPanel(game);
    drawLog(game);
    drawFooter(game);
    if (screen === SCREEN_OVER) drawEnd(game, false);
    if (screen === SCREEN_WIN) drawEnd(game, true);
  }

  return { draw, drawTitle, drawMap, drawPanel, drawLog, explored };
}
