// The playing surface: mown stripes, crisp markings and both goals, painted once into an offscreen
// canvas because nothing on it moves. Coordinates are pitch metres, projected through `layout`.
import { PITCH } from './config.js';

export function px(layout, x) {
  return layout.originX + x * layout.scale;
}

export function py(layout, y) {
  return layout.originY + y * layout.scale;
}

// Build the static pitch layer, including the shadows of the goals.
export function buildPitchLayer(layout) {
  const c = document.createElement('canvas');
  c.width = layout.W;
  c.height = layout.H;
  const g = c.getContext('2d');
  const { scale } = layout;
  const x0 = px(layout, 0);
  const y0 = py(layout, 0);
  const w = PITCH.length * scale;
  const h = PITCH.width * scale;

  // Out-of-play surround: a darker apron of grass.
  g.fillStyle = '#12321f';
  g.fillRect(x0 - 26, y0 - 26, w + 52, h + 52);

  // Mown stripes along the length.
  const bands = 12;
  const bw = w / bands;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 === 0 ? '#1d5c33' : '#1a5230';
    g.fillRect(x0 + i * bw, y0, bw + 0.6, h);
  }
  // A soft light pool from the floodlights, and a vignette at the margins.
  const pool = g.createRadialGradient(x0 + w * 0.5, y0 + h * 0.45, h * 0.1, x0 + w * 0.5, y0 + h * 0.5, w * 0.62);
  pool.addColorStop(0, 'rgba(255,255,225,0.13)');
  pool.addColorStop(0.55, 'rgba(180,255,200,0.04)');
  pool.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = pool;
  g.fillRect(x0, y0, w, h);

  // Grass texture: short deterministic dashes, so the turf is not a flat plane.
  let seed = 987654321;
  const rand = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  };
  g.globalAlpha = 0.09;
  for (let i = 0; i < 2600; i++) {
    const gx = x0 + rand() * w;
    const gy = y0 + rand() * h;
    g.fillStyle = rand() > 0.5 ? '#8ff0a8' : '#03140a';
    g.fillRect(gx, gy, 1.4, 2.4 + rand() * 2);
  }
  g.globalAlpha = 1;

  drawMarkings(g, layout);
  drawGoal(g, layout, 'home');
  drawGoal(g, layout, 'away');
  return c;
}

function line(g, layout, x1, y1, x2, y2, width = 0.16) {
  g.beginPath();
  g.moveTo(px(layout, x1), py(layout, y1));
  g.lineTo(px(layout, x2), py(layout, y2));
  g.lineWidth = Math.max(1.6, width * layout.scale);
  g.stroke();
}

function circle(g, layout, x, y, r, width = 0.16) {
  g.beginPath();
  g.arc(px(layout, x), py(layout, y), r * layout.scale, 0, Math.PI * 2);
  g.lineWidth = Math.max(1.6, width * layout.scale);
  g.stroke();
}

function spot(g, layout, x, y, r = 0.22) {
  g.beginPath();
  g.arc(px(layout, x), py(layout, y), Math.max(2, r * layout.scale), 0, Math.PI * 2);
  g.fill();
}

function drawMarkings(g, layout) {
  const s = layout.scale;
  g.strokeStyle = 'rgba(240,255,246,0.82)';
  g.fillStyle = 'rgba(240,255,246,0.9)';
  g.lineCap = 'round';

  const L = PITCH.length;
  const W = PITCH.width;
  // Touchlines and goal lines.
  line(g, layout, 0, 0, L, 0, 0.2);
  line(g, layout, 0, W, L, W, 0.2);
  line(g, layout, 0, 0, 0, W, 0.2);
  line(g, layout, L, 0, L, W, 0.2);
  // Halfway line and centre circle.
  line(g, layout, L / 2, 0, L / 2, W, 0.2);
  circle(g, layout, L / 2, W / 2, PITCH.circleRadius, 0.2);
  spot(g, layout, L / 2, W / 2, 0.3);

  for (const side of ['home', 'away']) {
    const gx = side === 'home' ? 0 : L;
    const dir = side === 'home' ? 1 : -1;
    // Penalty area.
    const bx = gx + dir * PITCH.boxDepth;
    const by1 = W / 2 - PITCH.boxWidth / 2;
    const by2 = W / 2 + PITCH.boxWidth / 2;
    line(g, layout, bx, by1, bx, by2, 0.18);
    line(g, layout, gx, by1, bx, by1, 0.18);
    line(g, layout, gx, by2, bx, by2, 0.18);
    // Goal area.
    const sx = gx + dir * PITCH.sixDepth;
    const sy1 = W / 2 - PITCH.sixWidth / 2;
    const sy2 = W / 2 + PITCH.sixWidth / 2;
    line(g, layout, sx, sy1, sx, sy2, 0.16);
    line(g, layout, gx, sy1, sx, sy1, 0.16);
    line(g, layout, gx, sy2, sx, sy2, 0.16);
    // Penalty spot and the arc that leaves the box.
    const pxSpot = gx + dir * PITCH.penaltySpot;
    spot(g, layout, pxSpot, W / 2, 0.26);
    const arcR = PITCH.circleRadius;
    const dx = Math.abs(pxSpot - bx);
    const theta = Math.acos(Math.min(1, dx / arcR));
    g.beginPath();
    const a0 = -Math.PI / 2 + theta;
    const a1 = Math.PI / 2 - theta;
    if (side === 'home') {
      g.arc(px(layout, pxSpot), py(layout, W / 2), arcR * s, a0, a1);
    } else {
      g.arc(px(layout, pxSpot), py(layout, W / 2), arcR * s, Math.PI - a1, Math.PI - a0);
    }
    g.lineWidth = Math.max(1.6, 0.16 * s);
    g.stroke();
    // Corner arcs.
    for (const cy of [0, W]) {
      g.beginPath();
      const cx = gx;
      const start = side === 'home' ? (cy === 0 ? 0 : -Math.PI / 2) : (cy === 0 ? Math.PI / 2 : Math.PI);
      g.arc(px(layout, cx), py(layout, cy), PITCH.cornerRadius * s, start, start + Math.PI / 2);
      g.lineWidth = Math.max(1.4, 0.14 * s);
      g.stroke();
    }
  }
}

// A goal seen from above: two posts, the net box behind the line, struts holding the net.
function drawGoal(g, layout, side) {
  const s = layout.scale;
  const L = PITCH.length;
  const W = PITCH.width;
  const dir = side === 'home' ? -1 : 1;
  const lineX = side === 'home' ? 0 : L;
  const depth = PITCH.goalDepth;
  const half = PITCH.goalWidth / 2;
  const backX = lineX + dir * depth;
  const topY = W / 2 - half;
  const botY = W / 2 + half;

  const ax = px(layout, Math.min(lineX, backX));
  const bx = px(layout, Math.max(lineX, backX));
  const ay = py(layout, topY);
  const by = py(layout, botY);

  // The net area: a translucent white box with a mesh.
  g.save();
  g.fillStyle = 'rgba(6,20,16,0.72)';
  g.fillRect(ax, ay, bx - ax, by - ay);
  g.strokeStyle = 'rgba(235,255,250,0.30)';
  g.lineWidth = 1;
  const step = Math.max(5, 0.55 * s);
  for (let x = ax; x <= bx; x += step) {
    g.beginPath(); g.moveTo(x, ay); g.lineTo(x, by); g.stroke();
  }
  for (let y = ay; y <= by; y += step) {
    g.beginPath(); g.moveTo(ax, y); g.lineTo(bx, y); g.stroke();
  }
  g.restore();

  // Posts: bright white posts at the mouth, thicker, with a shadow.
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.55)';
  g.shadowBlur = 6;
  g.shadowOffsetX = 2;
  g.shadowOffsetY = 3;
  g.fillStyle = '#f6fffb';
  const postW = Math.max(4, 0.22 * s);
  g.fillRect(px(layout, lineX) - (side === 'home' ? 0 : postW), py(layout, topY) - postW / 2, postW, postW);
  g.fillRect(px(layout, lineX) - (side === 'home' ? 0 : postW), py(layout, botY) - postW / 2, postW, postW);
  g.restore();

  // The frame around the net: back and sides, slightly dimmer than the posts.
  g.strokeStyle = 'rgba(240,255,250,0.85)';
  g.lineWidth = Math.max(2, 0.12 * s);
  g.beginPath();
  g.moveTo(px(layout, lineX), py(layout, topY));
  g.lineTo(px(layout, backX), py(layout, topY));
  g.lineTo(px(layout, backX), py(layout, botY));
  g.lineTo(px(layout, lineX), py(layout, botY));
  g.stroke();
  // A crossbar glint at the mouth.
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = Math.max(3, 0.26 * s);
  g.beginPath();
  g.moveTo(px(layout, lineX), py(layout, topY));
  g.lineTo(px(layout, lineX), py(layout, botY));
  g.stroke();
}
