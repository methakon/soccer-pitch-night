import { createMatch, kickOff, updateMatch, PHASE } from '../game/src/match.js';
const m = createMatch({ audio: null }); m.autoPlay = true; kickOff(m, 'home');
const samples=[];
for (let i=0;i<60*200 && m.phase!==PHASE.FULL;i++) {
  updateMatch(m,1/60,null,{w:1280,h:720});
  if (i%1800===0) samples.push(`${Math.round(m.clock/60)}' ${m.phase} ${m.teams.home.score}-${m.teams.away.score}`);
}
const onPitch = m.teams.home.players.filter(p=>p.pos.x>-3&&p.pos.x<108&&p.pos.y>-3&&p.pos.y<71).length;
console.log(samples.join(' | '));
console.log('final', m.phase, m.teams.home.score+'-'+m.teams.away.score, 'homeOnPitch', onPitch+'/8');
console.log('home positions at end:', m.teams.home.players.map(p=>p.id.replace('home-','')+'@'+p.pos.x.toFixed(0)+','+p.pos.y.toFixed(0)).join(' '));
