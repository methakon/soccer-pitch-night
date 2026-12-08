// The ground around the pitch: night sky, two tiered stands packed with a crowd, hoardings with
// invented sponsors, and four floodlights. Painted once; the crowd's flicker is drawn per frame.
import { PITCH } from './config.js';

export function buildStadiumLayer(layout) {
  const c = document.createElement('canvas');
  c.width = layout.W;
  c.height = layout.H;
  const g = c.getContext('2d');
  const W = layout.W;
  const H = layout.H;
  const x0 = layout.originX;
  const y0 = layout.originY;
  const pitchW = PITCH.length * layout.scale;
  const pitchH = PITCH.width * layout.scale;

  // Night sky / upper deck behind everything.
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#04070d');
  sky.addColorStop(0.55, '#081422');
  sky.addColorStop(1, '#050a10');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  // Floodlight bloom in the four corners, behind the stands.
  const beams = [
    { x: 0.06, y: 0.02, c: 'rgba(190,225,255,0.30)' },
    { x: 0.94, y: 0.02, c: 'rgba(190,225,255,0.30)' },
    { x: 0.06, y: 0.98, c: 'rgba(180,255,220,0.18)' },
    { x: 0.94, y: 0.98, c: 'rgba(180,255,220,0.18)' },
  ];
  for (const b of beams) {
    const grad = g.createRadialGradient(b.x * W, b.y * H, 0, b.x * W, b.y * H, W * 0.42);
    grad.addColorStop(0, b.c);
    grad.addColorStop(0.45, 'rgba(120,170,210,0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
  }

  // Stands: a lit facade band, a tier of seats, and a dark roof lip. Top and bottom.
  drawStand(g, layout, { x: 0, y: 0, w: W, h: Math.max(0, y0 - 6), side: 'top' });
  drawStand(g, layout, { x: 0, y: y0 + pitchH + 6, w: W, h: Math.max(0, H - (y0 + pitchH + 6)), side: 'bottom' });
  // Side stands.
  drawSideStand(g, layout, { x: 0, y: y0 - 6, w: Math.max(0, x0 - 6), h: pitchH + 12, side: 'left' });
  drawSideStand(g, layout, { x: x0 + pitchW + 6, y: y0 - 6, w: Math.max(0, W - (x0 + pitchW + 6)), h: pitchH + 12, side: 'right' });

  // Advertising hoardings hugging the touchlines.
  drawHoardings(g, layout);

  // Corner flags.
  drawFlag(g, layout, 0, 0);
  drawFlag(g, layout, PITCH.length, 0);
  drawFlag(g, layout, 0, PITCH.width);
  drawFlag(g, layout, PITCH.length, PITCH.width);

  // Floodlights sit above the crowd, at the corners of the frame.
  drawFloodlights(g, layout);

  return c;
}

function drawStand(g, layout, box) {
  if (box.h < 8) return;
  const { x, y, w, h } = box;
  const top = box.side === 'top';
  // Concrete facade, receding into darkness at the back of the stand.
  const grad = g.createLinearGradient(0, y, 0, y + h);
  if (top) {
    grad.addColorStop(0, '#05090f');
    grad.addColorStop(0.35, '#0c1a26');
    grad.addColorStop(0.85, '#16303f');
    grad.addColorStop(1, '#1d3d4b');
  } else {
    grad.addColorStop(0, '#1d3d4b');
    grad.addColorStop(0.15, '#16303f');
    grad.addColorStop(0.65, '#0c1a26');
    grad.addColorStop(1, '#05090f');
  }
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);

  // Seat tiers: broad bands with a lit step edge between them, as in a real terrace.
  const tiers = Math.max(2, Math.min(5, Math.floor(h / 26)));
  const tierH = h / tiers;
  const palette = ['#e8f3ff', '#cfd9e4', '#2ee6cf', '#ff5f4a', '#ffd166', '#9bb7d4', '#6f8ea8', '#f3e3c3'];
  let seed = top ? 1357911 : 2468013;
  const rand = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  };
  // Aisles: dark vertical gangways that break the seating into blocks.
  const aisles = Math.max(3, Math.round(w / 150));
  const aisleX = [];
  for (let a = 1; a < aisles; a++) aisleX.push(x + (a * w) / aisles + (rand() - 0.5) * 14);

  for (let t = 0; t < tiers; t++) {
    const ty = y + t * tierH;
    const baseAlpha = top ? 1 - t * 0.16 : 0.35 + t * 0.18;
    // The concrete step at the front of each tier.
    g.fillStyle = `rgba(150,190,210,${0.07 + 0.05 * baseAlpha})`;
    g.fillRect(x, ty, w, 2);
    // Spectators in this tier, in rows.
    const rowH = Math.max(5, tierH / 3.2);
    for (let sy2 = ty + 3; sy2 < ty + tierH - 1; sy2 += rowH) {
      for (let sx2 = x + 4; sx2 < x + w - 4; sx2 += 7.4) {
        // Skip anyone who would sit in an aisle.
        let inAisle = false;
        for (const ax of aisleX) if (Math.abs(sx2 - ax) < 7) { inAisle = true; break; }
        if (inAisle || rand() < 0.14) continue;
        const jx = (rand() - 0.5) * 2.2;
        const jy = (rand() - 0.5) * 1.6;
        const col = palette[Math.floor(rand() * palette.length)];
        g.globalAlpha = Math.min(1, (0.24 + 0.52 * baseAlpha) * (0.5 + rand() * 0.5));
        g.fillStyle = col;
        g.beginPath();
        g.arc(sx2 + jx, sy2 + jy - 1.1, 1.35, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(sx2 + jx, sy2 + jy + 1.5, 2.1, 1.4, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.globalAlpha = 1;

  // The gangways, drawn over the seats so they read as structure.
  for (const ax of aisleX) {
    g.fillStyle = 'rgba(6,14,20,0.55)';
    g.fillRect(ax - 3, y + 2, 6, h - 4);
    g.fillStyle = 'rgba(170,215,235,0.10)';
    g.fillRect(ax - 3, y + 2, 1.2, h - 4);
  }

  // The touchline-side wall: a bright concrete lip, and the dark roof over the back tier.
  const wallY = top ? y + h - 7 : y;
  g.fillStyle = 'rgba(180,215,230,0.20)';
  g.fillRect(x, wallY, w, 7);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(x, wallY + 5, w, 2);
  const roofY = top ? y : y + h - 6;
  g.fillStyle = 'rgba(3,7,11,0.92)';
  g.fillRect(x, roofY, w, 6);
  g.fillStyle = 'rgba(120,180,210,0.18)';
  g.fillRect(x, top ? y + 5 : y + h - 7, w, 1);
}

function drawSideStand(g, layout, box) {
  if (box.w < 8) return;
  const { x, y, w, h } = box;
  const left = box.side === 'left';
  const grad = g.createLinearGradient(x, 0, x + w, 0);
  if (left) {
    grad.addColorStop(0, '#05090f');
    grad.addColorStop(0.7, '#0e1e2b');
    grad.addColorStop(1, '#1b3947');
  } else {
    grad.addColorStop(0, '#1b3947');
    grad.addColorStop(0.3, '#0e1e2b');
    grad.addColorStop(1, '#05090f');
  }
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);

  let seed = left ? 777001 : 777002;
  const rand = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 4294967296;
  };
  const palette = ['#e8f3ff', '#cfd9e4', '#2ee6cf', '#ff5f4a', '#ffd166', '#7f9cba', '#f3e3c3'];
  // Tiers run across the stand's width, so the seating reads as a bank of steps receding left/right.
  const tiers = Math.max(2, Math.min(4, Math.floor(w / 44)));
  const tierW = w / tiers;
  const aisles = [];
  for (let a = 1; a < Math.max(2, Math.round(h / 120)); a++) aisles.push(y + (a * h) / Math.round(h / 120));

  for (let t = 0; t < tiers; t++) {
    const tx = x + t * tierW;
    const baseAlpha = left ? 1 - t * 0.2 : 0.4 + t * 0.2;
    g.fillStyle = `rgba(150,190,210,${0.07 + 0.05 * baseAlpha})`;
    g.fillRect(tx, y, 2, h);
    for (let sy2 = y + 5; sy2 < y + h - 4; sy2 += 7.2) {
      let skip = false;
      for (const ay of aisles) if (Math.abs(sy2 - ay) < 7) { skip = true; break; }
      if (skip) continue;
      for (let sx2 = tx + 4; sx2 < tx + tierW - 2; sx2 += 7.4) {
        if (rand() < 0.14) continue;
        g.globalAlpha = Math.min(1, (0.24 + 0.5 * baseAlpha) * (0.5 + rand() * 0.5));
        g.fillStyle = palette[Math.floor(rand() * palette.length)];
        g.beginPath();
        g.arc(sx2 + (rand() - 0.5) * 2, sy2 - 1.1, 1.3, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(sx2 + (rand() - 0.5) * 2, sy2 + 1.5, 2.0, 1.4, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.globalAlpha = 1;
  // Gangways and the pitch-side wall.
  for (const ay of aisles) {
    g.fillStyle = 'rgba(6,14,20,0.5)';
    g.fillRect(x + 2, ay - 3, w - 4, 6);
  }
  g.fillStyle = 'rgba(180,215,230,0.18)';
  g.fillRect(left ? x + w - 6 : x, y, 6, h);
}

// Four floodlight pylons, one at each corner of the frame, with a soft cone onto the turf.
function drawFloodlights(g, layout) {
  const W = layout.W;
  const H = layout.H;
  const spots = [
    { x: 40, y: 26 }, { x: W - 40, y: 26 }, { x: 40, y: H - 26 }, { x: W - 40, y: H - 26 },
  ];
  for (const s of spots) {
    // Cone of light toward the pitch centre.
    const cx = W / 2;
    const cy = H / 2;
    const cone = g.createLinearGradient(s.x, s.y, cx, cy);
    cone.addColorStop(0, 'rgba(190,225,255,0.16)');
    cone.addColorStop(0.5, 'rgba(160,210,240,0.05)');
    cone.addColorStop(1, 'rgba(160,210,240,0)');
    g.fillStyle = cone;
    g.beginPath();
    g.moveTo(s.x - 5, s.y - 5);
    g.lineTo(s.x + 5, s.y + 5);
    g.lineTo(cx + 120, cy + 60);
    g.lineTo(cx - 120, cy + 60);
    g.closePath();
    g.fill();
    // Pylon head: a bracket of lamps.
    g.fillStyle = 'rgba(8,14,20,0.9)';
    g.fillRect(s.x - 26, s.y - 9, 52, 14);
    for (let i = 0; i < 5; i++) {
      const lx = s.x - 21 + i * 10.5;
      g.fillStyle = 'rgba(235,250,255,0.95)';
      g.fillRect(lx, s.y - 6, 6, 8);
      const glow = g.createRadialGradient(lx + 3, s.y - 2, 1, lx + 3, s.y - 2, 22);
      glow.addColorStop(0, 'rgba(220,240,255,0.55)');
      glow.addColorStop(1, 'rgba(220,240,255,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(lx + 3, s.y - 2, 22, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function drawHoardings(g, layout) {
  const x0 = layout.originX;
  const y0 = layout.originY;
  const w = PITCH.length * layout.scale;
  const h = PITCH.width * layout.scale;
  const boards = ['VESPER PARK', 'NIGHT DERBY', 'MAKEFUN', 'KICKOFF COLA', 'MOTM'];
  for (const end of ['top', 'bottom']) {
    const by = end === 'top' ? y0 - 15 : y0 + h + 3;
    for (let i = 0; i < 5; i++) {
      const bx = x0 + (i / 5) * w;
      const bw = w / 5 - 4;
      g.fillStyle = i % 2 ? '#101f2e' : '#16293a';
      g.fillRect(bx, by, bw, 12);
      g.strokeStyle = 'rgba(120,200,220,0.20)';
      g.lineWidth = 1;
      g.strokeRect(bx + 0.5, by + 0.5, bw - 1, 11);
      g.fillStyle = 'rgba(190,235,255,0.55)';
      g.font = '700 7px "Trebuchet MS", system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(boards[i], bx + bw / 2, by + 6.5);
    }
  }
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

function drawFlag(g, layout, x, y) {
  const sx = layout.originX + x * layout.scale;
  const sy = layout.originY + y * layout.scale;
  g.strokeStyle = '#d8f0ff';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(sx, sy);
  g.lineTo(sx, sy - 16);
  g.stroke();
  g.fillStyle = '#ffcf4a';
  g.beginPath();
  g.moveTo(sx, sy - 16);
  g.lineTo(sx + 10, sy - 12.5);
  g.lineTo(sx, sy - 9);
  g.closePath();
  g.fill();
}

// Per-frame crowd life: a handful of camera flashes and a brightening on a goal. Deterministic in
// time, so it looks alive without keeping any state.
export function drawCrowdLife(g, layout, time, heat) {
  const x0 = layout.originX;
  const y0 = layout.originY;
  const w = PITCH.length * layout.scale;
  const h = PITCH.width * layout.scale;
  const flashes = 14;
  for (let i = 0; i < flashes; i++) {
    const phase = (time * 0.37 + i * 0.618) % 1;
    if (phase > 0.06) continue;
    const fx = (i * 97.13) % 1;
    const fy = (i * 41.77) % 1;
    const px2 = fx < 0.5 ? fx * (x0 - 6) : x0 + w + 6 + (fx - 0.5) * (layout.W - x0 - w - 6);
    const py2 = y0 + fy * h;
    const alpha = (1 - phase / 0.06) * 0.7;
    g.fillStyle = `rgba(235,250,255,${alpha})`;
    g.beginPath();
    g.arc(px2, py2, 2.4, 0, Math.PI * 2);
    g.fill();
  }
  if (heat > 0.01) {
    const grad = g.createLinearGradient(0, y0 - 90, 0, y0);
    grad.addColorStop(0, `rgba(46,230,207,${0.05 * heat})`);
    grad.addColorStop(1, 'rgba(46,230,207,0)');
    g.fillStyle = grad;
    g.fillRect(0, y0 - 90, layout.W, 90);
  }
}

// The scrolling LED ribbon along the far hoarding, a small sign of life.
export function drawRibbon(g, layout, time) {
  const x0 = layout.originX;
  const w = PITCH.length * layout.scale;
  const y = layout.originY - 28;
  g.save();
  g.beginPath();
  g.rect(x0, y, w, 10);
  g.clip();
  g.fillStyle = 'rgba(4,12,18,0.9)';
  g.fillRect(x0, y, w, 10);
  const text = 'VESPER PARK — NIGHT DERBY     EMBER ATHLETIC AT VESPER FC     ';
  g.font = '700 8px "Trebuchet MS", system-ui, sans-serif';
  g.textBaseline = 'middle';
  const tw = g.measureText(text).width;
  const off = (time * 26) % tw;
  for (let pass = 0; pass < 2; pass++) {
    g.fillStyle = 'rgba(120,255,225,0.75)';
    g.fillText(text, x0 - off + pass * tw, y + 5.2);
  }
  g.restore();
  g.textBaseline = 'alphabetic';
}
