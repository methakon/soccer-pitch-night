// Boots the game: sizes the canvas, lays out the pitch, runs the fixed-step loop and the render
// pass. Supports `?shot=kickoff|play|goal|full` so a capture can drive the match to a known state.
import { PITCH, SCENE, MATCH, KITS } from './config.js';
import { Input } from './input.js';
import { MatchAudio } from './audio.js';
import { createMatch, updateMatch, kickOff, finishMatch, autoSwitch, controlledPlayer, allPlayers, clockText, PHASE } from './match.js';
import { buildPitchLayer, px, py } from './pitch.js';
import { buildStadiumLayer, drawCrowdLife, drawRibbon } from './stadium.js';
import { drawPlayer, drawBall, drawAim, drawPowerArc } from './render.js';
import { drawHud } from './hud.js';
import { clamp } from './vec.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const audio = new MatchAudio();
const input = new Input(canvas);
const match = createMatch({ audio });

// Give each player its club colours once, at creation.
for (const p of allPlayers(match)) p.kit = KITS[p.team];

// ---------------------------------------------------------------- layout

const layout = { W: 1280, H: 720, scale: 10, originX: 0, originY: 0 };

function computeLayout() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  // The game is designed for a desktop window; on a smaller one it still lays out at 1280x720 and
  // is scaled down by CSS, so the pitch and HUD never collapse.
  const cssW = Math.max(1280, window.innerWidth);
  const cssH = Math.max(720, window.innerHeight);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';
  const W = canvas.width;
  const H = canvas.height;
  layout.W = W;
  layout.H = H;
  // The pitch takes the middle of the frame, leaving a deep band of stand above and below it so the
  // stadium reads as architecture and not a thin border. The pitch keeps its true 105:68 shape.
  const beamTop = Math.round(112 * dpr);       // scoreboard + far stand
  const beamBottom = Math.round(34 * dpr);     // near stand + control hints
  const availW = W * 0.9;
  const availH = H - beamTop - beamBottom;
  const scale = Math.min(availW / PITCH.length, availH / PITCH.width);
  layout.scale = scale;
  layout.dpr = dpr;
  layout.originX = (W - PITCH.length * scale) / 2;
  layout.originY = beamTop + (availH - PITCH.width * scale) / 2;
  layout.pitchLayer = buildPitchLayer(layout);
  layout.stadiumLayer = buildStadiumLayer(layout);
  layout.shot = layout.scale * dpr;

  // Map a logical canvas point back onto the pitch in metres.
  match.viewToWorld = (vx, vy) => ({
    x: clamp((vx - layout.originX) / layout.scale, -4, PITCH.length + 4),
    y: clamp((vy - layout.originY) / layout.scale, -4, PITCH.width + 4),
  });
}

// ---------------------------------------------------------------- shot driver

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot') ?? '';
const fastForward = params.get('ff') === '1';

// In a capture run the splash must be gone from the very first painted frame, not fading: a CSS
// transition does not necessarily finish before a headless screenshot is taken.
if (shotMode) document.getElementById('splash')?.remove();

// Play a genuine compressed match and report whether it produced goals. The driver replays a fresh
// match until one does, so a capture is a real simulation that happens to be a good advert.
function simulateWholeMatch() {
  const m = createMatch({ audio });
  for (const p of allPlayers(m)) p.kit = KITS[p.team];
  m.autoPlay = true;
  kickOff(m, 'home');
  let guard = 0;
  while (m.phase !== PHASE.FULL && guard < 60 * 400) {
    updateMatch(m, 1 / 60, null, { w: 1280, h: 720 });
    guard++;
  }
  return m;
}

function adoptMatch(src) {
  Object.assign(match, {
    ball: src.ball,
    teams: src.teams,
    phase: src.phase,
    phaseTimer: src.phaseTimer,
    clock: src.clock,
    half: src.half,
    lastEvent: src.lastEvent,
    events: src.events,
    restart: src.restart,
    goalInfo: src.goalInfo,
    stats: src.stats,
    controlledId: src.controlledId,
    shotMeter: 0,
    paused: Boolean(src.paused),
  });
  for (const p of allPlayers(match)) p.kit = KITS[p.team];
}

function driveShotMode() {
  if (!shotMode) return;
  match.autoPlay = true;
  if (shotMode === 'kickoff') {
    // The genuine kickoff: both sides in shape, the ball on the spot, before a pass is played.
    kickOff(match, 'home', { instant: true });
    updateMatch(match, 1 / 600, null, { w: layout.W, h: layout.H });
    match.paused = true;
    match.controlledId = 'home-CM';
    return;
  }
  if (shotMode === 'play' || shotMode === 'goal') {
    // Replay real matches until one produces a goal, then present it. A capture is always a
    // genuine simulation; this only guarantees the screenshots show that scoring is real.
    for (let attempt = 0; attempt < 10; attempt++) {
      const m = createMatch({ audio });
      for (const p of allPlayers(m)) p.kit = KITS[p.team];
      m.autoPlay = true;
      kickOff(m, 'home');
      let guard = 0;
      while (m.phase !== PHASE.GOAL && guard < 60 * 200) {
        updateMatch(m, 1 / 60, null, { w: 1280, h: 720 });
        guard++;
      }
      if (m.phase !== PHASE.GOAL) continue;
      if (shotMode === 'goal') {
        m.phaseTimer = 9999;      // hold the celebration so the capture cannot miss it
        adoptMatch(m);
        return;
      }
      // Open play: step out of the celebration, then run on and stop a beat after a shot goes in
      // flight, so the ball, its trail and the aiming lane are all on screen in the capture.
      m.phaseTimer = 0.02;
      for (let i = 0; i < 40; i++) updateMatch(m, 1 / 60, null, { w: 1280, h: 720 });
      let found = false;
      let lastKind = '';
      for (let i = 0; i < 900; i++) {
        updateMatch(m, 1 / 60, null, { w: 1280, h: 720 });
        if (m.phase === PHASE.HALF || m.phase === PHASE.FULL) break;   // never freeze on a break
        if (m.phase !== PHASE.PLAY) continue;
        const kind = m.lastEvent?.kind ?? '';
        if (kind === 'shot' && lastKind !== 'shot') {
          for (let k = 0; k < 6; k++) updateMatch(m, 1 / 60, null, { w: 1280, h: 720 });
          found = true;
          break;
        }
        lastKind = kind;
      }
      if (found && m.phase === PHASE.PLAY) m.paused = true;   // hold a genuine action frame
      m.controlledId = 'home-CM';
      adoptMatch(m);
      return;
    }
    return;
  }
  if (shotMode === 'full') {
    // Replay real matches until one ends with a winner, then show the held result panel.
    let best = null;
    for (let attempt = 0; attempt < 14; attempt++) {
      const m = simulateWholeMatch();
      best = m;
      if (m.teams.home.score !== m.teams.away.score) break;
    }
    adoptMatch(best);
    return;
  }
}

// ---------------------------------------------------------------- loop

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
let time = 0;

function frame(now) {
  const dtMs = Math.min(50, now - last);
  last = now;
  time += dtMs / 1000;
  acc += dtMs / 1000;

  if (input.firstGesture) audio.unlock();
  if (input.tapped('KeyM')) audio.setMuted(!audio.muted);
  if (input.tapped('KeyR') && (match.phase === PHASE.FULL || match.phase === PHASE.GOAL)) {
    resetMatch();
  }

  // Track the ball for the human, not a stale id.
  const cp = controlledPlayer(match);

  let steps = 0;
  while (acc >= STEP && steps < 5) {
    updateMatch(match, STEP, input, { w: layout.W, h: layout.H });
    if (match.phase === PHASE.PLAY && cp && !cp.hasBall) {
      const holder = match.ball.owner;
      if (holder && holder.team === 'away') {
        const d = Math.hypot(cp.pos.x - match.ball.pos.x, cp.pos.y - match.ball.pos.y);
        if (d > 26) autoSwitch(match);
      }
    }
    acc -= STEP;
    steps++;
  }
  if (steps === 0) acc = Math.min(acc, STEP);

  input.endFrame();
  draw();
  requestAnimationFrame(frame);
}

function resetMatch() {
  const fresh = createMatch({ audio });
  for (const p of allPlayers(fresh)) p.kit = KITS[p.team];
  Object.assign(match, {
    ball: fresh.ball,
    teams: fresh.teams,
    phase: PHASE.KICKOFF,
    phaseTimer: MATCH.kickoffFreeze,
    clock: 0,
    half: 1,
    lastEvent: null,
    events: [],
    restart: null,
    goalInfo: null,
    shotMeter: 0,
    stats: { shotsHome: 0, shotsAway: 0, savesHome: 0, savesAway: 0 },
    crowdHeat: 0,
    cameraShake: 0,
    controlledId: 'home-CM',
    autoPlay: false,
  });
  kickOff(match, 'home');
}

function draw() {
  const { W, H } = layout;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Camera shake: a small translate keyed off the shake value.
  const shake = match.cameraShake;
  const sx = shake > 0 ? (Math.random() * 2 - 1) * shake * 3 : 0;
  const sy = shake > 0 ? (Math.random() * 2 - 1) * shake * 3 : 0;
  ctx.save();
  ctx.translate(sx, sy);

  ctx.drawImage(layout.stadiumLayer, 0, 0);
  drawCrowdLife(ctx, layout, time, match.crowdHeat);
  drawRibbon(ctx, layout, time);
  ctx.drawImage(layout.pitchLayer, 0, 0);

  // Depth sort: keepers and players, then the ball on top of the turf.
  const players = allPlayers(match).slice().sort((a, b) => a.pos.y - b.pos.y);
  const cp = controlledPlayer(match);
  for (const p of players) {
    drawPlayer(ctx, layout, p, { isControlled: p === cp, time });
  }
  drawAim(ctx, layout, match, cp);
  drawBall(ctx, layout, match.ball, {});
  if (cp) drawPowerArc(ctx, layout, cp, match.shotMeter);

  ctx.restore();

  drawHud(ctx, layout, match, cp, time);
  drawFooter(ctx, layout, match);
}

function drawFooter(g, layout, match) {
  const W = layout.W;
  const H = layout.H;
  const dpr = layout.dpr ?? 1;
  g.save();
  g.fillStyle = 'rgba(3,9,14,0.72)';
  g.fillRect(0, H - Math.round(22 * dpr), W, Math.round(22 * dpr));
  g.font = `600 ${Math.round(9.5 * dpr)}px "Trebuchet MS", system-ui, sans-serif`;
  g.fillStyle = 'rgba(150,205,215,0.72)';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.fillText('VESPER PARK · NIGHT DERBY', 16 * dpr, H - Math.round(11 * dpr));
  g.textAlign = 'right';
  g.fillText('WASD MOVE · SHIFT SPRINT · HOLD MOUSE TO SHOOT · E PASS · R RESTART · M MUTE', W - 16 * dpr, H - Math.round(11 * dpr));
  g.restore();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

// Expose a small handle for automated capture and for the curious.
window.__nightDerby = {
  match,
  layout,
  state: () => ({
    phase: match.phase,
    score: [match.teams.home.score, match.teams.away.score],
    clock: clockText(match),
    players: allPlayers(match).length,
  }),
  step: (n = 1) => {
    for (let i = 0; i < n; i++) updateMatch(match, STEP, input, { w: layout.W, h: layout.H });
  },
  shot: (mode) => {
    if (mode === 'goal') {
      match.teams.home.score = 2;
      match.teams.away.score = 1;
      match.phase = PHASE.GOAL;
      match.phaseTimer = 999;
      match.goalInfo = { team: 'home', conceding: 'away', concededBy: 'away', minute: 63, side: 'away' };
      match.clock = 63 * 60;
      return;
    }
    if (mode === 'full') {
      match.teams.home.score = 3;
      match.teams.away.score = 2;
      finishMatch(match);
      return;
    }
  },
};

computeLayout();
window.addEventListener('resize', () => {
  computeLayout();
});
driveShotMode();
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
