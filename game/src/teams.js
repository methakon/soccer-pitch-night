// Team shape and off-ball movement. Each side keeps its formation, shifts toward the ball's side of
// the pitch, presses the carrier with its nearest defender and marks runners, so a move is made by
// pulling the shape apart rather than by dribbling through eight statues.
import { PITCH } from './config.js';
import { add, clamp, dist, len, lerp, norm, scale, sub } from './vec.js';
import { slotWorld } from './config.js';

// Where a player wants to stand, before the ball is considered.
export function homeSpot(player, teamId) {
  return slotWorld(player.slot, teamId);
}

// Shift the whole shape toward the ball along the length and across the width, and push up or
// drop back depending on who has the ball. Returns the target for an off-ball player.
export function offBallTarget(player, ctx) {
  const { ball, team, opponents, holder } = ctx;
  const base = homeSpot(player, team.id);
  const dir = team.attackDir;           // +1 attacks +x
  const ballSide = clamp((ball.pos.y - PITCH.width / 2) / (PITCH.width / 2), -1, 1);
  const ballDepth = clamp((ball.pos.x / PITCH.length - 0.5) * 2, -1, 1) * dir; // +1 = we are up the pitch
  const weHaveIt = Boolean(holder && holder.team === team.id);

  // When we win the ball, the front line breaks for the box: runs in behind, not a static shape.
  if (weHaveIt) {
    if (player.role === 'ST') {
      return {
        x: clamp(PITCH.length * (dir > 0 ? 0.82 : 0.18) + ballSide * 4, 6, PITCH.length - 6),
        y: clamp(PITCH.width / 2 + clamp((ball.pos.y - PITCH.width / 2) * 0.6, -10, 10), 6, PITCH.width - 6),
      };
    }
    if (player.role === 'LM' || player.role === 'RM') {
      return {
        x: clamp(PITCH.length * (dir > 0 ? 0.72 : 0.28), 8, PITCH.length - 8),
        y: player.role === 'LM' ? PITCH.width * 0.22 : PITCH.width * 0.78,
      };
    }
    if (player.role === 'CM') {
      return {
        x: clamp(ball.pos.x + dir * 9, 10, PITCH.length - 10),
        y: clamp(PITCH.width / 2 + (ball.pos.y - PITCH.width / 2) * 0.35, 8, PITCH.width - 8),
      };
    }
    if (player.role === 'CB' || player.role === 'LB' || player.role === 'RB') {
      // Hold a compact back line just inside our half, 25 m behind the ball.
      const line = clamp(ball.pos.x - dir * 26, dir > 0 ? 14 : 26, dir > 0 ? 78 : 91);
      return { x: line, y: clamp(base.y * 0.75 + (PITCH.width / 2) * 0.25, 6, PITCH.width - 6) };
    }
  }

  // The line of the team slides with the ball.
  let x = base.x + dir * ballDepth * (player.role === 'GK' ? 2 : 9) + dir * (team.pushing ? 4 : 0);
  let y = base.y + ballSide * (player.role === 'GK' ? 2 : 12);

  // Wide players hug the touchline a touch more when we attack, and tuck in when defending.
  if (player.role === 'LM' || player.role === 'RM') {
    const edge = player.role === 'LM' ? 5 : PITCH.width - 5;
    y = lerp(y, team.pushing ? edge : PITCH.width / 2 + (edge - PITCH.width / 2) * 0.6, 0.45);
    x += dir * (team.pushing ? 8 : -2);
  }
  if (player.role === 'ST') {
    x = lerp(x, PITCH.length * (dir > 0 ? 0.74 : 0.26), 0.35);
    y = lerp(y, PITCH.width / 2 + ballSide * 9, 0.5);
  }
  if (player.role === 'CB') {
    // Hold a back line: never further from our goal than the ball is.
    const lineX = team.id === 'home' ? Math.min(ball.pos.x - 10, PITCH.length * 0.42) : Math.max(ball.pos.x + 10, PITCH.length * 0.58);
    x = team.id === 'home' ? Math.max(x, lineX) : Math.min(x, lineX);
  }

  return {
    x: clamp(x, 2, PITCH.length - 2),
    y: clamp(y, 4, PITCH.width - 4),
  };
}

// The defender who should press the carrier, and how the others mark.
export function assignPresser(defenders, carrier) {
  if (!carrier) return null;
  let best = null;
  let bestD = Infinity;
  for (const d of defenders) {
    if (d.isKeeper) continue;
    const dd = dist(d.pos, carrier.pos);
    if (dd < bestD) {
      bestD = dd;
      best = d;
    }
  }
  return best;
}

// A keeper stays on the line between the ball and the goal centre, coming off its line when the
// ball is close, and narrows the angle as a shot comes in.
export function keeperTarget(keeper, ball, team) {
  const gx = team.id === 'home' ? -0.4 : PITCH.length + 0.4;
  const gy = PITCH.width / 2;
  const toBall = sub(ball.pos, { x: gx, y: gy });
  const d = len(toBall);
  const n = d > 1e-3 ? norm(toBall) : { x: 1, y: 0 };
  const aggression = clamp(1 - d / 34, 0, 1);
  const advance = 2.2 + aggression * 6.5;
  let x = gx + n.x * advance;
  let y = gy + clamp(n.y * (2.5 + aggression * 7), -4.2, 4.2);
  if (keeper.isDiving) {
    x = keeper.dive.x;
    y = keeper.dive.y;
  }
  return {
    x: clamp(x, team.id === 'home' ? 0.6 : PITCH.length - 0.6, PITCH.length - 0.6),
    y: clamp(y, gy - PITCH.goalWidth / 2 - 1.2, gy + PITCH.goalWidth / 2 + 1.2),
  };
}

// Pick the pass receiver a player would choose, weighting openness and forward progress.
export function chooseSupportRun(player, ctx) {
  const { ball } = ctx;
  const ahead = player.team.attackDir;
  const base = homeSpot(player, player.team.id);
  return {
    x: base.x + ahead * (6 + Math.random() * 5),
    y: clamp(base.y + (Math.random() * 2 - 1) * 6, 5, PITCH.width - 5),
  };
}

// Compute the press + mark assignments once per frame.
export function buildTeamIntent(team, ctx) {
  const { ball, opponents, holder } = ctx;
  const local = { ball, opponents, holder, team };
  const pressing = holder && holder.team !== team.id ? assignPresser(team.players, holder) : null;
  team.presser = pressing;
  team.pushing = holder && holder.team === team.id;

  for (const p of team.players) {
    if (p.isKeeper) {
      const t = keeperTarget(p, ball, team);
      p.intent = { x: t.x, y: t.y, sprint: false, kind: 'keeper' };
      continue;
    }
    if (holder === p) {
      p.intent = null;
      continue;
    }
    if (p === pressing) {
      // Close the carrier down on a line between the carrier and our own goal.
      const goal = team.goal;
      const toGoal = norm(sub(goal, holder.pos));
      const stand = add(holder.pos, scale(toGoal, 2.5));
      p.intent = { x: stand.x, y: stand.y, sprint: dist(p.pos, holder.pos) > 9, kind: 'press' };
      continue;
    }
    // A defender may also mark the nearest opposing attacker in our third.
    let target = offBallTarget(p, local);
    if (p.role === 'CB' || p.role === 'LB' || p.role === 'RB') {
      const threat = threatsInOurThird(team, opponents);
      const mine = threat.find((t) => t.marker === p);
      if (mine) {
        const stand = add(mine.player.pos, scale(norm(sub(team.goal, mine.player.pos)), 2.1));
        target = { x: lerp(target.x, stand.x, 0.7), y: lerp(target.y, stand.y, 0.7) };
      }
    }
    const d = dist(p.pos, target);
    p.intent = { x: target.x, y: target.y, sprint: d > 18 && p.stamina > 0.3, kind: 'shape' };
  }
}

// Rank opposing attackers in our defensive third and hand each to a defender by proximity.
export function threatsInOurThird(team, opponents) {
  const thirdStart = team.id === 'home' ? 0 : PITCH.length * 0.62;
  const thirdEnd = team.id === 'home' ? PITCH.length * 0.38 : PITCH.length;
  const inThird = opponents.filter((o) => !o.isKeeper && o.pos.x >= thirdStart && o.pos.x <= thirdEnd);
  const defenders = team.players.filter((p) => p.role === 'CB' || p.role === 'LB' || p.role === 'RB');
  const out = [];
  for (const o of inThird) {
    let best = null;
    let bestD = Infinity;
    for (const d of defenders) {
      const dd = dist(d.pos, o.pos);
      if (dd < bestD) { bestD = dd; best = d; }
    }
    if (best) out.push({ player: o, marker: best, d: bestD });
  }
  return out;
}

// Drive a player toward their intent, or hold position with a little jostle.
export function followIntent(p, dt, movePlayer) {
  if (!p.intent) return;
  const to = sub(p.intent, p.pos);
  const d = len(to);
  if (d < 1.1) {
    movePlayer(p, { x: 0, y: 0 }, false, dt);
    return;
  }
  movePlayer(p, norm(to), Boolean(p.intent.sprint), dt);
}
