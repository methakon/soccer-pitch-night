// Headless simulation harness: runs the match logic with no DOM to check that goals, restarts and
// the final whistle actually happen, and to report tempo. Run: node tools/simcheck.mjs [seconds]
import { createMatch, kickOff, updateMatch, PHASE, allPlayers } from '../game/src/match.js';

const targetSeconds = Number(process.argv[2] ?? 200);
const match = createMatch({ audio: null });
match.autoPlay = true;
kickOff(match, 'home');

const STEP = 1 / 60;
let step = 0;
let goals = [];
let prevPhase = match.phase;
let prevScore = [0, 0];
let restarts = {};
let possession = { home: 0, away: 0, none: 0 };

const maxSteps = Math.ceil(targetSeconds / STEP);
for (let i = 0; i < maxSteps; i++) {
  const holder = match.ball.owner;
  possession[holder ? holder.team : 'none']++;
  if (match.phase === PHASE.FULL) break;
  updateMatch(match, STEP, null, { w: 1280, h: 720 });
  step++;
  const score = [match.teams.home.score, match.teams.away.score];
  if (score[0] !== prevScore[0] || score[1] !== prevScore[1]) {
    goals.push({ at: (i * STEP).toFixed(1) + 's', clock: match.clock / 60 | 0, score: score.join('-'), team: match.goalInfo?.team });
  }
  prevScore = score;
  if (match.restart && match.phase === PHASE.RESTART) restarts[match.restart.type] = (restarts[match.restart.type] ?? 0) + 1;
  prevPhase = match.phase;
}

const total = possession.home + possession.away + possession.none;
console.log('sim seconds simulated:', (step * STEP).toFixed(1));
console.log('phase:', match.phase);
console.log('clock:', (match.clock / 60).toFixed(1), 'min');
console.log('score:', match.teams.home.score, '-', match.teams.away.score);
console.log('shots:', match.stats.shotsHome, 'home /', match.stats.shotsAway, 'away');
console.log('saves:', match.stats.savesHome, 'home /', match.stats.savesAway, 'away');
console.log('possession %:', {
  home: (100 * possession.home / total).toFixed(0),
  away: (100 * possession.away / total).toFixed(0),
  loose: (100 * possession.none / total).toFixed(0),
});
console.log('restarts seen:', restarts);
console.log('goals:', goals);
const positions = allPlayers(match).map((p) => `${p.id}(${p.pos.x.toFixed(0)},${p.pos.y.toFixed(0)})`);
console.log('final positions:', positions.join(' '));
