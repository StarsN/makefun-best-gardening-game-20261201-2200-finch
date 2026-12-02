// Keyboard and pointer input for the garden. Arrow keys / WASD move the bed cursor,
// number keys pick a tool or seed, Space / Enter / click applies it, N ends the day,
// R refills at the pond, S sells the harvest, P pauses, M mutes.
import { GRID } from './config.js';

export const ACTION_APPLY = 1;
export const ACTION_END_DAY = 2;
export const ACTION_PAUSE = 4;
export const ACTION_CONFIRM = 8;
export const ACTION_REFILL = 16;
export const ACTION_SELL = 32;

const MOVE = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
};

export function createInput(canvas, hooks) {
  let actions = 0;
  let lastMoveAt = 0;

  function queueMove(code) {
    const now = performance.now();
    if (now - lastMoveAt > 140) {
      hooks.move(MOVE[code][0], MOVE[code][1]);
      lastMoveAt = now;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    if (MOVE[event.code]) {
      if (!event.repeat) queueMove(event.code);
      else queueMove(event.code);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'Space':
      case 'Enter':
        actions |= ACTION_APPLY;
        event.preventDefault();
        break;
      case 'KeyN': actions |= ACTION_END_DAY; break;
      case 'KeyP':
      case 'Escape': actions |= ACTION_PAUSE; break;
      case 'KeyR': actions |= ACTION_REFILL; break;
      case 'KeyB': actions |= ACTION_SELL; break;
      case 'KeyM': hooks.toggleMute(); break;
      case 'Digit1': hooks.pickTool('hoe'); break;
      case 'Digit2': hooks.pickTool('water'); break;
      case 'Digit3': hooks.pickTool('harvest'); break;
      case 'Digit4': hooks.pickTool('clear'); break;
      case 'Digit5': hooks.pickTool('fertilizer'); break;
      case 'Digit6': hooks.pickSeed(0); break;
      case 'Digit7': hooks.pickSeed(1); break;
      case 'Digit8': hooks.pickSeed(2); break;
      case 'Digit9': hooks.pickSeed(3); break;
      case 'Digit0': hooks.pickSeed(4); break;
      case 'Minus': hooks.pickSeed(5); break;
      default: return;
    }
    event.preventDefault();
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    hooks.click(x, y);
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    hooks.hover(x, y);
  });

  return {
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    queueApply() { actions |= ACTION_APPLY; },
    queueEndDay() { actions |= ACTION_END_DAY; },
  };
}
