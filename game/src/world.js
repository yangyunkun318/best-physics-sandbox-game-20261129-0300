// Topple Yard's rules and state, with no drawing and no browser in it:
// the physics world, the build tools, the cannon, the target crates, the
// score and the challenge. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing
// about screens or sound.
import { createPhysics, createBody, wakeBody } from './physics.js';
import {
  BALL_BONUS,
  BUILD_SCORE,
  CANNON,
  CHALLENGE_BALLS,
  FIELD,
  MAX_PARTS,
  PLATFORM,
  TARGET_SCORE,
  TOOL_BALL,
  TOOL_BLOCK,
  TOOL_BOMB,
  TOOL_ERASE,
  TOOL_PLANK,
  TOOL_WHEEL,
  TOWER,
} from './config.js';

export const EVENT_DOWN = 1;
export const EVENT_WIN = 2;
export const EVENT_LOSE = 4;
export const EVENT_EXPLODE = 8;
export const EVENT_FIRE = 16;

const BOMB_FUSE = 2.5;
const BOMB_RADIUS = 230;
const BOMB_POWER = 950;
const FIRE_COOLDOWN = 0.35;
const GRAB_STIFFNESS = 9;

/** A target crate is down once it leaves the platform: off either side, or
 * fallen below its top. */
export function isDown(crate) {
  return (
    crate.y > PLATFORM.y + 20 ||
    crate.x < PLATFORM.x ||
    crate.x > PLATFORM.x + PLATFORM.width
  );
}

function crateBody(random, col, row) {
  return createBody('box', {
    x: TOWER.x + col * 50 + 25,
    y: PLATFORM.y - 25 - row * 50,
    hw: 24,
    hh: 24,
    mass: 2,
    friction: 0.4,
    restitution: 0,
    kind: 'crate',
    color: '#d97b3f',
    target: true,
  });
}

function partBody(tool, x, y, angle, random) {
  if (tool === TOOL_BLOCK) {
    return createBody('box', {
      x, y, hw: 25, hh: 25, angle: angle + (random() - 0.5) * 0.1,
      mass: 1.5, friction: 0.55, restitution: 0.05, kind: 'block', color: '#b98a56',
    });
  }
  if (tool === TOOL_PLANK) {
    return createBody('box', {
      x, y, hw: 60, hh: 6, angle,
      mass: 1, friction: 0.55, restitution: 0.05, kind: 'plank', color: '#a9713d',
    });
  }
  if (tool === TOOL_BALL) {
    return createBody('circle', {
      x, y, r: 22, mass: 3, friction: 0.4, restitution: 0.35, kind: 'ball', color: '#7d8aa0',
    });
  }
  if (tool === TOOL_WHEEL) {
    return createBody('circle', {
      x, y, r: 26, mass: 2, friction: 0.15, restitution: 0.2, kind: 'wheel', color: '#3a3f47',
    });
  }
  if (tool === TOOL_BOMB) {
    return createBody('circle', {
      x, y, r: 18, mass: 2, friction: 0.4, restitution: 0.1, kind: 'bomb', color: '#22242a',
      fuse: BOMB_FUSE,
    });
  }
  return null;
}

export function createWorld(random) {
  const physics = createPhysics();
  const state = {
    physics,
    parts: [],
    crates: [],
    particles: [],
    explosions: [],
    mode: 'challenge',
    tool: TOOL_BLOCK,
    score: 0,
    down: 0,
    ballsLeft: CHALLENGE_BALLS,
    shotsFired: 0,
    elapsed: 0,
    cooldown: 0,
    won: false,
    lost: false,
    aim: { x: 900, y: 400 },
    cannonAngle: CANNON.angle,
    grabbed: null,
    grabPoint: null,
    dragStart: null,
    dragCurrent: null,
    placing: null,
    message: '',
  };

  function buildStatics() {
    physics.add(createBody('box', {
      x: FIELD.width / 2, y: FIELD.groundY + 40, hw: FIELD.width / 2 + 80, hh: 40,
      static: true, kind: 'ground', color: '#5d7a45',
    }));
    physics.add(createBody('box', {
      x: PLATFORM.x + PLATFORM.width / 2, y: PLATFORM.y + PLATFORM.height / 2,
      hw: PLATFORM.width / 2, hh: PLATFORM.height / 2,
      static: true, kind: 'platform', color: '#8a6a45',
    }));
    physics.add(createBody('box', {
      x: -20, y: FIELD.height / 2, hw: 20, hh: FIELD.height / 2,
      static: true, kind: 'wall', color: '#00000000',
    }));
    physics.add(createBody('box', {
      x: FIELD.width + 20, y: FIELD.height / 2, hw: 20, hh: FIELD.height / 2,
      static: true, kind: 'wall', color: '#00000000',
    }));
  }

  function buildTower() {
    for (let row = 0; row < TOWER.rows; row += 1) {
      for (let col = 0; col < TOWER.cols; col += 1) {
        const crate = crateBody(random, col, row);
        state.crates.push(crate);
        physics.add(crate);
      }
    }
  }

  function reset() {
    for (const part of state.parts) physics.remove(part);
    for (const crate of state.crates) physics.remove(crate);
    state.parts = [];
    state.crates = [];
    state.particles = [];
    state.explosions = [];
    state.score = 0;
    state.down = 0;
    state.ballsLeft = CHALLENGE_BALLS;
    state.shotsFired = 0;
    state.elapsed = 0;
    state.cooldown = 0;
    state.won = false;
    state.lost = false;
    state.grabbed = null;
    state.grabPoint = null;
    state.dragStart = null;
    state.dragCurrent = null;
    state.message = '';
    buildTower();
  }

  function clearParts() {
    for (const part of state.parts) physics.remove(part);
    state.parts = [];
  }

  function setMode(mode) {
    if (state.mode === mode) return;
    state.mode = mode;
    if (mode === 'sandbox') state.ballsLeft = Infinity;
    else state.ballsLeft = CHALLENGE_BALLS;
    state.message = mode === 'sandbox' ? 'Sandbox: build anything, balls are free.' : 'Challenge: knock every crate off the platform.';
  }

  /** The barrel tip, where a fired ball starts. */
  function barrelTip() {
    const len = 52;
    return {
      x: CANNON.x + Math.cos(state.cannonAngle) * len,
      y: CANNON.y + Math.sin(state.cannonAngle) * len,
    };
  }

  function fire() {
    if (state.cooldown > 0 || state.won || state.lost) return 0;
    if (state.mode === 'challenge' && state.ballsLeft <= 0) return 0;
    const tip = barrelTip();
    const ball = createBody('circle', {
      x: tip.x,
      y: tip.y,
      r: CANNON.radius,
      mass: 8,
      friction: 0.3,
      restitution: 0.2,
      kind: 'cannonball',
      color: '#2f333a',
      vx: Math.cos(state.cannonAngle) * CANNON.power,
      vy: Math.sin(state.cannonAngle) * CANNON.power,
    });
    physics.add(ball);
    state.parts.push(ball);
    state.shotsFired += 1;
    state.cooldown = FIRE_COOLDOWN;
    if (state.mode === 'challenge') state.ballsLeft -= 1;
    return EVENT_FIRE;
  }

  function placePart(tool, x, y, angle) {
    if (state.parts.length >= MAX_PARTS) return null;
    const body = partBody(tool, x, y, angle, random);
    if (!body) return null;
    physics.add(body);
    state.parts.push(body);
    state.score += BUILD_SCORE;
    return body;
  }

  function eraseAt(x, y) {
    for (let i = state.parts.length - 1; i >= 0; i -= 1) {
      const part = state.parts[i];
      if (part.kind === 'cannonball') continue;
      const dx = x - part.x;
      const dy = y - part.y;
      const hit =
        part.shape === 'circle'
          ? dx * dx + dy * dy <= (part.r + 6) * (part.r + 6)
          : Math.abs(dx * Math.cos(-part.angle) - dy * Math.sin(-part.angle)) <= part.hw + 6 &&
            Math.abs(dx * Math.sin(-part.angle) + dy * Math.cos(-part.angle)) <= part.hh + 6;
      if (hit) {
        physics.remove(part);
        state.parts.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  function bodyAt(x, y) {
    for (let i = state.parts.length - 1; i >= 0; i -= 1) {
      const part = state.parts[i];
      const dx = x - part.x;
      const dy = y - part.y;
      const inside =
        part.shape === 'circle'
          ? dx * dx + dy * dy <= part.r * part.r
          : Math.abs(dx * Math.cos(-part.angle) - dy * Math.sin(-part.angle)) <= part.hw &&
            Math.abs(dx * Math.sin(-part.angle) + dy * Math.cos(-part.angle)) <= part.hh;
      if (inside) return part;
    }
    for (const crate of state.crates) {
      const dx = x - crate.x;
      const dy = y - crate.y;
      if (Math.abs(dx) <= crate.hw + 4 && Math.abs(dy) <= crate.hh + 4) return crate;
    }
    return null;
  }

  function explode(bomb) {
    physics.remove(bomb);
    const index = state.parts.indexOf(bomb);
    if (index !== -1) state.parts.splice(index, 1);
    state.explosions.push({ x: bomb.x, y: bomb.y, age: 0 });
    for (let i = 0; i < 26; i += 1) {
      const a = random() * Math.PI * 2;
      const speed = 80 + random() * 420;
      state.particles.push({
        x: bomb.x, y: bomb.y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 120,
        life: 0.5 + random() * 0.5, age: 0,
        color: ['#ff9a3c', '#ffcf5c', '#e2583e', '#8a8f98'][i % 4],
      });
    }
    for (const body of physics.bodies) {
      if (body.static || body === bomb) continue;
      const dx = body.x - bomb.x;
      const dy = body.y - bomb.y;
      const dist = Math.hypot(dx, dy);
      if (dist > BOMB_RADIUS || dist === 0) continue;
      const push = BOMB_POWER * (1 - dist / BOMB_RADIUS);
      body.vx += (dx / dist) * push * body.invMass * 8;
      body.vy += (dy / dist) * push * body.invMass * 8 - 160 * body.invMass;
      body.av += (random() - 0.5) * 6;
      wakeBody(body);
    }
    return EVENT_EXPLODE;
  }

  function updateParticles(dt) {
    for (const p of state.particles) {
      p.age += dt;
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    state.particles = state.particles.filter((p) => p.age < p.life && p.y < FIELD.groundY + 4);
    for (const e of state.explosions) e.age += dt;
    state.explosions = state.explosions.filter((e) => e.age < 0.45);
  }

  /** One fixed step. `mouse` carries the pointer and what it did this frame. */
  function step(dt, mouse) {
    let events = 0;
    state.elapsed += dt;
    if (state.cooldown > 0) state.cooldown -= dt;

    // Aim the cannon at the pointer, inside its upward arc.
    const aimAngle = Math.atan2(mouse.y - CANNON.y, mouse.x - CANNON.x);
    state.cannonAngle = Math.max(-1.25, Math.min(-0.12, aimAngle));
    state.aim = { x: mouse.x, y: mouse.y };

    // Dragging a part pulls it toward the pointer on a stiff spring.
    if (state.grabbed && mouse.down) {
      wakeBody(state.grabbed);
      state.grabbed.vx = (mouse.x - state.grabbed.x) * GRAB_STIFFNESS;
      state.grabbed.vy = (mouse.y - state.grabbed.y) * GRAB_STIFFNESS;
      state.grabbed.av *= 0.8;
    } else if (state.grabbed) {
      state.grabbed = null;
    }

    physics.step(dt);

    // Bombs tick down, and go off on a hard knock: a sudden loss of speed
    // in one step means they hit something solid.
    for (const part of [...state.parts]) {
      if (part.kind !== 'bomb') continue;
      const speed = Math.hypot(part.vx, part.vy);
      const hitHard = part.lastSpeed !== undefined && part.lastSpeed > 300 && speed < part.lastSpeed - 250;
      part.lastSpeed = speed;
      part.fuse -= dt;
      if (part.fuse <= 0 || hitHard) {
        events |= explode(part);
      }
    }

    // A crate that leaves the platform scores once.
    for (const crate of state.crates) {
      if (!crate.counted && isDown(crate)) {
        crate.counted = true;
        state.down += 1;
        state.score += TARGET_SCORE;
        events |= EVENT_DOWN;
      }
    }
    updateParticles(dt);

    if (!state.won && state.down >= state.crates.length && state.crates.length > 0) {
      state.won = true;
      if (state.mode === 'challenge') state.score += state.ballsLeft * BALL_BONUS;
      events |= EVENT_WIN;
    } else if (!state.won && !state.lost && state.mode === 'challenge' && state.ballsLeft <= 0 && state.cooldown <= 0) {
      // Out of balls: lost only once the last ball has settled or left.
      const flying = state.parts.some((p) => p.kind === 'cannonball' && Math.hypot(p.vx, p.vy) > 40);
      if (!flying && state.down < state.crates.length) {
        state.lost = true;
        events |= EVENT_LOSE;
      }
    }
    return events;
  }

  buildStatics();
  buildTower();
  return {
    state,
    reset,
    clearParts,
    setMode,
    fire,
    placePart,
    eraseAt,
    bodyAt,
    step,
    barrelTip,
  };
}
