// Boot and the one loop for When the Mountain Calls.
// ?seed=N fixes the mountain. ?shot=cover|encounter|return|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { createGame, PHASE } from './game.js';
import { createRenderer, SCREEN_HELP, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { keyToAction, ACTION } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 100000);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
// `let`: a restart is a fresh game object (the methods close over the
// game they were built with, so restarting must replace the reference).
let game = createGame(seed);
const renderer = createRenderer(canvas);

function screenFor(game) {
  if (game.phase === PHASE.TITLE) return SCREEN_TITLE;
  if (game.phase === PHASE.HELP) return SCREEN_HELP;
  if (game.phase === PHASE.OVER) return SCREEN_OVER;
  if (game.phase === PHASE.WIN) return SCREEN_WIN;
  return SCREEN_PLAY;
}

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let helpReturn = SCREEN_TITLE;
  announce('When the Mountain Calls. Press Enter to begin.');

  function handleAction(action) {
    if (!action) return;
    if (action.type === ACTION.HELP) {
      if (game.phase === PHASE.HELP) {
        game.phase = helpReturn === SCREEN_TITLE ? PHASE.TITLE : PHASE.PLAY;
      } else {
        helpReturn = game.phase === PHASE.TITLE ? SCREEN_TITLE : SCREEN_PLAY;
        game.phase = PHASE.HELP;
      }
      return;
    }
    if (action.type === ACTION.CANCEL && game._throwAim) {
      game._throwAim = null;
      game.say('You lower your arm.');
      return;
    }
    if (game.phase === PHASE.TITLE) {
      if (action.type === ACTION.CONFIRM) {
        game.start();
        announce(`Playing. Seed ${game.seed}. Quest: ${game.world.quest.short}.`);
      }
      return;
    }
    if (game.phase === PHASE.OVER || game.phase === PHASE.WIN) {
      if (action.type === ACTION.RESTART_NEW) {
        game = createGame(Math.floor(Math.random() * 100000));
        game.start();
        announce('A new mountain. Press Enter to begin.');
      } else if (action.type === ACTION.RESTART_SAME) {
        game = createGame(game.seed);
        game.start();
        announce('The same mountain, again. Press Enter to begin.');
      } else if (action.type === ACTION.CONFIRM) {
        game = createGame(Math.floor(Math.random() * 100000));
        game.start();
      }
      return;
    }
    if (game.phase !== PHASE.PLAY) return;
    if (action.type === ACTION.MOVE) {
      game.tryMove(action.dx, action.dy);
    } else if (action.type === ACTION.ITEM) {
      game.useItem(action.key);
    } else if (action.type === ACTION.INTERACT) {
      const { x, y } = game.player;
      const clue = game.region.clues.find((c) => !c.read && Math.abs(c.x - x) + Math.abs(c.y - y) <= 1);
      if (clue) game.readClue(clue);
      else game.say('Nothing to use here. Walk onto a cairn (!) to read it, or the shrine (+) at the summit.');
    }
    if (game.phase === PHASE.OVER) announce(`You died — ${game.deathCause}. Press R for a new mountain.`);
    else if (game.phase === PHASE.WIN) announce('You came home. The quest is done. Press R for a new mountain.');
  }

  window.addEventListener('keydown', (event) => {
    const action = keyToAction(event);
    if (!action) return;
    event.preventDefault();
    handleAction(action);
  });

  // The game only moves on keypresses, so the loop just repaints.
  function frame() {
    requestAnimationFrame(frame);
    renderer.draw(game, screenFor(game));
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
