// The ball: rolling friction, bounce, loft, and the goal-mouth test that turns a crossing into a
// goal, a post, or a goal kick. The ball keeps a short trail so its speed reads on screen.
import { PITCH, PHYS } from './config.js';
import { add, dist, len, norm, scale, clamp } from './vec.js';

export function createBall() {
  return {
    pos: { x: PITCH.length / 2, y: PITCH.width / 2 },
    vel: { x: 0, y: 0 },
    z: 0,
    vz: 0,
    owner: null,
    lastTouch: null,      // player id
    lastTouchTeam: null,
    trail: [],
    spin: 0,
    restTimer: 0,
  };
}

export function placeBall(ball, pos) {
  ball.pos.x = pos.x;
  ball.pos.y = pos.y;
  ball.vel.x = 0;
  ball.vel.y = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.trail.length = 0;
  ball.spin = 0;
}

export function kickBall(ball, from, dir, power) {
  const speed = power.speed;
  ball.owner = null;
  ball.pos.x = from.x;
  ball.pos.y = from.y;
  ball.vel.x = dir.x * speed;
  ball.vel.y = dir.y * speed;
  ball.vz = power.loft ?? 0;
  ball.z = Math.max(ball.z, 0.05);
  ball.spin = power.spin ?? 0;
}

export function stepBall(ball, dt, onBounce) {
  const airborne = ball.z > 0.001 || ball.vz > 0;
  if (airborne) {
    ball.vz -= PHYS.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -1.2) {
        ball.vz = -ball.vz * PHYS.bounce;
        if (onBounce) onBounce(Math.abs(ball.vz));
      } else {
        ball.vz = 0;
      }
    }
    // Air drag: a gentle quadratic-ish decay, plus the Magnus effect from spin.
    const drag = Math.exp(-0.35 * dt);
    ball.vel = scale(ball.vel, drag);
    if (ball.spin !== 0) {
      const perp = { x: -ball.vel.y, y: ball.vel.x };
      const n = norm(perp);
      ball.vel = add(ball.vel, scale(n, ball.spin * dt * 6));
      ball.spin *= Math.exp(-0.9 * dt);
    }
  } else {
    const speed = len(ball.vel);
    const drop = Math.max(speed * 0.55, 0.6) * dt;
    if (speed <= drop || speed < 0.12) {
      ball.vel = { x: 0, y: 0 };
    } else {
      ball.vel = scale(ball.vel, (speed - drop) / speed);
    }
  }

  ball.pos = add(ball.pos, scale(ball.vel, dt));

  ball.trail.push({ x: ball.pos.x, y: ball.pos.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();
}

// The goal mouth spans the pitch width centre; a shot counts under the bar and inside the posts.
export function goalMouthY() {
  return { lo: PITCH.width / 2 - PITCH.goalWidth / 2, hi: PITCH.width / 2 + PITCH.goalWidth / 2 };
}

// Where the ball crosses *out* over a goal line, interpolated between its last two positions.
// Only a crossing from inside the field to outside counts: a ball drifting back out of the net is
// not a new goal, which is the bug that makes a celebration score repeatedly.
export function lineCrossing(prev, now) {
  if (prev.x >= 0 && now.x < 0) {
    const t = prev.x === now.x ? 0 : (0 - prev.x) / (now.x - prev.x);
    return { side: 'home', y: prev.y + (now.y - prev.y) * t, t };
  }
  if (prev.x <= PITCH.length && now.x > PITCH.length) {
    const t = prev.x === now.x ? 0 : (PITCH.length - prev.x) / (now.x - prev.x);
    return { side: 'away', y: prev.y + (now.y - prev.y) * t, t };
  }
  return null;
}

// Classify a crossing: 'goal', 'post', or 'out'. `prev`/`now` are ball snapshots {x,y,z}.
export function classifyCrossing(prev, now) {
  const cross = lineCrossing(prev, now);
  if (!cross) return null;
  const { lo, hi } = goalMouthY();
  const zAt = prev.z + (now.z - prev.z) * cross.t;
  const centre = PITCH.width / 2;
  const half = PITCH.goalWidth / 2;
  if (zAt > PITCH.goalHeight + 0.12) return { kind: 'out', cross };          // over the bar
  if (Math.abs(cross.y - centre) > half + 0.35) return { kind: 'out', cross };
  if (Math.abs(cross.y - centre) > half - 0.22) {
    return { kind: 'post', cross, side: cross.y < centre ? 'left' : 'right' };
  }
  if (zAt > PITCH.goalHeight - 0.06) return { kind: 'bar', cross };
  return { kind: 'goal', cross };
}

// Is the ball inside the goal net (for the celebration pose)?
export function inNet(ball) {
  return ball.pos.x < 0 || ball.pos.x > PITCH.length;
}

// Distance from the ball to the goal centre on a side.
export function distanceToGoal(ball, side) {
  const gx = side === 'home' ? PITCH.length : 0;
  return dist(ball.pos, { x: gx, y: PITCH.width / 2 });
}

// A simple predicted landing point for a lofted ball, used by the keeper.
export function predictRoll(ball, seconds, steps = 8) {
  let p = { x: ball.pos.x, y: ball.pos.y };
  let vel = { x: ball.vel.x, y: ball.vel.y };
  let z = ball.z;
  let vz = ball.vz;
  const dt = seconds / steps;
  for (let i = 0; i < steps; i++) {
    if (z > 0 || vz > 0) {
      vz -= PHYS.gravity * dt;
      z = Math.max(0, z + vz * dt);
      if (z === 0 && vz < 0) vz = -vz * PHYS.bounce;
    }
    p = { x: p.x + vel.x * dt, y: p.y + vel.y * dt };
    const s = len(vel);
    const drop = Math.max(s * 0.55, 0.6) * dt;
    if (s > drop) vel = { x: vel.x * (s - drop) / s, y: vel.y * (s - drop) / s };
  }
  return { x: clamp(p.x, -2, PITCH.length + 2), y: clamp(p.y, -2, PITCH.width + 2) };
}
