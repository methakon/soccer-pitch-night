// Tiny 2D vector helpers. Positions are plain {x, y} objects; nothing here mutates its inputs
// unless the name says so, which keeps the physics in ball.js and player.js easy to follow.

export const v = (x = 0, y = 0) => ({ x, y });

export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s });
export const dot = (a, b) => a.x * b.x + a.y * b.y;
export const len = (a) => Math.hypot(a.x, a.y);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const dist2 = (a, b) => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
};

export function norm(a) {
  const l = Math.hypot(a.x, a.y);
  return l > 1e-6 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 };
}

export const clamp = (n, lo, hi) => (n < lo ? lo : n > hi ? hi : n);
export const clamp01 = (n) => clamp(n, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });

export function angleOf(a) {
  return Math.atan2(a.y, a.x);
}

export function fromAngle(rad, l = 1) {
  return { x: Math.cos(rad) * l, y: Math.sin(rad) * l };
}

// Rotate a towards b by at most `max` radians (shortest way round).
export function approachAngle(a, b, max) {
  let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (d > max) d = max;
  if (d < -max) d = -max;
  return a + d;
}

// Shortest signed angle from a to b.
export function angleDelta(a, b) {
  return ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
}

// Deterministic-ish random with a seed, so demo runs are reproducible for screenshots.
export function makeRng(seed = 1) {
  let s = seed >>> 0 || 1;
  return function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// Distance from point p to the segment ab.
export function pointSegDist(p, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const l2 = abx * abx + aby * aby;
  if (l2 < 1e-9) return dist(p, a);
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2;
  t = clamp01(t);
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}
