// Tuning and layout constants for When the Mountain Calls.
// Every number the game balances on lives here, so a balance pass touches
// one file instead of hunting through the logic.
export const MAP_W = 46;
export const MAP_H = 22;
export const REGION_COUNT = 9;

// The adventurer.
export const PLAYER_MAX_HP = 24;
export const PLAYER_ATK = 4;
export const PLAYER_SIGHT = 10; // with a torch: the light reaches further, so the map reads at a glance
export const PLAYER_SIGHT_DARK = 3; // without one, in the dark regions

// Warmth: 100 is warm, 0 is freezing. Only the blizzard ridge and cold
// snaps drain it; a ration warms you back up, a cloak stops the drain.
export const WARMTH_MAX = 100;
export const WARMTH_BLIZZARD_DRAIN = 2;
export const WARMTH_FREEZE_HP = 1;

// Combat: hit chance out of 100, per attacker kind.
export const HIT_PLAYER = 90;
export const HIT_LEOPARD_DODGE = 30; // the leopard dodges 30% of attacks

// The canvas the renderer paints on (desktop Chrome, 1280x800 shots).
export const CANVAS_W = 1280;
export const CANVAS_H = 800;
export const CELL = 20;
export const MAP_X = 20;
export const MAP_Y = 52;
export const PANEL_X = 968;
export const PANEL_W = 292;
export const LOG_LINES = 7;

// Colours: one palette, ASCII-bright on near-black, readable when a
// screenshot is shrunk to a contact sheet.
export const COLORS = {
  bg: '#0d0f14',
  panelBg: '#12151d',
  panelEdge: '#2c3345',
  text: '#d8dceb',
  dim: '#8a91a5',
  bright: '#ffd866',
  hp: '#ff6b6b',
  hpBg: '#3a1d22',
  warmth: '#6bcBff',
  warmthBg: '#16283a',
  quest: '#9be15d',
  clue: '#c9a7ff',
  danger: '#ff8a5c',
  floor: '#5a6274',
  floorLit: '#9aa3b8',
  wall: '#3d4457',
  tree: '#4d8a4d',
  snow: '#b8c7dd',
  ice: '#7fd4e6',
  water: '#3f7fd4',
  crevasse: '#22406e',
  rockfall: '#8a6a4d',
  cursed: '#a05ce6',
  shrine: '#ffd866',
  cache: '#ffd866',
  exitDown: '#9be15d',
  exitUp: '#9be15d',
  player: '#ffe066',
  goat: '#d8b28a',
  crow: '#7a7f8c',
  wisp: '#a8d8ff',
  snake: '#7ddc7d',
  leopard: '#e8c87a',
  pilgrim: '#b78ae6',
  boss: '#ff4d6d',
  campfire: '#ff9a3d',
};
