// Draws the moving things: players as top-down tokens with legs and kit, the ball with its trail,
// the aim reticle, the shot charge and the confirm ring that marks who you control.
import { PITCH, PHYS } from './config.js';
import { px, py } from './pitch.js';

export function drawPlayer(g, layout, p, opts) {
  const s = layout.scale;
  const x = px(layout, p.pos.x);
  const y = py(layout, p.pos.y);
  const r = Math.max(6.5, PHYS.playerRadius * s * 1.12);
  const kit = p.kit;
  const speed = Math.hypot(p.vel.x, p.vel.y);

  // Contact shadow, offset toward the stand light.
  g.save();
  g.globalAlpha = 0.42;
  g.fillStyle = '#02070c';
  g.beginPath();
  g.ellipse(x + r * 0.35, y + r * 0.5, r * 0.95, r * 0.62, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // Control highlight ring: a bright arc plus a chevron, readable at any zoom.
  if (opts.isControlled) {
    g.save();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2.4;
    g.setLineDash([5, 4]);
    g.lineDashOffset = -opts.time * 22;
    g.beginPath();
    g.arc(x, y, r * 2.05, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    const pulse = 0.5 + 0.5 * Math.sin(opts.time * 5);
    g.strokeStyle = `rgba(46,230,207,${0.5 + 0.4 * pulse})`;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(x, y, r * 2.35, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  const facing = p.facing;
  const fx = Math.cos(facing);
  const fy = Math.sin(facing);
  const swing = Math.sin(p.runPhase * 2.4) * Math.min(1, speed / 6);

  // Legs: two strides that swing with the run phase.
  g.strokeStyle = kit.shorts;
  g.lineCap = 'round';
  g.lineWidth = Math.max(3, r * 0.42);
  for (const side of [-1, 1]) {
    const kick = side * (swing * 0.55) + side * 0.22;
    const hx = x + fx * r * 0.55 + -fy * r * 0.5 * side + -fy * r * 0.45 * kick;
    const hy = y + fy * r * 0.55 + fx * r * 0.5 * side + fx * r * 0.45 * kick;
    const tx = x - fx * r * 0.1 - fy * r * 0.45 * side;
    const ty = y - fy * r * 0.1 + fx * r * 0.45 * side;
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(hx, hy);
    g.stroke();
  }

  // Torso: a shaded capsule in the club colour.
  const body = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r * 1.15);
  body.addColorStop(0, kit.shirt);
  body.addColorStop(0.65, kit.shirt);
  body.addColorStop(1, kit.shirtDark);
  g.fillStyle = body;
  g.beginPath();
  g.ellipse(x, y, r * 0.92, r * 0.78, facing, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 1;
  g.stroke();

  // Shoulders highlight: a brighter cap facing the camera.
  g.fillStyle = 'rgba(255,255,255,0.20)';
  g.beginPath();
  g.ellipse(x - fx * r * 0.1 - fy * r * 0.34, y - fy * r * 0.1 + fx * r * 0.34, r * 0.4, r * 0.22, facing, 0, Math.PI * 2);
  g.fill();

  // Head, slightly forward of centre so facing reads at a glance.
  const hx = x + fx * r * 0.16;
  const hy = y + fy * r * 0.16;
  g.fillStyle = kit.trim;
  g.beginPath();
  g.arc(hx, hy, r * 0.42, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = kit.number;
  g.beginPath();
  g.arc(hx, hy, r * 0.42, 0, Math.PI * 2);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fill();

  // Shirt number, only when the token is big enough to read.
  if (r > 9) {
    g.fillStyle = kit.number;
    g.font = `700 ${Math.round(r * 0.62)}px "Trebuchet MS", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(p.number), x, y + r * 0.06);
  }

  // Stamina pip above the head.
  if (p.stamina < 0.98) {
    const bw = r * 1.7;
    const bx = x - bw / 2;
    const by = y - r * 1.7;
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(bx, by, bw, 2.6);
    g.fillStyle = p.stamina > 0.35 ? '#7fe8c8' : '#ff8b6b';
    g.fillRect(bx, by, bw * p.stamina, 2.6);
  }

  // A keeper gets a distinguishing halo so the goal is obviously guarded.
  if (p.isKeeper) {
    g.strokeStyle = 'rgba(255,214,102,0.55)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(x, y, r * 1.15, 0, Math.PI * 2);
    g.stroke();
  }
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

export function drawBall(g, layout, ball, opts) {
  const s = layout.scale;
  const r = Math.max(4, PHYS.ballRadius * s * 1.05);
  const lift = ball.z * s * 0.55;

  // Ground shadow shrinks and slides as the ball lifts.
  g.save();
  g.globalAlpha = Math.max(0.16, 0.5 - ball.z * 0.08);
  g.fillStyle = '#00060a';
  g.beginPath();
  g.ellipse(px(layout, ball.pos.x) + 3, py(layout, ball.pos.y) + 3, r * (1 - ball.z * 0.04), r * 0.7 * (1 - ball.z * 0.04), 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // Trail: a tapering ribbon of the ball's recent path.
  if (ball.trail.length > 2) {
    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i];
      const f = i / ball.trail.length;
      g.globalAlpha = 0.05 + f * 0.16;
      g.fillStyle = '#f4fff9';
      g.beginPath();
      g.arc(px(layout, t.x), py(layout, t.y) - t.z * s * 0.55, r * (0.35 + f * 0.6), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  const bx = px(layout, ball.pos.x);
  const by = py(layout, ball.pos.y) - lift;
  const grad = g.createRadialGradient(bx - r * 0.35, by - r * 0.4, r * 0.1, bx, by, r * 1.15);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.6, '#f2f7f4');
  grad.addColorStop(1, '#a9bcb4');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(bx, by, r, 0, Math.PI * 2);
  g.fill();
  // Two dark panels, offset by the spin, so the ball reads as spinning.
  g.fillStyle = 'rgba(20,32,28,0.85)';
  const a = ball.spin * 2 + ball.pos.x * 0.12;
  for (let i = 0; i < 3; i++) {
    const ang = a + i * 2.1;
    g.beginPath();
    g.arc(bx + Math.cos(ang) * r * 0.42, by + Math.sin(ang) * r * 0.42, r * 0.24, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(8,20,16,0.6)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(bx, by, r, 0, Math.PI * 2);
  g.stroke();
}

// The aiming reticle on the turf, and a shot-power arc around the player who will strike.
export function drawAim(g, layout, match, cp) {
  if (!cp || !cp.hasBall) return;
  const x = px(layout, match.aim.x);
  const y = py(layout, match.aim.y);
  const charge = match.shotMeter;
  const r = 9 + charge * 16;
  const col = charge > 0.75 ? '#ff8b5e' : charge > 0.4 ? '#ffd166' : '#7ff7d5';

  g.save();
  g.strokeStyle = col;
  g.globalAlpha = 0.9;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(x - r - 6, y); g.lineTo(x - r + 2, y);
  g.moveTo(x + r - 2, y); g.lineTo(x + r + 6, y);
  g.moveTo(x, y - r - 6); g.lineTo(x, y - r + 2);
  g.moveTo(x, y + r - 2); g.lineTo(x, y + r + 6);
  g.stroke();

  // A dashed line from the player to the aim point: the pass/shot lane.
  const sx = px(layout, cp.pos.x);
  const sy = py(layout, cp.pos.y);
  g.globalAlpha = 0.35 + charge * 0.4;
  g.setLineDash([6, 7]);
  g.beginPath();
  g.moveTo(sx, sy);
  g.lineTo(x, y);
  g.stroke();
  g.setLineDash([]);
  g.restore();
}

// The power meter sits around the controlled player's feet; the HUD repeats it in numbers.
export function drawPowerArc(g, layout, cp, charge) {
  if (charge <= 0.01) return;
  const x = px(layout, cp.pos.x);
  const y = py(layout, cp.pos.y);
  const r = Math.max(14, 1.7 * layout.scale);
  g.save();
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.arc(x, y, r, -Math.PI * 0.75, Math.PI * 0.75);
  g.stroke();
  g.strokeStyle = charge > 0.75 ? '#ff8b5e' : charge > 0.4 ? '#ffd166' : '#7ff7d5';
  g.beginPath();
  g.arc(x, y, r, -Math.PI * 0.75, -Math.PI * 0.75 + Math.PI * 1.5 * charge);
  g.stroke();
  g.restore();
}
