// The match: teams, possession, restarts, the clock and the final whistle. This is the only module
// that decides state, so the renderer can stay a pure view of the model it is handed.
import { PITCH, MATCH, SCENE, KITS } from './config.js';
import { createBall, placeBall, stepBall, classifyCrossing, goalMouthY, kickBall, predictRoll } from './ball.js';
import {
  createPlayer, placePlayer, movePlayer, dribbleBall, shoot, passTo, canControl, tackle,
  bestPassTarget, nearestOpponent, nearestOpponentDist, topSpeed,
} from './player.js';
import { buildTeamIntent, followIntent, keeperTarget, offBallTarget, homeSpot } from './teams.js';
import { add, clamp, dist, len, norm, scale, sub, lerp, clamp01 } from './vec.js';

export const PHASE = {
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  RESTART: 'restart',
  HALF: 'half',
  FULL: 'full',
};

export function createTeam(id, config) {
  const team = {
    id,
    kit: config.kit,
    name: config.kit.club,
    attackDir: id === 'home' ? 1 : -1,
    goal: id === 'home' ? { x: 0, y: PITCH.width / 2 } : { x: PITCH.length, y: PITCH.width / 2 },
    score: 0,
    players: [],
    presser: null,
    pushing: false,
  };
  SCENE.formation.forEach((slot, i) => {
    const p = createPlayer({
      id: id + '-' + slot.role,
      team: id,
      role: slot.role,
      slot,
      number: slot.role === 'GK' ? 1 : i,
      isKeeper: slot.role === 'GK',
    });
    team.players.push(p);
  });
  return team;
}

export function resetTeamsForKickoff(team, offTeam) {
  for (const p of team.players) {
    const s = homeSpot(p, team.id);
    // A side starting the half stands close to the centre spot.
    const kicker = p.role === 'CM';
    const pos = kicker ? { x: PITCH.length / 2 - team.attackDir * 1.4, y: PITCH.width / 2 + 0.6 } : s;
    placePlayer(p, pos.x, pos.y);
    p.stamina = 1;
    p.facing = team.attackDir > 0 ? 0 : Math.PI;
  }
  const t = { ...team };
  t.players = team.players;
  return t;
}

export function createMatch({ audio }) {
  const match = {
    audio,
    ball: createBall(),
    teams: { home: null, away: null },
    phase: PHASE.KICKOFF,
    phaseTimer: 0,
    clock: 0,               // match seconds, 0..5400
    half: 1,
    elapsedReal: 0,
    paused: false,
    controlledId: 'home-CM',
    lastEvent: null,
    events: [],
    restart: null,
    goalInfo: null,
    halftimeDone: false,
    shotMeter: 0,           // 0..1 charge shown in the HUD
    aim: { x: PITCH.length, y: PITCH.width / 2 },
    possession: null,
    stats: { shotsHome: 0, shotsAway: 0, savesHome: 0, savesAway: 0 },
    crowdHeat: 0,
    cameraShake: 0,
    seed: 1,
  };
  match.teams.home = createTeam('home', { kit: KITS.home });
  match.teams.away = createTeam('away', { kit: KITS.away });
  return match;
}

export function allPlayers(match) {
  return [...match.teams.home.players, ...match.teams.away.players];
}

export function teamOf(match, id) {
  return match.teams[id];
}

export function opponent(match, id) {
  return match.teams[id === 'home' ? 'away' : 'home'];
}

export function playerById(match, id) {
  return allPlayers(match).find((p) => p.id === id) ?? null;
}

export function controlledPlayer(match) {
  return playerById(match, match.controlledId) ?? match.teams.home.players[5];
}

// Pick the home player closest to the ball to control when the ball changes hands.
export function autoSwitch(match) {
  const home = match.teams.home;
  const ball = match.ball;
  let best = null;
  let bestScore = -Infinity;
  for (const p of home.players) {
    if (p.isKeeper && !ballCloseToOwnGoal(match, p)) continue;
    const d = dist(p.pos, ball.pos);
    const score = -d + (p.hasBall ? 60 : 0);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  if (best) match.controlledId = best.id;
}

function ballCloseToOwnGoal(match, keeper) {
  const b = match.ball.pos;
  return keeper.team === 'home' ? b.x < PITCH.length * 0.12 : b.x > PITCH.length * 0.88;
}

// ---------------------------------------------------------------- setup

export function kickOff(match, teamId, { instant = false } = {}) {
  const home = match.teams.home;
  const away = match.teams.away;
  for (const p of home.players) {
    const s = homeSpot(p, 'home');
    placePlayer(p, s.x, s.y);
    p.facing = Math.PI / 2 * 0 + 0;
  }
  for (const p of away.players) {
    const s = homeSpot(p, 'away');
    placePlayer(p, s.x, s.y);
    p.facing = Math.PI;
  }
  // Kicking-off side puts a striker and a midfielder at the spot.
  const kicking = match.teams[teamId];
  const striker = kicking.players.find((p) => p.role === 'ST');
  const mid = kicking.players.find((p) => p.role === 'CM');
  if (striker) placePlayer(striker, PITCH.length / 2 - kicking.attackDir * 1.6, PITCH.width / 2 - 1.4);
  if (mid) {
    placePlayer(mid, PITCH.length / 2 - kicking.attackDir * 3.2, PITCH.width / 2 + 1.2);
    mid.hasBall = true;
  }
  placeBall(match.ball, { x: PITCH.length / 2, y: PITCH.width / 2 });
  match.ball.owner = mid ?? null;
  // The human always controls a home player; at an away kickoff we still take the home midfielder.
  const homeMid = home.players.find((p) => p.role === 'CM');
  match.controlledId = teamId === 'home' && mid ? mid.id : (homeMid ? homeMid.id : 'home-CM');
  match.phase = PHASE.KICKOFF;
  match.phaseTimer = instant ? 0.0001 : MATCH.kickoffFreeze;
  match.restart = { type: 'kickoff', team: teamId };
  match.goalInfo = null;
  match.lastEvent = { kind: 'kickoff', team: teamId };
  match.possession = teamId;
}

export function startSecondHalf(match) {
  match.half = 2;
  match.clock = MATCH.halfMinutes * 60;
  kickOff(match, 'away');
  match.audio?.whistle(false);
}

export function restartAfterGoal(match, concedingTeam) {
  kickOff(match, concedingTeam);
}

// ---------------------------------------------------------------- update

export function updateMatch(match, dt, input, viewport = { w: 1280, h: 720 }) {
  if (match.paused) return;
  match.crowdHeat = Math.max(0, match.crowdHeat - dt * 0.5);
  match.cameraShake = Math.max(0, match.cameraShake - dt * 2.2);

  switch (match.phase) {
    case PHASE.KICKOFF:
      match.phaseTimer -= dt;
      match.clock = Math.min(match.clock + dt * clockRate(), MATCH.halfMinutes * 60);
      if (match.phaseTimer <= 0) {
        match.phase = PHASE.PLAY;
        match.restart = null;
      }
      break;
    case PHASE.RESTART:
      match.phaseTimer -= dt;
      match.clock = Math.min(match.clock + dt * clockRate(), MATCH.halfMinutes * 60 * match.half);
      if (match.phaseTimer <= 0) {
        match.phase = PHASE.PLAY;
        match.restart = null;
      }
      break;
    case PHASE.GOAL:
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) restartAfterGoal(match, match.goalInfo?.concededBy ?? 'away');
      break;
    case PHASE.HALF:
      match.phaseTimer -= dt;
      if (match.phaseTimer <= 0) startSecondHalf(match);
      break;
    case PHASE.FULL:
      match.cameraShake = 0;
      match.clock = MATCH.halfMinutes * 60 * 2;
      match.audio?.whistle(false);
      break;
    default:
      break;
  }

  if (match.phase === PHASE.PLAY) {
    match.clock += dt * clockRate();
    if (match.clock >= MATCH.halfMinutes * 60 && match.half === 1) {
      match.phase = PHASE.HALF;
      match.phaseTimer = MATCH.halftimePause;
      match.audio?.whistle(true);
      match.lastEvent = { kind: 'half' };
      return;
    }
    if (match.clock >= MATCH.halfMinutes * 60 * 2) {
      finishMatch(match);
      return;
    }
  }

  const simulate = match.phase === PHASE.PLAY || match.phase === PHASE.KICKOFF || match.phase === PHASE.RESTART || match.phase === PHASE.GOAL;
  if (!simulate) return;

  const home = match.teams.home;
  const away = match.teams.away;
  const ball = match.ball;
  const holder = ball.owner;

  // Decide possession for the AI's benefit.
  match.possession = holder ? holder.team : match.possession;

  // --- the human player
  const cp = match.controlledPlayer?.() ?? controlledPlayer(match);
  const frozen = match.phase === PHASE.KICKOFF || match.phase === PHASE.RESTART;
  const canAct = match.phase === PHASE.PLAY;
  if (cp && !frozen && !match.autoPlay) {
    const axis = input ? input.axis() : { x: 0, y: 0 };
    const sprint = input ? input.down('ShiftLeft', 'ShiftRight') : false;
    const sprinting = sprint && cp.stamina > 0.08;
    movePlayer(cp, axis, sprinting, dt);
    if (cp.hasBall) dribbleBall(cp, ball);
    if (canAct) handleControlledActions(match, cp, input, dt);
  } else if (cp && !frozen && match.autoPlay) {
    autopilot(match, cp, dt);
  } else if (cp) {
    // At a restart the taker holds the ball at their feet until play resumes.
    if (match.restart && match.restart.taker === cp && cp.hasBall) {
      cp.facing = angleOfTo(cp, match.restart.target ?? { x: PITCH.length, y: PITCH.width / 2 });
      ball.pos.x = cp.pos.x + Math.cos(cp.facing) * 1.0;
      ball.pos.y = cp.pos.y + Math.sin(cp.facing) * 1.0;
      ball.owner = cp;
    }
  }

  // --- AI for everyone else
  for (const team of [home, away]) {
    const opp = opponent(match, team.id);
    const ctx = { ball, team, opponents: opp.players, holder: ball.owner };
    for (const p of team.players) {
      if (p === cp && !frozen) continue;
      if (p.isKeeper) {
        aiKeeper(match, p, dt);
        continue;
      }
      if (ball.owner === p) continue;   // the carrier decides in aiCarry below
      aiPlayer(match, p, ctx, dt, cp);
    }
    buildTeamIntent(team, { ball, opponents: opp.players, holder: ball.owner });
  }

  // Whoever is carrying and is not the human picks a dribble, a pass or a shot.
  if (ball.owner && ball.owner !== cp) aiCarry(match, ball.owner, dt);

  // --- ball
  const prev = { x: ball.pos.x, y: ball.pos.y, z: ball.z };
  if (!ball.owner && match.phase !== PHASE.GOAL) {
    stepBall(ball, dt, (impact) => { /* bounce sound handled elsewhere if loud enough */ });
    resolveBallBounds(match, prev);
    tryControl(match);
  } else if (ball.owner) {
    const o = ball.owner;
    if (!o.hasBall) {
      ball.owner = null;
    }
  }

  // camera shake decay for goal
  match.elapsedReal += dt;
  if (match.audio && input && input.firstGesture) match.audio.unlock();
}

function angleOfTo(a, b) {
  return Math.atan2(b.y - a.pos.y, b.x - a.pos.x);
}

function clockRate() {
  // 90 match minutes in MATCH.realSeconds real seconds, compressed into 2 halves.
  const totalMatchSeconds = MATCH.halfMinutes * 60 * 2;
  return totalMatchSeconds / MATCH.realSeconds;
}

// ---------------------------------------------------------------- human input

function handleControlledActions(match, cp, input, dt) {
  const ball = match.ball;
  if (!input) return;
  // Shot charge: hold the mouse (or Space) to build power. A release always fires, even a tap.
  const charging = input.mouseDown || input.down('Space');
  if (cp.hasBall && charging) {
    match.shotMeter = clamp01(match.shotMeter + dt * 1.5);
  }
  const released = input.consumeRelease();
  if (cp.hasBall && (released || (!charging && match.shotMeter > 0.02 && !input.mouseDown))) {
    const power = Math.max(0.16, match.shotMeter);
    const aim = match.aim;
    const accuracy = 0.55 + cp.stamina * 0.35 + (dist(cp.pos, aim) < 30 ? 0.1 : 0);
    shoot(cp, ball, aim, power, accuracy);
    match.stats.shotsHome += 1;
    match.audio?.kick(power);
    match.shotMeter = 0;
    match.cameraShake = Math.max(match.cameraShake, power * 0.5);
    match.lastEvent = { kind: 'shot', team: 'home', by: cp.number };
  }
  // Pass: the key or right mouse. Quick to press, easy to chain.
  if (cp.hasBall && (input.tapped('KeyE') || input.tapped('PassAlt') || (input.mouseDown && input.tapped('KeyQ')))) {
    const target = bestPassTarget(cp, match.teams.home.players, match.teams.away.players);
    if (target) {
      passTo(cp, ball, target, 0.6);
      match.audio?.pass();
      match.lastEvent = { kind: 'pass', team: 'home', to: target.number };
    }
  }
  // Tackle / press: Space when not carrying.
  if (!cp.hasBall && (input.tapped('Space') || input.mousePressed)) {
    const holder = ball.owner;
    if (holder && holder.team === 'away') {
      const won = tackle(cp, holder, ball);
      match.audio?.cheer(won ? 0.5 : 0.2);
      if (won) match.lastEvent = { kind: 'tackle', team: 'home', by: cp.number };
    }
  }
  // Aim follows the cursor: convert logical pixels to pitch metres in the renderer's view.
  if (input.mouse.inside && match.viewToWorld) {
    match.aim = match.viewToWorld(input.mouse.x, input.mouse.y);
  }
}

// ---------------------------------------------------------------- AI

function aiPlayer(match, p, ctx, dt, human) {
  const { ball, team, opponents, holder } = ctx;
  if (ball.owner === p) {
    if (team.id === 'home' && p !== human) aiCarry(match, p, dt);
    return;
  }
  followIntent(p, dt, movePlayer);
}

function aiKeeper(match, keeper, dt) {
  const ball = match.ball;
  const team = match.teams[keeper.team];
  const t = keeperTarget(keeper, ball, team);
  const to = sub(t, keeper.pos);
  const d = len(to);
  const tt = keeper.isDiving ? 0.001 : 1;
  const speed = topSpeed(keeper, false) * (keeper.isDiving ? 2.2 : 1);
  if (d > 0.15 * tt) {
    const step = Math.min(d, speed * dt);
    keeper.pos = add(keeper.pos, scale(norm(to), step));
    keeper.facing = angleOfTo(keeper, ball.pos);
  }
  keeper.cooldown = 0;
  // Dive for a fast ball heading inside the frame.
  const speedBall = len(ball.vel);
  const gx = keeper.team === 'home' ? 0 : PITCH.length;
  const towardGoal = (keeper.team === 'home' && ball.vel.x < -6) || (keeper.team === 'away' && ball.vel.x > 6);
  const close = Math.abs(ball.pos.x - gx) < 18;
  if (towardGoal && close && speedBall > 14 && !keeper.isDiving && Math.random() < dt * 5.5) {
    const pred = predictRoll(ball, 0.35);
    const reach = clamp(pred.y, PITCH.width / 2 - 5, PITCH.width / 2 + 5);
    keeper.isDiving = true;
    keeper.diveTimer = 0.5;
    keeper.dive = {
      x: clamp(keeper.pos.x + (ball.vel.x < 0 ? -1.6 : 1.6), 0.4, PITCH.length - 0.4),
      y: reach,
    };
  }
  if (keeper.isDiving) {
    keeper.diveTimer -= dt;
    if (keeper.diveTimer <= 0) { keeper.isDiving = false; }
  }
}

function aiCarry(match, p, dt) {
  const ball = match.ball;
  const team = match.teams[p.team];
  const opp = opponent(match, p.team);
  const goal = { x: p.team === 'home' ? PITCH.length : 0, y: PITCH.width / 2 };
  const toGoal = sub(goal, p.pos);
  const dGoal = len(toGoal);
  const pressure = nearestOpponentDist(p.pos, opp.players);
  // How square the chance is: straight-on is worth far more than a tight angle.
  const anglePenalty = Math.abs(p.pos.y - PITCH.width / 2);
  const inBox = p.team === 'home' ? p.pos.x > PITCH.length - PITCH.boxDepth : p.pos.x < PITCH.boxDepth;

  dribbleBall(p, ball);

  // Shoot: in range, with a sight of goal. Pressure lowers accuracy but never vetoes the shot,
  // and inside the box a striker pulls the trigger almost every time.
  const sighted = dGoal < 34 && anglePenalty < 26;
  const shootChance = inBox ? 0.9 : dGoal < 22 ? 0.45 : dGoal < 30 ? 0.16 : 0;
  if (sighted && Math.random() < shootChance * dt * 6) {
    // Pick a corner: the keeper's near post when we are wide, or the far post when central.
    const keeper = opp.players.find((q) => q.isKeeper);
    const keeperY = keeper ? keeper.pos.y : PITCH.width / 2;
    const openSide = p.pos.y < keeperY ? 1 : -1;
    const aimY = PITCH.width / 2 + openSide * (PITCH.goalWidth / 2 - 0.7) * (0.55 + Math.random() * 0.45);
    const accuracy = 0.52 + p.stamina * 0.28 - Math.min(0.18, Math.max(0, 4.5 - pressure) * 0.05);
    shoot(p, ball, { x: goal.x, y: aimY }, 0.68 + Math.random() * 0.3, accuracy);
    if (p.team === 'home') match.stats.shotsHome += 1;
    else match.stats.shotsAway += 1;
    match.audio?.kick(0.75);
    match.lastEvent = { kind: 'shot', team: p.team, by: p.number };
    return;
  }

  // Under real pressure: look for a pass, but only if someone is genuinely open.
  if (pressure < 3.4) {
    const target = bestPassTarget(p, team.players, opp.players);
    if (target && nearestOpponentDist(target.pos, opp.players) > 5.5 && Math.random() < dt * 3.2) {
      passTo(p, ball, target, 0.55);
      return;
    }
  }

  // Otherwise carry toward goal, bending away from the nearest defender.
  let dir = norm(toGoal);
  const nearest = nearestOpponent(p.pos, opp.players);
  if (nearest.player && nearest.dist < 5) {
    const away = norm(sub(p.pos, nearest.player.pos));
    dir = norm(add(scale(dir, 1), scale(away, 1.1)));
  }
  movePlayer(p, dir, dGoal > 24 && pressure > 2.2 && p.stamina > 0.25, dt);
  dribbleBall(p, ball);
}

// A simple bot that plays the controlled player's part: chase, carry, and shoot on sight of goal.
// Used by the screenshot driver and the attract mode, so the game is never a static tableau.
function autopilot(match, cp, dt) {
  if (!cp) return;
  const ball = match.ball;
  const goal = { x: PITCH.length, y: PITCH.width / 2 };
  if (cp.hasBall) {
    dribbleBall(cp, ball);
    const d = dist(cp.pos, goal);
    const square = Math.abs(cp.pos.y - PITCH.width / 2) < 24;
    if (d < 30 && square && Math.random() < dt * 4.5) {
      const keeper = match.teams.away.players.find((q) => q.isKeeper);
      const openSide = cp.pos.y < (keeper?.pos.y ?? PITCH.width / 2) ? 1 : -1;
      const aimY = PITCH.width / 2 + openSide * (PITCH.goalWidth / 2 - 0.7) * 0.85;
      shoot(cp, ball, { x: goal.x, y: aimY }, 0.72 + Math.random() * 0.24, 0.9);
      match.stats.shotsHome += 1;
      match.audio?.kick(0.8);
      match.lastEvent = { kind: 'shot', team: 'home', by: cp.number };
      return;
    }
    if (d > 26 && cp.stamina > 0.3 && Math.random() < dt * 0.9) {
      const mate = bestPassTarget(cp, match.teams.home.players, match.teams.away.players);
      if (mate) { passTo(cp, ball, mate, 0.6); return; }
    }
    movePlayer(cp, norm(sub(goal, cp.pos)), d > 22, dt);
    dribbleBall(cp, ball);
  } else {
    // Chase the ball, but cut the angle to goal rather than following it blindly.
    const holder = ball.owner;
    const target = holder && holder.team === 'away' ? holder.pos : ball.pos;
    movePlayer(cp, norm(sub(target, cp.pos)), true, dt);
  }
}

// ---------------------------------------------------------------- ball ownership and bounds

function tryControl(match) {
  const ball = match.ball;
  if (ball.owner) return;
  let best = null;
  let bestD = Infinity;
  for (const p of allPlayers(match)) {
    if (!canControl(p, ball)) continue;
    const d = dist(p.pos, ball.pos) - (p.isKeeper ? 0.6 : 0);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best) return;
  best.hasBall = true;
  ball.owner = best;
  ball.lastTouch = best.id;
  ball.lastTouchTeam = best.team;
  if (best.team === 'home' && match.controlledId !== best.id) {
    // Stay on the same player if they are close; otherwise adopt the nearest home player to the ball.
    const cp = controlledPlayer(match);
    const cpD = dist(cp.pos, ball.pos);
    if (cpD > 14 || cp.isKeeper) match.controlledId = best.id;
  }
  if (best.isKeeper) {
    match.audio?.cheer(0.4);
    match.stats[best.team === 'home' ? 'savesHome' : 'savesAway'] += 1;
    match.lastEvent = { kind: 'save', team: best.team };
  }
}

function resolveBallBounds(match, prev) {
  const ball = match.ball;
  const cross = classifyCrossing(prev, { x: ball.pos.x, y: ball.pos.y, z: ball.z });
  // A goal is only ever scored in live play; a ball already in the net must not score again.
  if (cross && cross.kind === 'goal' && match.phase === PHASE.PLAY) {
    handleGoal(match, cross);
    return;
  }
  if (cross && (cross.kind === 'post' || cross.kind === 'bar')) {
    match.audio?.post();
    if (cross.kind === 'post') {
      ball.vel.x *= -0.55;
      ball.vel.y += cross.side === 'left' ? 3.5 : -3.5;
    } else {
      ball.vz = -Math.abs(ball.vz) * 0.5;
      ball.vel.x *= 0.7;
    }
    match.cameraShake = Math.max(match.cameraShake, 0.6);
    match.lastEvent = { kind: 'woodwork' };
    return;
  }
  // Out of play behind the goal lines.
  if (ball.pos.x < 0 || ball.pos.x > PITCH.length) {
    const side = ball.pos.x < 0 ? 'home' : 'away';
    const attackingTeam = match.teams[side === 'home' ? 'away' : 'home'];
    const defendingTeam = match.teams[side];
    // Crossing the line above the bar, or outside the posts, is out of play: never a goal.
    const outsideMouth = cross && Math.abs(cross.cross.y - PITCH.width / 2) > PITCH.goalWidth / 2 + 0.4;
    const overBar = prev.z > PITCH.goalHeight + 0.2 || ball.z > PITCH.goalHeight + 0.2;
    if (outsideMouth) {
      cornerKick(match, attackingTeam, side, cross.cross.y < PITCH.width / 2 ? 'top' : 'bottom');
    } else if (overBar) {
      goalKick(match, defendingTeam, side);
    } else if (cross && cross.kind === 'post') {
      // Struck the woodwork: it stays in play, so let it come back off the post.
      return;
    } else {
      // Any other crossing without a goal is a goal kick to the defending side.
      goalKick(match, defendingTeam, side);
    }
    return;
  }
  // Touchlines.
  if (ball.pos.y < 0 || ball.pos.y > PITCH.width) {
    const lastTeam = ball.lastTouchTeam ?? 'home';
    const throwTeam = match.teams[lastTeam === 'home' ? 'away' : 'home'];
    throwIn(match, throwTeam, clamp(ball.pos.y, 0, PITCH.width), ball.pos.y < 0 ? 'top' : 'bottom');
    return;
  }
}

function handleGoal(match, cross) {
  const scoringTeam = match.teams[cross.cross.side === 'home' ? 'away' : 'home'];
  const conceding = match.teams[cross.cross.side];
  scoringTeam.score += 1;
  match.phase = PHASE.GOAL;
  match.phaseTimer = MATCH.goalCelebration;
  match.goalInfo = {
    team: scoringTeam.id,
    conceding: conceding.id,
    concededBy: conceding.id,
    minute: Math.floor(match.clock / 60),
    side: cross.cross.side,
  };
  match.crowdHeat = 1;
  match.cameraShake = 1.4;
  match.audio?.goal();
  match.lastEvent = { kind: 'goal', team: scoringTeam.id, minute: Math.floor(match.clock / 60) };
  match.events.push({ ...match.lastEvent, clock: match.clock });
  // Fling the ball into the net.
  match.ball.vel = scale(match.ball.vel, 0.35);
}

function goalKick(match, team, side) {
  const keeper = team.players.find((p) => p.isKeeper);
  const x = side === 'home' ? 5.5 : PITCH.length - 5.5;
  placeBall(match.ball, { x, y: PITCH.width / 2 + (Math.random() * 2 - 1) * 8 });
  if (keeper) {
    placePlayer(keeper, x, PITCH.width / 2);
    keeper.hasBall = true;
    match.ball.owner = keeper;
  }
  match.controlledId = keeper ? keeper.id : 'home-CB';
  setRestart(match, 'goal-kick', team.id, keeper, { x: PITCH.length / 2, y: PITCH.width / 2 });
  match.audio?.whistle(false);
}

function cornerKick(match, team, side, end) {
  const x = side === 'home' ? 0.4 : PITCH.length - 0.4;
  const y = end === 'top' ? 0.4 : PITCH.width - 0.4;
  const taker = team.players.find((p) => p.role === 'LM' || p.role === 'RM') ?? team.players[5];
  if (taker) placePlayer(taker, x, y);
  placeBall(match.ball, { x: x + (side === 'home' ? 0.6 : -0.6), y });
  if (taker) { taker.hasBall = true; match.ball.owner = taker; }
  match.controlledId = taker ? taker.id : match.controlledId;
  setRestart(match, 'corner', team.id, taker, { x: PITCH.length / 2, y: PITCH.width / 2 });
  match.audio?.whistle(false);
}

function throwIn(match, team, y, end) {
  const x = clamp(match.ball.pos.x, 1, PITCH.length - 1);
  // The taker stands just inside the line, and the ball is handed to them, so play resumes at once
  // instead of the ball being re-collected on the touchline every frame.
  const taker = team.players.reduce((best, p) => {
    if (p.isKeeper) return best;
    const d = Math.abs(p.pos.x - x);
    return !best || d < Math.abs(best.pos.x - x) ? p : best;
  }, null);
  const ty = end === 'top' ? 1.2 : PITCH.width - 1.2;
  if (taker) placePlayer(taker, clamp(x, 2, PITCH.length - 2), ty);
  placeBall(match.ball, { x: clamp(x, 2, PITCH.length - 2), y: ty });
  if (taker) {
    taker.hasBall = true;
    taker.facing = end === 'top' ? 0 : Math.PI;
    match.ball.owner = taker;
    match.ball.vel = { x: 0, y: 0 };
  }
  setRestart(match, 'throw-in', team.id, taker, { x: PITCH.length / 2, y: PITCH.width / 2 });
}

function setRestart(match, type, teamId, taker, target) {
  match.phase = PHASE.RESTART;
  match.phaseTimer = MATCH.restartFreeze;
  match.restart = { type, team: teamId, taker, target };
  if (teamId === 'home' && taker) match.controlledId = taker.id;
}

export function finishMatch(match) {
  match.phase = PHASE.FULL;
  match.clock = MATCH.halfMinutes * 60 * 2;
  match.audio?.whistle(true);
  match.lastEvent = { kind: 'full' };
  match.events.push({ kind: 'full', clock: match.clock });
}

// Exposed for the HUD: formatted clock and a short status line.
export function clockText(match) {
  const total = Math.min(match.clock, MATCH.halfMinutes * 60 * 2);
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function matchStatus(match) {
  switch (match.phase) {
    case PHASE.KICKOFF: return 'KICK OFF';
    case PHASE.GOAL: return 'GOAL!';
    case PHASE.RESTART: return match.restart ? restartLabel(match.restart.type) : 'RESTART';
    case PHASE.HALF: return 'HALF TIME';
    case PHASE.FULL: return 'FULL TIME';
    default: return match.half === 1 ? 'FIRST HALF' : 'SECOND HALF';
  }
}

function restartLabel(type) {
  if (type === 'throw-in') return 'THROW IN';
  if (type === 'corner') return 'CORNER';
  if (type === 'goal-kick') return 'GOAL KICK';
  return 'RESTART';
}
