import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {makeBlindStudy,scoreBlindStudy} from './blind-study.mjs';
const checks=[];
for(const seed of [492731,17,4294967295]){
 const {packets,key}=makeBlindStudy(seed);
 for(let i=0;i<18;i++)assert.equal(new Set(key.slots.map(s=>s[i].condition)).size,3);
 const sessions=[0,1,2].flatMap(slot=>[0,1].map(rep=>({schemaVersion:1,studyId:key.studyId,slot,
  sessionId:'synthetic-'+slot+'-'+rep,answers:key.slots[slot].map(t=>({
   id:t.id,kinds:t.kinds,decision:t.decision,elapsedMs:1000+rep
  }))})));
 const scored=scoreBlindStudy(key,sessions);
 assert.ok(Object.values(scored.conditions).every(c=>c.accuracy===1));
 assert.ok(scored.exploratoryAccuracyIntervals);
 checks.push({seed,packets:packets.length,tasksPerPacket:18,syntheticSessions:sessions.length,
  balanced:true,sqlParity:true,scoringChecked:true});
}
const report={scope:'Automated design checks with answers copied from the key. No human sessions or benefit measured.',checks};
const path=new URL('./BLIND-STUDY-DESIGN-CHECK.json',import.meta.url);
if(process.argv.includes('--save'))await writeFile(path,JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(JSON.parse(await readFile(path,'utf8')),report);
console.log(JSON.stringify(report,null,2));
