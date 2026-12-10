// Keyboard input for When the Mountain Calls.
// Arrows, WASD and HJKL all move; E interacts; 1-5 use items; H is help;
// R / S restart on the end screens. One keypress is one turn — the game
// never moves on its own.
export const ACTION = {
  MOVE: 'move',
  INTERACT: 'interact',
  ITEM: 'item',
  HELP: 'help',
  CONFIRM: 'confirm',
  RESTART_NEW: 'restart-new',
  RESTART_SAME: 'restart-same',
  CANCEL: 'cancel',
};

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  KeyH: [-1, 0], KeyJ: [0, 1], KeyK: [0, -1], KeyL: [1, 0],
};

// Read one key event into a single action (or null when it is not a game key).
export function keyToAction(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  const move = MOVES[event.code];
  if (move) return { type: ACTION.MOVE, dx: move[0], dy: move[1] };
  switch (event.code) {
    case 'KeyE': return { type: ACTION.INTERACT };
    case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5':
      return { type: ACTION.ITEM, key: event.code.slice(-1) };
    case 'KeyH': return { type: ACTION.HELP };
    case 'Enter': case 'Space': return { type: ACTION.CONFIRM };
    case 'KeyR': return { type: ACTION.RESTART_NEW };
    case 'KeyS': return { type: ACTION.RESTART_SAME };
    case 'Escape': return { type: ACTION.CANCEL };
    default: return null;
  }
}
