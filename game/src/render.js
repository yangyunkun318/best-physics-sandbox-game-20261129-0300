// Topple Yard's drawing: the sky and yard, every body, the toolbar and
// HUD, the cannon's aim dots, particles, and the title/pause/end screens.
// Pure drawing: it reads the world state and never changes it.
import {
  CANNON,
  CHALLENGE_BALLS,
  FIELD,
  PLATFORM,
  TOOLBAR_HEIGHT,
  TOOLBAR_X,
  TOOLBAR_Y,
  TOOL_COUNT,
  TOOL_NAMES,
  TOOL_KEYS,
} from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_WON = 3;
export const SCREEN_LOST = 4;

const TOOL_BUTTON_WIDTH = 96;
const TOOL_BUTTON_GAP = 8;
const ACTION_GAP = 10;

/** The toolbar's buttons, in layout order, for hit-testing and drawing. */
export function toolbarButtons() {
  const buttons = [];
  let x = TOOLBAR_X;
  for (let tool = 0; tool < TOOL_COUNT; tool += 1) {
    buttons.push({ id: `tool-${tool}`, tool, x, y: TOOLBAR_Y, w: TOOL_BUTTON_WIDTH, h: TOOLBAR_HEIGHT });
    x += TOOL_BUTTON_WIDTH + TOOL_BUTTON_GAP;
  }
  x += 16;
  buttons.push({ id: 'fire', x, y: TOOLBAR_Y, w: 110, h: TOOLBAR_HEIGHT });
  x += 110 + ACTION_GAP;
  buttons.push({ id: 'mode', x, y: TOOLBAR_Y, w: 150, h: TOOLBAR_HEIGHT });
  x += 150 + ACTION_GAP;
  buttons.push({ id: 'pause', x, y: TOOLBAR_Y, w: 84, h: TOOLBAR_HEIGHT });
  x += 84 + ACTION_GAP;
  buttons.push({ id: 'clear', x, y: TOOLBAR_Y, w: 84, h: TOOLBAR_HEIGHT });
  return buttons;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrate(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = '#d97b3f';
  ctx.fillRect(-body.hw, -body.hh, body.hw * 2, body.hh * 2);
  ctx.strokeStyle = '#8a4a1d';
  ctx.lineWidth = 3;
  ctx.strokeRect(-body.hw, -body.hh, body.hw * 2, body.hh * 2);
  ctx.beginPath();
  ctx.moveTo(-body.hw, -body.hh);
  ctx.lineTo(body.hw, body.hh);
  ctx.moveTo(body.hw, -body.hh);
  ctx.lineTo(-body.hw, body.hh);
  ctx.stroke();
  // A star marks the target crates.
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 11 : 5;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBox(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = body.color;
  ctx.fillRect(-body.hw, -body.hh, body.hw * 2, body.hh * 2);
  ctx.strokeStyle = 'rgba(60, 35, 10, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-body.hw, -body.hh, body.hw * 2, body.hh * 2);
  ctx.strokeStyle = 'rgba(60, 35, 10, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-body.hw + 4, 0);
  ctx.lineTo(body.hw - 4, 0);
  ctx.stroke();
  ctx.restore();
}

function drawCircle(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  if (body.kind === 'wheel') {
    ctx.fillStyle = '#2c2f36';
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(0, 0, body.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2c2f36';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const a = body.angle + (i * Math.PI * 2) / 3;
      ctx.moveTo(Math.cos(a) * body.r * 0.45, Math.sin(a) * body.r * 0.45);
      ctx.lineTo(Math.cos(a) * body.r * 0.95, Math.sin(a) * body.r * 0.95);
    }
    ctx.stroke();
  } else if (body.kind === 'bomb') {
    ctx.fillStyle = '#22242a';
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6a45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -body.r);
    ctx.quadraticCurveTo(8, -body.r - 10, 14, -body.r - 8);
    ctx.stroke();
    ctx.fillStyle = body.fuse !== undefined && body.fuse < 0.8 ? '#ff5c2a' : '#ffd23c';
    ctx.beginPath();
    ctx.arc(14, -body.r - 8, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.arc(-6, -7, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = body.color;
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 20, 25, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.beginPath();
    ctx.arc(-body.r * 0.35, -body.r * 0.35, body.r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBody(ctx, body) {
  if (body.kind === 'ground' || body.kind === 'wall') return;
  if (body.kind === 'platform') return; // The platform is drawn with the yard.
  if (body.shape === 'box' && body.kind === 'crate') drawCrate(ctx, body);
  else if (body.shape === 'box') drawBox(ctx, body);
  else drawCircle(ctx, body);
}

function drawYard(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.7, '#cfeefb');
  sky.addColorStop(1, '#eef7e2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FIELD.width, FIELD.groundY);
  // Sun and clouds.
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.arc(1150, 110, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (const [cx, cy, s] of [[260, 130, 1], [620, 90, 0.7], [950, 170, 0.85]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40 * s, cy + 6, 48 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#8fb573';
  ctx.beginPath();
  ctx.moveTo(0, FIELD.groundY);
  ctx.quadraticCurveTo(320, FIELD.groundY - 90, 640, FIELD.groundY);
  ctx.quadraticCurveTo(960, FIELD.groundY - 70, 1280, FIELD.groundY);
  ctx.closePath();
  ctx.fill();
  // Ground: grass on top, dirt below.
  ctx.fillStyle = '#6da344';
  ctx.fillRect(0, FIELD.groundY, FIELD.width, 14);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, FIELD.groundY + 14, FIELD.width, FIELD.height - FIELD.groundY - 14);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  for (let x = 30; x < FIELD.width; x += 90) {
    ctx.fillRect(x, FIELD.groundY + 30, 26, 8);
    ctx.fillRect(x + 40, FIELD.groundY + 52, 20, 7);
  }
  // The platform: wooden planks on two posts.
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(PLATFORM.x + 14, PLATFORM.y + PLATFORM.height, 16, FIELD.groundY - PLATFORM.y - PLATFORM.height);
  ctx.fillRect(PLATFORM.x + PLATFORM.width - 30, PLATFORM.y + PLATFORM.height, 16, FIELD.groundY - PLATFORM.y - PLATFORM.height);
  ctx.fillStyle = '#8a6a45';
  ctx.fillRect(PLATFORM.x, PLATFORM.y, PLATFORM.width, PLATFORM.height);
  ctx.strokeStyle = '#5d4126';
  ctx.lineWidth = 2;
  for (let x = PLATFORM.x + 55; x < PLATFORM.x + PLATFORM.width; x += 55) {
    ctx.beginPath();
    ctx.moveTo(x, PLATFORM.y);
    ctx.lineTo(x, PLATFORM.y + PLATFORM.height);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(PLATFORM.x, PLATFORM.y + PLATFORM.height);
  ctx.lineTo(PLATFORM.x + PLATFORM.width, PLATFORM.y + PLATFORM.height);
  ctx.stroke();
}

function drawCannon(ctx, state) {
  const baseX = CANNON.x;
  const baseY = CANNON.y;
  ctx.save();
  ctx.fillStyle = '#5d4126';
  ctx.beginPath();
  ctx.arc(baseX, baseY + 34, 46, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(baseX - 46, baseY + 30, 92, 10);
  ctx.translate(baseX, baseY);
  ctx.rotate(state.cannonAngle);
  ctx.fillStyle = '#3a3f47';
  roundRect(ctx, -14, -13, 66, 26, 10);
  ctx.fill();
  ctx.fillStyle = '#22242a';
  ctx.beginPath();
  ctx.arc(56, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#565b66';
  ctx.beginPath();
  ctx.arc(56, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAim(ctx, state) {
  if (state.won || state.lost) return;
  const tip = {
    x: CANNON.x + Math.cos(state.cannonAngle) * 66,
    y: CANNON.y + Math.sin(state.cannonAngle) * 66,
  };
  let x = tip.x;
  let y = tip.y;
  let vx = Math.cos(state.cannonAngle) * CANNON.power;
  let vy = Math.sin(state.cannonAngle) * CANNON.power;
  ctx.fillStyle = 'rgba(40, 40, 50, 0.55)';
  for (let i = 0; i < 16; i += 1) {
    const dt = 1 / 60;
    for (let s = 0; s < 5; s += 1) {
      vy += 1500 * dt;
      x += vx * dt;
      y += vy * dt;
    }
    if (y > FIELD.groundY || x > FIELD.width) break;
    ctx.beginPath();
    ctx.arc(x, y, i % 4 === 0 ? 4 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGhost(ctx, state) {
  if (!state.dragStart || !state.dragCurrent) return;
  const sx = state.dragStart.x;
  const sy = state.dragStart.y;
  const cx = state.dragCurrent.x;
  const cy = state.dragCurrent.y;
  ctx.save();
  ctx.globalAlpha = 0.45;
  if (state.tool === 1) {
    const angle = Math.atan2(cy - sy, cx - sx);
    const len = Math.max(40, Math.min(220, Math.hypot(cx - sx, cy - sy)));
    const mx = sx + Math.cos(angle) * len / 2;
    const my = sy + Math.sin(angle) * len / 2;
    ctx.translate(mx, my);
    ctx.rotate(angle);
    ctx.fillStyle = '#a9713d';
    ctx.fillRect(-len / 2, -6, len, 12);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = '#fff';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.fillStyle = '#b98a56';
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const e of state.explosions) {
    const r = 20 + e.age * 320;
    ctx.globalAlpha = Math.max(0, 0.8 - e.age * 1.8);
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.arc(e.x, e.y, Math.max(4, 26 - e.age * 50), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawToolIcon(ctx, tool, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#3a2c18';
  if (tool === 0) {
    ctx.fillRect(-16, -16, 32, 32);
    ctx.strokeStyle = '#3a2c18';
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();
  } else if (tool === 1) {
    ctx.fillRect(-24, -5, 48, 10);
  } else if (tool === 2) {
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
  } else if (tool === 3) {
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (tool === 4) {
    ctx.beginPath();
    ctx.arc(0, 3, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a2c18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(6, -18, 12, -16);
    ctx.stroke();
    ctx.fillStyle = '#ff5c2a';
    ctx.beginPath();
    ctx.arc(12, -16, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#3a2c18';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, -12);
    ctx.lineTo(12, 12);
    ctx.moveTo(12, -12);
    ctx.lineTo(-12, 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawToolbar(ctx, state) {
  const buttons = toolbarButtons();
  ctx.fillStyle = 'rgba(30, 26, 18, 0.82)';
  roundRect(ctx, TOOLBAR_X - 8, TOOLBAR_Y - 4, 1256, TOOLBAR_HEIGHT + 8, 12);
  ctx.fill();
  for (const button of buttons) {
    const selected = button.tool !== undefined && button.tool === state.tool;
    ctx.fillStyle = selected ? '#ffcf5c' : 'rgba(255, 255, 255, 0.14)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 9);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#fff3d6';
      ctx.lineWidth = 2;
      roundRect(ctx, button.x, button.y, button.w, button.h, 9);
      ctx.stroke();
    }
    ctx.fillStyle = selected ? '#3a2c18' : '#f5efe2';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    if (button.tool !== undefined) {
      drawToolIcon(ctx, button.tool, button.x + button.w / 2, button.y + 20);
      ctx.fillText(`${TOOL_NAMES[button.tool]} ${TOOL_KEYS[button.tool]}`, button.x + button.w / 2, button.y + 46);
    } else if (button.id === 'fire') {
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('FIRE', button.x + button.w / 2, button.y + 24);
      ctx.font = '12px sans-serif';
      ctx.fillText('F / Space', button.x + button.w / 2, button.y + 44);
    } else if (button.id === 'mode') {
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(state.mode === 'challenge' ? 'Challenge' : 'Sandbox', button.x + button.w / 2, button.y + 24);
      ctx.font = '12px sans-serif';
      ctx.fillText('M to switch', button.x + button.w / 2, button.y + 44);
    } else if (button.id === 'pause') {
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('Pause', button.x + button.w / 2, button.y + 24);
      ctx.font = '12px sans-serif';
      ctx.fillText('P', button.x + button.w / 2, button.y + 44);
    } else {
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('Clear', button.x + button.w / 2, button.y + 24);
      ctx.font = '12px sans-serif';
      ctx.fillText('C', button.x + button.w / 2, button.y + 44);
    }
  }
}

function drawHud(ctx, state, best) {
  const targets = `${state.down}/${state.crates.length}`;
  const balls = state.mode === 'challenge' ? `${state.ballsLeft}` : '∞';
  const text = `SCORE ${state.score}   ·   TARGETS ${targets}   ·   BALLS ${balls}   ·   PARTS ${state.parts.length}   ·   BEST ${best}`;
  ctx.font = 'bold 17px sans-serif';
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(30, 26, 18, 0.72)';
  roundRect(ctx, (FIELD.width - w) / 2, 74, w, 30, 9);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.textAlign = 'center';
  ctx.fillText(text, FIELD.width / 2, 95);
  if (state.message) {
    ctx.font = '14px sans-serif';
    ctx.fillStyle = 'rgba(30, 26, 18, 0.8)';
    const mw = ctx.measureText(state.message).width + 24;
    roundRect(ctx, (FIELD.width - mw) / 2, 110, mw, 24, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(state.message, FIELD.width / 2, 127);
  }
}

function dim(ctx) {
  ctx.fillStyle = 'rgba(20, 18, 24, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function panel(ctx, lines, title) {
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText(title, FIELD.width / 2, 300);
  ctx.font = '20px sans-serif';
  let y = 350;
  for (const line of lines) {
    ctx.fillText(line, FIELD.width / 2, y);
    y += 34;
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function draw(state, screen, best) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    drawYard(ctx);
    drawAim(ctx, state);
    for (const body of state.physics.bodies) drawBody(ctx, body);
    drawCannon(ctx, state);
    drawGhost(ctx, state);
    drawParticles(ctx, state);
    drawToolbar(ctx, state);
    drawHud(ctx, state, best);
    if (screen === SCREEN_TITLE) {
      dim(ctx);
      panel(ctx, [
        'Build with blocks, planks, balls, wheels and bombs.',
        'Aim the cannon with the mouse, fire with F or Space.',
        'Knock every starred crate off the platform — 5 balls.',
        'Drag parts to move them. 1–6 pick a tool, C clears, M switches mode.',
        '',
        'Click or press Space to start.',
      ], 'TOPPLE YARD');
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`BEST ${best}`, FIELD.width / 2, 610);
    } else if (screen === SCREEN_PAUSED) {
      dim(ctx);
      panel(ctx, ['Press P or click Pause to keep playing.'], 'PAUSED');
    } else if (screen === SCREEN_WON) {
      dim(ctx);
      panel(ctx, [
        `Every crate is off the platform. Score ${state.score}.`,
        `Balls left ${state.mode === 'challenge' ? state.ballsLeft : '—'} · Best ${best}`,
        '',
        'Press Space to build the tower again.',
      ], 'TOWER DOWN!');
    } else if (screen === SCREEN_LOST) {
      dim(ctx);
      panel(ctx, [
        `Out of balls — ${state.crates.length - state.down} crate${state.crates.length - state.down === 1 ? '' : 's'} still standing. Score ${state.score}.`,
        '',
        'Press R to rebuild the tower and try again.',
      ], 'OUT OF BALLS');
    }
  }

  return { draw };
}
