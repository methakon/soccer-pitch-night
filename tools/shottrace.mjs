// Shot-quality diagnostic: run several matches and tally where shots end up (goal, saved, wide, over).
// Run: node tools/shottrace.mjs [matches]
import { createMatch, kickOff, updateMatch, PHASE } from '../game/src/match.js';

const runs = Number(process.argv[2] ?? 4);
const total = { goals: 0, shotsHome: 0, shotsAway: 0, restarts: {}, woodwork: 0, saves: 0 };
const scores = [];

for (let r = 0; r < runs; r++) {
  const m = createMatch({ audio: null });
  m.autoPlay = true;
  kickOff(m, 'home');
  let prevPhase = m.phase;
  for (let i = 0; i < 60 * 175; i++) {
    updateMatch(m, 1 / 60, null, { w: 1280, h: 720 });
    if (m.phase === PHASE.RESTART && prevPhase !== PHASE.RESTART && m.restart) {
      total.restarts[m.restart.type] = (total.restarts[m.restart.type] ?? 0) + 1;
    }
    if (m.lastEvent?.kind === 'woodwork' && prevPhase !== m.phase) total.woodwork++;
    prevPhase = m.phase;
    if (m.phase === PHASE.FULL) break;
  }
  total.goals += m.teams.home.score + m.teams.away.score;
  total.shotsHome += m.stats.shotsHome;
  total.shotsAway += m.stats.shotsAway;
  total.saves += m.stats.savesHome + m.stats.savesAway;
  scores.push(`${m.teams.home.score}-${m.teams.away.score}`);
}
console.log('scores:', scores.join(' '));
console.log('per match avg goals:', (total.goals / runs).toFixed(2), 'shots:', ((total.shotsHome + total.shotsAway) / runs).toFixed(1));
console.log('restarts per match:', Object.fromEntries(Object.entries(total.restarts).map(([k, v]) => [k, (v / runs).toFixed(1)])));
console.log('woodwork:', total.woodwork, 'saves:', total.saves);
