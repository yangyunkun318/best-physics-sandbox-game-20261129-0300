// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, play, paused, tower down and out of balls.
//
// ?seed=N fixes the spawn jitter. ?shot=start|build|collapse|result (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, TOOL_BOMB, TOOL_ERASE, TOOL_PLANK } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FIRE, EVENT_LOSE, EVENT_WIN } from './world.js';
import {
  ACTION_CLEAR,
  ACTION_CONFIRM,
  ACTION_FIRE,
  ACTION_MODE,
  ACTION_PAUSE,
  ACTION_RESET,
  createInput,
} from './input.js';
import {
  createRenderer,
  SCREEN_LOST,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WON,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let plankDrag = null;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce('Playing. Knock every crate off the platform. Five balls.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WON : SCREEN_LOST;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(
      won
        ? `Tower down! Score ${world.state.score}. Best ${best}.`
        : `Out of balls. ${world.state.crates.length - world.state.down} crates still standing. Score ${world.state.score}.`,
    );
  }

  function handleToolbar(button) {
    if (button.tool !== undefined) {
      world.state.tool = button.tool;
      world.state.message = '';
    } else if (button.id === 'fire') {
      const events = world.fire();
      if (events & EVENT_FIRE) announce('Fired.');
    } else if (button.id === 'mode') {
      world.setMode(world.state.mode === 'challenge' ? 'sandbox' : 'challenge');
    } else if (button.id === 'pause') {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (button.id === 'clear') {
      world.clearParts();
      announce('Cleared your parts. The tower stands.');
    }
  }

  function handlePress(taken) {
    const button = input.buttonAt(taken.x, taken.y);
    if (button) {
      handleToolbar(button);
      return;
    }
    if (taken.button === 2) {
      world.eraseAt(taken.x, taken.y);
      return;
    }
    if (world.state.tool === TOOL_ERASE) {
      world.eraseAt(taken.x, taken.y);
      return;
    }
    const grabbed = world.bodyAt(taken.x, taken.y);
    if (grabbed && grabbed.kind !== 'ground' && grabbed.kind !== 'platform' && grabbed.kind !== 'wall') {
      world.state.grabbed = grabbed;
      return;
    }
    if (world.state.tool === TOOL_PLANK) {
      plankDrag = { x: taken.x, y: taken.y };
      world.state.dragStart = { x: taken.x, y: taken.y };
      world.state.dragCurrent = { x: taken.x, y: taken.y };
      return;
    }
    if (world.state.tool === TOOL_BOMB) {
      world.placePart(TOOL_BOMB, taken.x, taken.y, 0);
      return;
    }
    world.placePart(world.state.tool, taken.x, taken.y, 0);
  }

  function handleRelease(taken) {
    if (plankDrag) {
      const dx = taken.x - plankDrag.x;
      const dy = taken.y - plankDrag.y;
      const len = Math.hypot(dx, dy);
      if (len >= 12) {
        const angle = Math.atan2(dy, dx);
        const clamped = Math.max(40, Math.min(220, len));
        const mx = plankDrag.x + Math.cos(angle) * clamped / 2;
        const my = plankDrag.y + Math.sin(angle) * clamped / 2;
        // A plank is 120 long by default; scale its body to the drag.
        const body = world.placePart(TOOL_PLANK, mx, my, angle);
        if (body) {
          body.hw = clamped / 2;
        }
      } else {
        world.placePart(TOOL_PLANK, plankDrag.x, plankDrag.y, 0);
      }
      plankDrag = null;
      world.state.dragStart = null;
      world.state.dragCurrent = null;
    }
    world.state.grabbed = null;
  }

  function step(actions, taken) {
    const mouse = { x: input.mouse.x, y: input.mouse.y, down: input.mouse.down };
    if (plankDrag) {
      world.state.dragCurrent = { x: input.mouse.x, y: input.mouse.y };
    }
    if (world.state.tool === TOOL_ERASE && input.mouse.down) {
      world.eraseAt(input.mouse.x, input.mouse.y);
    }
    const events = world.step(STEP, mouse);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_LOSE) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const taken = input.take();
    if (taken.tool >= 0) {
      world.state.tool = taken.tool;
      world.state.message = '';
    }
    const actions = taken.actions;
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM || taken.pressed) {
        startGame();
      }
    } else if (screen === SCREEN_WON) {
      if (actions & (ACTION_CONFIRM | ACTION_RESET)) startGame();
    } else if (screen === SCREEN_LOST) {
      if (actions & ACTION_RESET || actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else if (taken.pressed) {
        const button = input.buttonAt(taken.x, taken.y);
        if (button) handleToolbar(button);
      }
    } else {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_FIRE) {
        const events = world.fire();
        if (events & EVENT_FIRE) announce('Fired.');
      } else if (actions & ACTION_CLEAR) {
        world.clearParts();
        announce('Cleared your parts. The tower stands.');
      } else if (actions & ACTION_RESET) {
        startGame();
      } else if (actions & ACTION_MODE) {
        world.setMode(world.state.mode === 'challenge' ? 'sandbox' : 'challenge');
      }
      if (taken.pressed) handlePress(taken);
      if (taken.released) handleRelease(taken);
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions, taken);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Topple Yard. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
