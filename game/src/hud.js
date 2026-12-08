// The HUD: a broadcast scoreboard with both clubs, the score in large digits and a counting clock,
// a lower-third showing the controlled player's stamina and shot power, and the full-time panel.
// Drawn at a fixed logical size with big type so it survives being shrunk into a contact sheet.
import { MATCH, PITCH } from './config.js';
import { clockText, matchStatus, PHASE } from './match.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export function drawHud(g, layout, match, cp, time) {
  const W = layout.W;
  const H = layout.H;
  drawScoreboard(g, W, match, time);
  drawControlBar(g, layout, match, cp);
  if (match.phase === PHASE.GOAL) drawGoalBanner(g, W, H, match);
  if (match.phase === PHASE.HALF) drawCentreBanner(g, W, H, ['HALF TIME', 'THE TEAMS TURN AROUND'], '#ffd166');
  if (match.phase === PHASE.FULL) drawFullTime(g, W, H, match);
  if (match.phase === PHASE.KICKOFF) drawKickoffHint(g, W, H, match);
  drawEventTicker(g, layout, match);
}

function drawScoreboard(g, W, match, time) {
  const boardW = Math.min(520, W * 0.46);
  const boardH = 74;
  const x = (W - boardW) / 2;
  const y = 14;

  g.save();
  // Panel, with a thin teal rule under it.
  const grad = g.createLinearGradient(x, y, x, y + boardH);
  grad.addColorStop(0, 'rgba(6,16,26,0.94)');
  grad.addColorStop(1, 'rgba(3,10,17,0.94)');
  roundRect(g, x, y, boardW, boardH, 8);
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = 'rgba(120,220,235,0.35)';
  g.lineWidth = 1.2;
  g.stroke();
  g.fillStyle = '#2ee6cf';
  g.fillRect(x + 10, y + boardH - 3, boardW - 20, 2);

  const midX = x + boardW / 2;
  const centreY = y + boardH / 2 - 2;

  // Club names and colour chips.
  g.font = `800 17px ${FONT}`;
  g.textBaseline = 'middle';
  g.textAlign = 'right';
  g.fillStyle = '#eafffb';
  g.fillText(match.teams.home.name, midX - 74, centreY - 2);
  g.textAlign = 'left';
  g.fillText(match.teams.away.name, midX + 74, centreY - 2);

  for (const [team, sx] of [[match.teams.home, midX - 74], [match.teams.away, midX + 74]]) {
    const cx = team.id === 'home' ? sx + 10 : sx - 10;
    g.fillStyle = team.kit.shirt;
    g.beginPath();
    g.arc(cx, centreY - 2, 5.5, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)';
    g.lineWidth = 1;
    g.stroke();
  }

  // The score in big digits.
  g.textAlign = 'center';
  g.font = `900 40px ${FONT}`;
  g.fillStyle = '#ffffff';
  g.shadowColor = 'rgba(46,230,207,0.65)';
  g.shadowBlur = 10;
  g.fillText(`${match.teams.home.score}  -  ${match.teams.away.score}`, midX, centreY + 2);
  g.shadowBlur = 0;

  // Clock: its own dark pill, very high contrast.
  const cw = 104;
  const ch = 24;
  const cx2 = midX - cw / 2;
  const cy2 = y + boardH - 26;
  roundRect(g, cx2, cy2, cw, ch, 5);
  g.fillStyle = '#02070c';
  g.fill();
  g.strokeStyle = 'rgba(46,230,207,0.55)';
  g.stroke();
  g.fillStyle = '#eafff8';
  g.font = `700 16px ${FONT}`;
  g.fillText(`${clockText(match)}`, midX - 12, cy2 + ch / 2 + 1);
  // Half indicator.
  g.font = `700 10px ${FONT}`;
  g.fillStyle = 'rgba(160,240,230,0.8)';
  g.fillText(match.phase === PHASE.HALF ? 'HT' : match.half === 1 ? '1ST' : '2ND', midX + 33, cy2 + ch / 2 + 1);

  // Status chip top-left of the board.
  const status = matchStatus(match);
  g.font = `800 10px ${FONT}`;
  const tw = g.measureText(status).width + 16;
  roundRect(g, x + 10, y + 9, tw, 16, 3);
  g.fillStyle = match.phase === PHASE.FULL ? 'rgba(255,209,102,0.9)' : 'rgba(46,230,207,0.16)';
  g.fill();
  g.fillStyle = match.phase === PHASE.FULL ? '#231a03' : '#9df7e6';
  g.textAlign = 'left';
  g.fillText(status, x + 18, y + 17.5);
  g.restore();
}

// Lower left: control hints, stamina, and the shot meter. Lower right: match stats.
function drawControlBar(g, layout, match, cp) {
  const W = layout.W;
  const H = layout.H;
  const bw = 250;
  const bh = 86;
  const x = 16;
  const y = H - bh - 16;
  g.save();
  roundRect(g, x, y, bw, bh, 7);
  g.fillStyle = 'rgba(5,13,21,0.86)';
  g.fill();
  g.strokeStyle = 'rgba(120,220,235,0.22)';
  g.lineWidth = 1;
  g.stroke();

  if (cp) {
    g.fillStyle = cp.team === 'home' ? match.teams.home.kit.shirt : match.teams.away.kit.shirt;
    g.beginPath();
    g.arc(x + 22, y + 22, 9, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = '#061018';
    g.font = `800 10px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(cp.number), x + 22, y + 22);
    g.textAlign = 'left';
    g.fillStyle = '#eafffb';
    g.font = `800 14px ${FONT}`;
    g.fillText(cp.isKeeper ? 'KEEPER' : roleName(cp.role), x + 38, y + 18);
    g.font = `600 10px ${FONT}`;
    g.fillStyle = 'rgba(170,230,230,0.85)';
    g.fillText('UNDER YOUR CONTROL', x + 38, y + 32);
  }

  // Stamina bar.
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.fillRect(x + 14, y + 46, bw - 28, 6);
  g.fillStyle = cp && cp.stamina > 0.35 ? '#4ff0c0' : '#ff8b6b';
  g.fillRect(x + 14, y + 46, (bw - 28) * (cp ? cp.stamina : 1), 6);
  g.font = `700 9px ${FONT}`;
  g.fillStyle = 'rgba(200,245,240,0.8)';
  g.fillText('STAMINA', x + 14, y + 42);

  // Shot power bar, only while charging, with a big number.
  const charge = match.shotMeter;
  if (charge > 0.01) {
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillRect(x + 14, y + 66, bw - 92, 8);
    const c = charge > 0.75 ? '#ff8b5e' : charge > 0.4 ? '#ffd166' : '#7ff7d5';
    g.fillStyle = c;
    g.fillRect(x + 14, y + 66, (bw - 92) * charge, 8);
    g.fillStyle = c;
    g.font = `900 16px ${FONT}`;
    g.textAlign = 'right';
    g.fillText(`${Math.round(charge * 100)}%`, x + bw - 14, y + 72);
    g.textAlign = 'left';
    g.font = `700 9px ${FONT}`;
    g.fillStyle = 'rgba(200,245,240,0.8)';
    g.fillText('POWER', x + 14, y + 62);
  } else {
    g.font = `700 9.5px ${FONT}`;
    g.fillStyle = 'rgba(190,235,235,0.7)';
    g.fillText('HOLD LEFT MOUSE / SPACE TO CHARGE A SHOT   ·   E TO PASS   ·   SHIFT TO SPRINT', x + 14, y + 70);
  }
  g.restore();
}

function roleName(role) {
  return ({ GK: 'GOALKEEPER', LB: 'LEFT BACK', CB: 'CENTRE BACK', RB: 'RIGHT BACK', LM: 'LEFT MID', CM: 'CENTRE MID', RM: 'RIGHT MID', ST: 'STRIKER' })[role] ?? role;
}

// The goal banner: huge, high contrast, held for the whole celebration.
function drawGoalBanner(g, W, H, match) {
  const info = match.goalInfo;
  if (!info) return;
  const team = match.teams[info.team];
  g.save();
  const vg = g.createLinearGradient(0, H * 0.28, 0, H * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.5, 'rgba(0,0,0,0.55)');
  vg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = vg;
  g.fillRect(0, H * 0.28, W, H * 0.34);

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(Math.min(96, W * 0.09))}px ${FONT}`;
  g.fillStyle = '#ffffff';
  g.shadowColor = team.kit.shirt;
  g.shadowBlur = 28;
  g.fillText('GOAL!', W / 2, H * 0.4);
  g.shadowBlur = 0;
  g.font = `800 ${Math.round(Math.min(30, W * 0.026))}px ${FONT}`;
  g.fillStyle = team.kit.shirt;
  g.fillText(`${team.name}  —  ${match.teams.home.score} : ${match.teams.away.score}`, W / 2, H * 0.47);
  g.font = `700 ${Math.round(Math.min(16, W * 0.014))}px ${FONT}`;
  g.fillStyle = 'rgba(230,255,250,0.85)';
  g.fillText(`SCORED IN THE ${info.minute}' MINUTE`, W / 2, H * 0.515);
  g.restore();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

function drawCentreBanner(g, W, H, lines, colour) {
  g.save();
  g.fillStyle = 'rgba(2,8,14,0.62)';
  g.fillRect(0, H * 0.36, W, H * 0.27);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(Math.min(60, W * 0.055))}px ${FONT}`;
  g.fillStyle = colour;
  g.fillText(lines[0], W / 2, H * 0.45);
  g.font = `700 ${Math.round(Math.min(18, W * 0.016))}px ${FONT}`;
  g.fillStyle = 'rgba(235,255,250,0.9)';
  g.fillText(lines[1], W / 2, H * 0.51);
  g.restore();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

// The result panel, held forever once the whistle goes.
function drawFullTime(g, W, H, match) {
  const home = match.teams.home;
  const away = match.teams.away;
  const pw = Math.min(620, W * 0.62);
  const ph = 236;
  const x = (W - pw) / 2;
  const y = (H - ph) / 2;

  g.save();
  g.fillStyle = 'rgba(2,6,10,0.55)';
  g.fillRect(0, 0, W, H);

  roundRect(g, x, y, pw, ph, 12);
  const grad = g.createLinearGradient(x, y, x, y + ph);
  grad.addColorStop(0, 'rgba(10,24,34,0.98)');
  grad.addColorStop(1, 'rgba(4,12,18,0.98)');
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = 'rgba(46,230,207,0.55)';
  g.lineWidth = 2;
  g.stroke();

  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(pw * 0.075)}px ${FONT}`;
  g.fillStyle = '#ffd166';
  g.fillText('FULL TIME', W / 2, y + 46);

  // The final score, huge.
  g.font = `900 ${Math.round(pw * 0.13)}px ${FONT}`;
  g.fillStyle = '#ffffff';
  g.fillText(`${home.score}  -  ${away.score}`, W / 2, y + 108);

  g.font = `800 ${Math.round(pw * 0.036)}px ${FONT}`;
  g.fillStyle = home.kit.shirt;
  g.textAlign = 'right';
  g.fillText(home.name, W / 2 - pw * 0.16, y + 152);
  g.fillStyle = away.kit.shirt;
  g.textAlign = 'left';
  g.fillText(away.name, W / 2 + pw * 0.16, y + 152);

  let verdict;
  if (home.score > away.score) verdict = `${home.name} WIN`;
  else if (away.score > home.score) verdict = `${away.name} WIN`;
  else verdict = 'A DRAW — HONOURS EVEN';
  g.textAlign = 'center';
  g.font = `700 ${Math.round(pw * 0.032)}px ${FONT}`;
  g.fillStyle = 'rgba(230,255,252,0.92)';
  g.fillText(verdict, W / 2, y + 186);
  g.font = `600 ${Math.round(pw * 0.024)}px ${FONT}`;
  g.fillStyle = 'rgba(160,225,225,0.75)';
  g.fillText('PRESS R TO PLAY AGAIN', W / 2, y + 212);
  g.restore();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

function drawKickoffHint(g, W, H, match) {
  const p = match.phaseTimer <= 0 ? 1 : 1;
  g.save();
  g.globalAlpha = 0.9 * p;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(Math.min(44, W * 0.038))}px ${FONT}`;
  g.fillStyle = 'rgba(235,255,252,0.95)';
  g.fillText('KICK OFF', W / 2, H * 0.62);
  g.restore();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

// A small strip of the last notable event under the scoreboard.
function drawEventTicker(g, layout, match) {
  const W = layout.W;
  const status = matchStatus(match);
  const ev = match.lastEvent;
  if (!ev) return;
  let text = null;
  if (ev.kind === 'goal') text = `GOAL — ${match.teams[ev.team].name} (${ev.minute}')`;
  else if (ev.kind === 'save') text = `SAVE BY ${match.teams[ev.team].name}`;
  else if (ev.kind === 'woodwork') text = 'OFF THE WOODWORK';
  else if (ev.kind === 'shot') text = `SHOT — ${match.teams.home.name} #${ev.by}`;
  if (!text) return;
  g.save();
  g.font = `700 11px ${FONT}`;
  const tw = g.measureText(text).width + 22;
  const x = (W - tw) / 2;
  const y = 96;
  roundRect(g, x, y, tw, 20, 4);
  g.fillStyle = 'rgba(5,14,22,0.78)';
  g.fill();
  g.fillStyle = 'rgba(190,245,240,0.9)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, y + 10.5);
  g.restore();
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}
