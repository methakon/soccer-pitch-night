// Players are top-down tokens with a kit, a facing direction, legs and a stamina bar. This module
// owns movement, dribbling glue, shooting, passing and tackling; match.js decides *when*.
import { MOVE, PHYS, PITCH } from './config.js';
import { add, approachAngle, clamp, dist, dist2, len, norm, scale, sub, angleOf } from './vec.js';
import { kickBall } from './ball.js';

export function createPlayer({ id, team, role, slot, number, isKeeper }) {
  return {
    id,
    team,
    role,
    slot,
    number,
    isKeeper: Boolean(isKeeper),
    pos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    facing: team === 'home' ? 0 : Math.PI,
    stamina: 1,
    hasBall: false,
    stun: 0,
    tackleTimer: 0,
    cooldown: 0,
    kickFlash: 0,
    runPhase: 0,
    intent: null,
    lastPassTo: 0,
  };
}

export function placePlayer(p, x, y) {
  p.pos.x = x;
  p.pos.y = y;
  p.vel.x = 0;
  p.vel.y = 0;
  p.hasBall = false;
  p.stun = 0;
  p.tackleTimer = 0;
}

export function topSpeed(p, sprinting) {
  const base = p.isKeeper ? MOVE.keeperTop : sprinting && p.stamina > MOVE.sprintFloor ? MOVE.sprintTop : MOVE.jogTop;
  const ballDrag = p.hasBall ? 0.88 : 1;
  const tired = 0.82 + 0.18 * p.stamina;
  return base * ballDrag * tired;
}

// Move a player toward `dir` (a unit vector). Instant-feeling acceleration, brisk turning.
export function movePlayer(p, dir, sprinting, dt) {
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.kickFlash = Math.max(0, p.kickFlash - dt * 3);
  p.tackleTimer = Math.max(0, p.tackleTimer - dt);

  if (p.stun > 0) {
    p.stun = Math.max(0, p.stun - dt);
    p.vel = scale(p.vel, Math.exp(-7 * dt));
    p.pos = add(p.pos, scale(p.vel, dt));
    p.runPhase += len(p.vel) * dt * 0.6;
    return;
  }

  const wants = len(dir) > 0.08;
  const top = topSpeed(p, sprinting) * (p.tackleTimer > 0 ? 1.18 : 1);
  const target = wants ? scale(norm(dir), top) : { x: 0, y: 0 };
  const dv = sub(target, p.vel);
  const maxStep = MOVE.accel * dt;
  const dvLen = len(dv);
  p.vel = dvLen > maxStep ? add(p.vel, scale(norm(dv), maxStep)) : target;

  if (wants) {
    const want = angleOf(dir);
    const turnRate = (p.hasBall ? 8.5 : 13) * dt;
    p.facing = approachAngle(p.facing, want, turnRate);
  }

  p.pos = add(p.pos, scale(p.vel, dt));
  // Keep players on (or just off) the field of play.
  p.pos.x = clamp(p.pos.x, -3.2, PITCH.length + 3.2);
  p.pos.y = clamp(p.pos.y, -2.4, PITCH.width + 2.4);
  p.runPhase += len(p.vel) * dt * 0.55;

  const effort = len(p.vel) / Math.max(0.001, MOVE.sprintTop);
  if (sprinting && wants) {
    p.stamina = clamp(p.stamina - MOVE.staminaDrain * effort * dt, 0, 1);
  } else {
    p.stamina = clamp(p.stamina + MOVE.staminaRegen * (1 - effort * 0.6) * dt, 0, 1);
  }
}

// Glue a dribbled ball just ahead of the player's boots.
export function dribbleBall(p, ball) {
  const lead = PHYS.playerRadius + PHYS.ballRadius + 0.12;
  const bx = p.pos.x + Math.cos(p.facing) * lead;
  const by = p.pos.y + Math.sin(p.facing) * lead;
  ball.pos.x = bx;
  ball.pos.y = by;
  ball.vel.x = p.vel.x;
  ball.vel.y = p.vel.y;
  ball.z = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.owner = p;
  if (ball.trail.length > 0) {
    ball.trail.push({ x: bx, y: by, z: 0 });
    if (ball.trail.length > 14) ball.trail.shift();
  }
}

// Shoot: aim is a world point. Power 0..1 sets speed and how high the ball rises.
// `accuracy` jitters the aim, so a tired, off-balance shot is less true.
export function shoot(p, ball, aimPoint, power, accuracy = 1) {
  const dir = norm(sub(aimPoint, p.pos));
  const speed = 17 + cls(power) * 25;
  const loft = 1.1 + cls(power) * 4.9;
  const jitter = (1 - clamp(accuracy, 0, 1)) * 0.16;
  const ang = angleOf(dir) + (Math.random() * 2 - 1) * jitter;
  const aim = { x: Math.cos(ang), y: Math.sin(ang) };
  kickBall(ball, { x: p.pos.x + Math.cos(ang) * 0.9, y: p.pos.y + Math.sin(ang) * 0.9 }, aim, {
    speed,
    loft,
    spin: (Math.random() * 2 - 1) * 0.6,
  });
  ball.owner = null;
  ball.lastTouch = p.id;
  ball.lastTouchTeam = p.team;
  p.hasBall = false;
  p.cooldown = 0.32;
  p.kickFlash = 1;
  p.facing = ang;
  return { speed, loft };
}

// A driven pass to a teammate: the ball leads the receiver slightly, along the ground.
export function passTo(p, ball, target, power = 0.55) {
  const lead = scale(target.vel, 0.16);
  const aimPoint = add(target.pos, lead);
  const d = dist(p.pos, aimPoint);
  const dir = norm(sub(aimPoint, p.pos));
  const speed = clamp(d * 1.35 + 6, 11, 27) * (0.85 + power * 0.3);
  kickBall(ball, { x: p.pos.x + dir.x * 0.9, y: p.pos.y + dir.y * 0.9 }, dir, {
    speed,
    loft: 0.25,
    spin: 0,
  });
  ball.owner = null;
  ball.lastTouch = p.id;
  ball.lastTouchTeam = p.team;
  p.hasBall = false;
  p.cooldown = 0.2;
  p.kickFlash = 1;
  p.facing = angleOf(dir);
  p.lastPassTo = target.id;
  return { speed };
}

export function canControl(p, ball) {
  if (p.cooldown > 0 || p.stun > 0) return false;
  if (ball.z > 1.5) return false;
  const d = dist(p.pos, ball.pos);
  const reach = p.isKeeper ? PHYS.controlRadius + 1.1 : PHYS.controlRadius;
  if (d > reach) return false;
  const speed = len(ball.vel);
  const limit = p.isKeeper ? PHYS.controlSpeed + 6 : PHYS.controlSpeed;
  return speed < limit || d < PHYS.contactRadius;
}

// Try to win the ball from whoever holds it. Returns true on a clean steal.
export function tackle(p, victim, ball) {
  if (p.tackleTimer > 0.12 || p.cooldown > 0) return false;
  p.tackleTimer = PHYS.tackleTime;
  p.cooldown = PHYS.tackleTime + 0.25;
  const d = dist(p.pos, victim.pos);
  if (d > PHYS.tackleRange) return false;
  const facingGood = Math.cos(p.facing - angleOf(sub(victim.pos, p.pos))) > -0.15;
  const chance = PHYS.tackleChance * (facingGood ? 1 : 0.45) * (0.6 + p.stamina * 0.5);
  if (Math.random() < chance) {
    victim.hasBall = false;
    victim.stun = PHYS.stunTime;
    victim.vel = scale(victim.vel, 0.2);
    ball.owner = null;
    ball.lastTouch = p.id;
    ball.lastTouchTeam = p.team;
    ball.vel = scale(norm(sub(victim.pos, p.pos)), 3.5);
    return true;
  }
  return false;
}

// The teammate a pass would find: in front of the player, not too far, and open.
export function bestPassTarget(p, mates, opponents) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    if (m === p || m.isKeeper) continue;
    const to = sub(m.pos, p.pos);
    const d = len(to);
    if (d < 4 || d > 46) continue;
    const forward = Math.cos(p.facing - angleOf(to));
    const open = nearestOpponentDist(m.pos, opponents) / 12;
    const progress = (m.pos.x - p.pos.x) * (p.team === 'home' ? 1 : -1) / 40;
    const score = forward * 1.6 + Math.min(open, 1.6) + progress - d / 90;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

export function nearestOpponentDist(pos, opponents) {
  let best = 99;
  for (const o of opponents) {
    const d = Math.sqrt(dist2(pos, o.pos));
    if (d < best) best = d;
  }
  return best;
}

export function nearestOpponent(pos, opponents, exclude = null) {
  let best = null;
  let bestD = Infinity;
  for (const o of opponents) {
    if (o === exclude) continue;
    const d = dist2(pos, o.pos);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return { player: best, dist: Math.sqrt(bestD) };
}

function cls(x) {
  return clamp(x, 0, 1);
}
