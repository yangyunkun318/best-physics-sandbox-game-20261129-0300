// The screenshot scenes behind ?shot=start|build|collapse|result. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, so the frame is what a short game really looks like and the same
// seed always gives the same frame.
import { STEP, TOOL_BALL, TOOL_BLOCK, TOOL_PLANK, TOOL_WHEEL } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const IDLE_MOUSE = { x: 900, y: 380, down: false };

function stepFor(world, seconds, mouse) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, mouse ?? IDLE_MOUSE);
}

/** A small starter build: a ramp, a stack and a rolling ball, so the title
 * screen sits over a yard that already looks played in. */
function starterBuild(world) {
  world.placePart(TOOL_BLOCK, 420, 700, 0);
  world.placePart(TOOL_BLOCK, 420, 648, 0);
  world.placePart(TOOL_PLANK, 520, 640, -0.5);
  world.placePart(TOOL_WHEEL, 640, 690, 0);
  world.placePart(TOOL_BALL, 700, 620, 0);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. `start` is the title over a live yard; `build`
 * is the toolbar in use with a plank being dragged; `collapse` is the
 * cannon's ball mid-hit with crates tumbling; `result` is the tower down.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'build') {
    starterBuild(world);
    stepFor(world, 2);
    world.state.tool = TOOL_PLANK;
    world.state.dragStart = { x: 760, y: 480 };
    world.state.dragCurrent = { x: 900, y: 420 };
    world.placePart(TOOL_BALL, 560, 560, 0);
    stepFor(world, 0.8);
    return { screen: SCREEN_PLAY, best: 1240 };
  }
  if (name === 'collapse') {
    starterBuild(world);
    stepFor(world, 1);
    // Aim at the tower's top rows and fire; stop once the tower is visibly
    // coming apart rather than after a fixed time.
    world.step(STEP, { x: 1060, y: 470, down: false });
    world.fire();
    for (let i = 0; i < 200; i += 1) {
      world.step(STEP, { x: 1060, y: 470, down: false });
      const flying = world.state.crates.filter((c) => Math.hypot(c.vx, c.vy) > 180).length;
      const off = world.state.crates.filter((c) => c.y > 660 || c.x < 880).length;
      if (flying >= 4 || off >= 3) break;
    }
    return { screen: SCREEN_PLAY, best: 1240 };
  }
  if (name === 'result') {
    world.setMode('sandbox');
    // Knock the tower down the honest way: cannon balls arced into the
    // tower's top rows. The aim points are above the tower on purpose: the
    // ball drops as it flies, so aiming straight at the crates falls short
    // under the platform. If any crates survive the cannon, finish them
    // with bombs at the tower's foot.
    const aims = [
      { x: 499, y: 377 },
      { x: 510, y: 394 },
      { x: 522, y: 419 },
      { x: 505, y: 386 },
      { x: 515, y: 405 },
      { x: 499, y: 377 },
      { x: 510, y: 394 },
      { x: 522, y: 419 },
    ];
    for (let shot = 0; shot < aims.length && !world.state.won; shot += 1) {
      world.step(STEP, { x: aims[shot].x, y: aims[shot].y, down: false });
      world.fire();
      stepFor(world, 1.4, { x: aims[shot].x, y: aims[shot].y, down: false });
    }
    if (!world.state.won) {
      world.placePart(4, 1000, 700, 0);
      world.placePart(4, 1120, 700, 0);
      stepFor(world, 3);
    }
    stepFor(world, 1.5);
    return { screen: world.state.won ? SCREEN_WON : SCREEN_PLAY, best: Math.max(world.state.score, 1240) };
  }
  // start: the title over a live yard.
  starterBuild(world);
  stepFor(world, 4);
  return { screen: SCREEN_TITLE, best: 1240 };
}
