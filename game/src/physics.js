// A small 2D rigid-body engine: circles and oriented boxes under gravity,
// found with SAT, resolved with sequential impulses (friction and
// restitution), and put to sleep when they rest so stacks settle instead of
// jittering. No DOM and no allocation inside step(), so a Node test can run
// the same code the browser plays.
import { GRAVITY, SOLVER_PASSES, STEP, SUBSTEPS } from './config.js';

const SLEEP_SPEED = 14;
const SLEEP_SPIN = 0.25;
const SLEEP_STEPS = 30;
const REST_SPEED = 70;
const CORRECTION = 0.5;
const SLOP = 0.3;

let nextId = 1;

function boxInertia(mass, hw, hh) {
  return (mass * (4 * hw * hw + 4 * hh * hh)) / 12;
}

/** A body: a circle or an oriented box, dynamic or static (invMass 0). */
export function createBody(shape, options) {
  const body = {
    id: nextId,
    shape,
    x: options.x ?? 0,
    y: options.y ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angle: options.angle ?? 0,
    av: options.av ?? 0,
    r: options.r ?? 0,
    hw: options.hw ?? 0,
    hh: options.hh ?? 0,
    mass: options.mass ?? 1,
    invMass: 0,
    inertia: 0,
    invInertia: 0,
    restitution: options.restitution ?? 0.15,
    friction: options.friction ?? 0.5,
    static: Boolean(options.static),
    kind: options.kind ?? 'part',
    color: options.color ?? '#c98f4e',
    sleeping: false,
    sleepTimer: 0,
  };
  // Extra game properties ride along untouched: a bomb's fuse, a crate's
  // target mark, a crate's counted flag.
  if (options.fuse !== undefined) body.fuse = options.fuse;
  if (options.target !== undefined) body.target = options.target;
  if (options.counted !== undefined) body.counted = options.counted;
  nextId += 1;
  if (!body.static) {
    body.invMass = 1 / body.mass;
    body.inertia =
      shape === 'circle'
        ? 0.5 * body.mass * body.r * body.r
        : boxInertia(body.mass, body.hw, body.hh);
    body.invInertia = 1 / body.inertia;
  }
  return body;
}

export function wakeBody(body) {
  if (body.static || !body.sleeping) return;
  body.sleeping = false;
  body.sleepTimer = 0;
}

function vertices(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.hw;
  const hh = body.hh;
  return [
    { x: body.x + (-hw * c + hh * s), y: body.y + (-hw * s - hh * c) },
    { x: body.x + (hw * c + hh * s), y: body.y + (hw * s - hh * c) },
    { x: body.x + (hw * c - hh * s), y: body.y + (hw * s + hh * c) },
    { x: body.x + (-hw * c - hh * s), y: body.y + (-hw * s + hh * c) },
  ];
}

function axesOf(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

function projectBox(body, axis) {
  const verts = vertices(body);
  let min = Infinity;
  let max = -Infinity;
  for (const v of verts) {
    const d = v.x * axis.x + v.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

/** The face of `box` whose outward normal lines up best with `normal`:
 * its two vertices, in order along the face. */
function faceVertices(box, normal) {
  const axes = axesOf(box);
  let best = 0;
  let bestDot = -Infinity;
  for (let i = 0; i < 2; i += 1) {
    const d = Math.abs(axes[i].x * normal.x + axes[i].y * normal.y);
    if (d > bestDot) {
      bestDot = d;
      best = i;
    }
  }
  const axis = axes[best];
  const sign = axis.x * normal.x + axis.y * normal.y >= 0 ? 1 : -1;
  const half = best === 0 ? box.hw : box.hh;
  const tangent = best === 0 ? axes[1] : axes[0];
  const tangentHalf = best === 0 ? box.hh : box.hw;
  const cx = box.x + axis.x * sign * half;
  const cy = box.y + axis.y * sign * half;
  return [
    { x: cx - tangent.x * tangentHalf, y: cy - tangent.y * tangentHalf },
    { x: cx + tangent.x * tangentHalf, y: cy + tangent.y * tangentHalf },
  ];
}

/** Clip a segment to one side of a plane through `origin` with outward
 * `normal`: keep the part with dot(p - origin, normal) <= 0. */
function clipSegment(points, origin, normal) {
  if (points.length === 0) return points;
  const kept = [];
  const d0 = (points[0].x - origin.x) * normal.x + (points[0].y - origin.y) * normal.y;
  const d1 = (points[1].x - origin.x) * normal.x + (points[1].y - origin.y) * normal.y;
  if (d0 <= 0) kept.push(points[0]);
  if (d1 <= 0) kept.push(points[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    kept.push({
      x: points[0].x + (points[1].x - points[0].x) * t,
      y: points[0].y + (points[1].y - points[0].y) * t,
    });
  }
  return kept;
}

function collideBoxBox(a, b) {
  const axesA = axesOf(a);
  const axesB = axesOf(b);
  const axes = [...axesA, ...axesB];
  let minPen = Infinity;
  let minAxis = axes[0];
  let minOwner = a;
  for (let i = 0; i < axes.length; i += 1) {
    const axis = axes[i];
    const pa = projectBox(a, axis);
    const pb = projectBox(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (overlap < minPen) {
      minPen = overlap;
      minAxis = axis;
      minOwner = i < 2 ? a : b;
    }
  }
  // The reference face belongs to the box that owns the smallest-penetration
  // axis; its normal points from that box toward the other.
  const ref = minOwner;
  const inc = minOwner === a ? b : a;
  let nx = minAxis.x;
  let ny = minAxis.y;
  if ((inc.x - ref.x) * nx + (inc.y - ref.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const normal = { x: nx, y: ny };
  // Clip the incident face against the reference face's side planes, then
  // keep the points that lie below the reference face: the real contacts.
  const refAxes = axesOf(ref);
  const refAxisIndex = Math.abs(refAxes[0].x * nx + refAxes[0].y * ny) >= Math.abs(refAxes[1].x * nx + refAxes[1].y * ny) ? 0 : 1;
  const refAxis = refAxes[refAxisIndex];
  const refTangent = refAxes[1 - refAxisIndex];
  const refHalf = refAxisIndex === 0 ? ref.hw : ref.hh;
  const refTangentHalf = refAxisIndex === 0 ? ref.hh : ref.hw;
  const refSign = refAxis.x * nx + refAxis.y * ny >= 0 ? 1 : -1;
  const faceCenter = {
    x: ref.x + refAxis.x * refSign * refHalf,
    y: ref.y + refAxis.y * refSign * refHalf,
  };
  let points = faceVertices(inc, { x: -nx, y: -ny });
  points = clipSegment(points, { x: faceCenter.x - refTangent.x * refTangentHalf, y: faceCenter.y - refTangent.y * refTangentHalf }, { x: -refTangent.x, y: -refTangent.y });
  points = clipSegment(points, { x: faceCenter.x + refTangent.x * refTangentHalf, y: faceCenter.y + refTangent.y * refTangentHalf }, refTangent);
  const contacts = [];
  for (const p of points) {
    const separation = (p.x - faceCenter.x) * nx + (p.y - faceCenter.y) * ny;
    if (separation > 0) continue;
    // The normal points from a to b; the reference may be b, so flip then.
    const flip = ref === b;
    contacts.push(makeContact(a, b, p.x, p.y, flip ? -nx : nx, flip ? -ny : ny, -separation));
  }
  if (contacts.length === 0) {
    // The faces only just touch at an edge: fall back to one contact at the
    // midpoint of the two boxes' centres, with the smallest penetration.
    const flip = ref === b;
    return [makeContact(a, b, (a.x + b.x) / 2, (a.y + b.y) / 2, flip ? -nx : nx, flip ? -ny : ny, minPen)];
  }
  // Two points hold a box level where one lets it rock: keep the two deepest.
  contacts.sort((c1, c2) => c2.pen - c1.pen);
  return contacts.slice(0, 2);
}

/** One contact between two bodies: a point, an outward normal, a penetration,
 * and the impulses the solver has already put into it this step. */
function makeContact(a, b, px, py, nx, ny, pen) {
  return { a, b, px, py, nx, ny, pen, jn: 0, jt: 0, bias: 0 };
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const sum = a.r + b.r;
  if (distSq >= sum * sum || distSq === 0) return [];
  const dist = Math.sqrt(distSq);
  return [makeContact(a, b, a.x + (dx / dist) * a.r, a.y + (dy / dist) * a.r, dx / dist, dy / dist, sum - dist)];
}

function collideCircleBox(circle, box) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const cx = Math.max(-box.hw, Math.min(box.hw, lx));
  const cy = Math.max(-box.hh, Math.min(box.hh, ly));
  const ox = lx - cx;
  const oy = ly - cy;
  const distSq = ox * ox + oy * oy;
  if (distSq > circle.r * circle.r) return [];
  let nx;
  let ny;
  let pen;
  if (distSq === 0) {
    // The centre is inside the box: push out along the smallest penetration.
    const px = box.hw - Math.abs(lx);
    const py = box.hh - Math.abs(ly);
    if (px < py) {
      nx = lx >= 0 ? 1 : -1;
      ny = 0;
      pen = px + circle.r;
    } else {
      nx = 0;
      ny = ly >= 0 ? 1 : -1;
      pen = py + circle.r;
    }
  } else {
    const dist = Math.sqrt(distSq);
    nx = ox / dist;
    ny = oy / dist;
    pen = circle.r - dist;
  }
  // Rotate the local normal back into the world, pointing circle -> box.
  const wnx = nx * Math.cos(box.angle) - ny * Math.sin(box.angle);
  const wny = nx * Math.sin(box.angle) + ny * Math.cos(box.angle);
  const px = circle.x + wnx * circle.r;
  const py = circle.y + wny * circle.r;
  return [makeContact(circle, box, px, py, -wnx, -wny, pen)];
}

function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') return collideCircleBox(a, b);
  if (a.shape === 'box' && b.shape === 'circle') {
    return collideCircleBox(b, a).map((hit) => makeContact(a, b, hit.px, hit.py, -hit.nx, -hit.ny, hit.pen));
  }
  return collideBoxBox(a, b);
}

function applyImpulse(contact, pass) {
  const { a, b, px, py, nx, ny } = contact;
  // A sleeping body counts as static while it sleeps: it takes no impulse
  // and its velocity stays zero, or a push it never feels piles up and
  // throws it when it wakes.
  const aInvMass = a.sleeping ? 0 : a.invMass;
  const aInvInertia = a.sleeping ? 0 : a.invInertia;
  const bInvMass = b.sleeping ? 0 : b.invMass;
  const bInvInertia = b.sleeping ? 0 : b.invInertia;
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  const rvx = b.vx - b.av * rby - (a.vx - a.av * ray);
  const rvy = b.vy + b.av * rbx - (a.vy + a.av * rax);
  const vn = rvx * nx + rvy * ny;
  const raCrossN = rax * ny - ray * nx;
  const rbCrossN = rbx * ny - rby * nx;
  const denom =
    aInvMass + bInvMass + raCrossN * raCrossN * aInvInertia + rbCrossN * rbCrossN * bInvInertia;
  if (denom === 0) return;
  // The normal impulse accumulates across the solver's passes and never
  // pulls: a contact that already pushed enough stays put, so two corners
  // of one box settle to the same push instead of the second always winning.
  // The bounce target is stored once, on the first pass, so later passes
  // hold the bounce instead of undoing it.
  if (pass === 0) {
    contact.bias = -vn > REST_SPEED ? Math.min(a.restitution, b.restitution) * -vn : 0;
  }
  const oldJn = contact.jn;
  contact.jn = Math.max(0, oldJn + (contact.bias - vn) / denom);
  const jnDelta = contact.jn - oldJn;
  const ix = jnDelta * nx;
  const iy = jnDelta * ny;
  a.vx -= ix * aInvMass;
  a.vy -= iy * aInvMass;
  a.av -= (rax * iy - ray * ix) * aInvInertia;
  b.vx += ix * bInvMass;
  b.vy += iy * bInvMass;
  b.av += (rbx * iy - rby * ix) * bInvInertia;
  // Friction, likewise accumulated and clamped to Coulomb's limit for the
  // total normal impulse this contact carries.
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const raCrossT = rax * ty - ray * tx;
  const rbCrossT = rbx * ty - rby * tx;
  const denomT =
    aInvMass + bInvMass + raCrossT * raCrossT * aInvInertia + rbCrossT * rbCrossT * bInvInertia;
  if (denomT === 0) return;
  const mu = Math.sqrt(a.friction * b.friction);
  const oldJt = contact.jt;
  contact.jt = Math.max(
    -mu * contact.jn,
    Math.min(mu * contact.jn, oldJt + -vt / denomT),
  );
  const jtDelta = contact.jt - oldJt;
  const fx = jtDelta * tx;
  const fy = jtDelta * ty;
  a.vx -= fx * aInvMass;
  a.vy -= fy * aInvMass;
  a.av -= (rax * fy - ray * fx) * aInvInertia;
  b.vx += fx * bInvMass;
  b.vy += fy * bInvMass;
  b.av += (rbx * fy - rby * fx) * bInvInertia;
}

function correctPosition(contact) {
  const { a, b, nx, ny, pen } = contact;
  const aInvMass = a.sleeping ? 0 : a.invMass;
  const bInvMass = b.sleeping ? 0 : b.invMass;
  const total = aInvMass + bInvMass;
  if (total === 0) return;
  const push = Math.max(pen - SLOP, 0) * CORRECTION;
  const ax = (push * nx * aInvMass) / total;
  const ay = (push * ny * aInvMass) / total;
  const bx = (push * nx * bInvMass) / total;
  const by = (push * ny * bInvMass) / total;
  a.x -= ax;
  a.y -= ay;
  b.x += bx;
  b.y += by;
}

/** The world: a list of bodies and one fixed step of gravity, motion, collision. */
export function createPhysics() {
  const bodies = [];

  function add(body) {
    bodies.push(body);
    return body;
  }

  function remove(body) {
    const index = bodies.indexOf(body);
    if (index !== -1) bodies.splice(index, 1);
  }

  function clear() {
    bodies.length = 0;
  }

  function step(dt) {
    const h = dt / SUBSTEPS;
    for (let sub = 0; sub < SUBSTEPS; sub += 1) {
      for (const body of bodies) {
        if (body.static || body.sleeping) continue;
        body.vy += GRAVITY * h;
        body.vx *= 0.999;
        body.av *= 0.995;
      }
      const contacts = [];
      for (let i = 0; i < bodies.length; i += 1) {
        for (let j = i + 1; j < bodies.length; j += 1) {
          const a = bodies[i];
          const b = bodies[j];
          if (a.static && b.static) continue;
          if (a.sleeping && b.sleeping) continue;
          const hits = collide(a, b);
          if (hits.length > 0) {
            contacts.push(...hits);
            if (a.sleeping && !b.sleeping && Math.hypot(b.vx, b.vy) > 5) wakeBody(a);
            if (b.sleeping && !a.sleeping && Math.hypot(a.vx, a.vy) > 5) wakeBody(b);
          }
        }
      }
      for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
        for (const contact of contacts) applyImpulse(contact, pass);
      }
      for (const contact of contacts) correctPosition(contact);
      for (const body of bodies) {
        if (body.static) continue;
        if (body.sleeping) {
          body.vx = 0;
          body.vy = 0;
          body.av = 0;
          continue;
        }
        body.x += body.vx * h;
        body.y += body.vy * h;
        body.angle += body.av * h;
        const speed = Math.hypot(body.vx, body.vy);
        if (speed < SLEEP_SPEED && Math.abs(body.av) < SLEEP_SPIN) {
          body.sleepTimer += 1;
          if (body.sleepTimer >= SLEEP_STEPS) {
            body.sleeping = true;
            body.vx = 0;
            body.vy = 0;
            body.av = 0;
          }
        } else {
          body.sleepTimer = 0;
        }
      }
    }
  }

  return { bodies, add, remove, clear, step };
}

export { STEP };
