// Topple Yard's input: the pointer in canvas coordinates, one-shot key
// presses, and the toolbar buttons it hits. The caller decides what a
// press means (a toolbar button, a grab, a placement, an erase); this file
// only reports it.
import { FIELD } from './config.js';
import { toolbarButtons } from './render.js';

export const ACTION_FIRE = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_CLEAR = 8;
export const ACTION_RESET = 16;
export const ACTION_MODE = 32;

export function createInput(canvas) {
  const mouse = { x: FIELD.width / 2, y: 300, down: false, pressed: false, released: false, button: 0 };
  let actions = 0;
  let toolPress = -1;

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function onMove(event) {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
  }

  function onDown(event) {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.pressed = true;
    mouse.button = event.button;
    event.preventDefault();
  }

  function onUp(event) {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = false;
    mouse.released = true;
  }

  function onKey(event) {
    if (event.repeat) return;
    const key = event.key;
    if (key >= '1' && key <= '6') {
      toolPress = Number(key) - 1;
    } else if (key === 'f' || key === 'F') {
      actions |= ACTION_FIRE;
    } else if (key === ' ') {
      actions |= ACTION_FIRE | ACTION_CONFIRM;
      event.preventDefault();
    } else if (key === 'Enter') {
      actions |= ACTION_CONFIRM;
    } else if (key === 'p' || key === 'P' || key === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (key === 'c' || key === 'C') {
      actions |= ACTION_CLEAR;
    } else if (key === 'r' || key === 'R') {
      actions |= ACTION_RESET;
    } else if (key === 'm' || key === 'M') {
      actions |= ACTION_MODE;
    }
  }

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('keydown', onKey);

  /** The toolbar button under the pointer, if any. */
  function buttonAt(x, y) {
    for (const button of toolbarButtons()) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        return button;
      }
    }
    return null;
  }

  /** One-shot presses since the last call: actions, a tool key, and the
   * pointer's pressed/released edges. */
  function take() {
    const taken = {
      actions,
      tool: toolPress,
      pressed: mouse.pressed,
      released: mouse.released,
      button: mouse.button,
      x: mouse.x,
      y: mouse.y,
    };
    actions = 0;
    toolPress = -1;
    mouse.pressed = false;
    mouse.released = false;
    return taken;
  }

  return { mouse, take, buttonAt };
}
