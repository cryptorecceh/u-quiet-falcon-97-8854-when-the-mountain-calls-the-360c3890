// Screenshot staging for When the Mountain Calls.
// Each scene plays the real rules forward from a fresh world with the
// autopilot (legal moves only), so every frame is what a short game really
// looks like — and the same seed always gives the same frame.
//   cover     — mid-play in the foothills, full HUD: seed, region, quest,
//               clue, gear, and a goat lining up a charge.
//   encounter — an ordinary encounter with a real choice: a goat is about
//               to charge across the crevasse, the player must sidestep.
//   return    — the quest is done and the pass has changed on the way back.
//   end       — the run's end: the victory screen with its outcome.
// ?shot=<name>&seed=N stages that scene, paints it twice and sets
// window.__shotReady for the screenshot.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { autopilotStep, playUntil } from './autopilot.js';
import { PHASE } from './game.js';

function hasAimingGoat(game) {
  return game.region.creatures.some((c) => c.kind === 'goat' && c.state === 'aim' && c.hp > 0);
}

function nearCrevasse(game) {
  // The player stands next to the chasm with a goat on the other side.
  const p = game.player;
  for (let y = p.y - 2; y <= p.y + 2; y += 1) {
    for (let x = p.x - 2; x <= p.x + 2; x += 1) {
      if (game.region.grid[y] && game.region.grid[y][x] === '~') return true;
    }
  }
  return false;
}

export function stageShot(name, game) {
  game.start();
  if (name === 'encounter') {
    // Play until a goat is aiming at the player near the crevasse — the
    // signature choice: sidestep, or let it charge into the gap.
    const found = playUntil(game, (g) => hasAimingGoat(g) && nearCrevasse(g), 1500);
    if (!found.ok) playUntil(game, hasAimingGoat, 1500);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    // Play to the quest, then walk back until the changed pass shows.
    playUntil(game, (g) => g.questDone, 6000);
    playUntil(game, (g) => g.world.changed && g.regionIndex <= 6, 3000);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // A full winning run, played by the autopilot.
    playUntil(game, (g) => g.phase === PHASE.WIN || g.phase === PHASE.OVER, 8000);
    return { screen: game.phase === PHASE.WIN ? SCREEN_WIN : SCREEN_OVER };
  }
  // cover (and anything else): play a little way in — gear found, a clue
  // read, a creature in sight — and show the HUD in full. Later than the
  // first cache, so the explored trail is long enough to read the map.
  playUntil(game, (g) => g.regionIndex >= 1 && Object.keys(g.gear).length >= 3 && g.cluesRead.length >= 1, 1200);
  return { screen: SCREEN_PLAY };
}
