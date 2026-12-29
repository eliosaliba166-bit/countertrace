import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {investigateTwoColumnChallenged} from './two-column-investigator.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url));
const report=JSON.parse(read('DEFAULT-DBT-TWO-COLUMN.json'));
for(const [name,hash] of Object.entries(report.sourceSha256))
 assert.equal(createHash('sha256').update(read(name)).digest('hex'),hash);
for(const row of report.rows){
 const trace=row.probeTrace,lookup=new Map(trace.map(o=>[o.amount+','+o.discount,o.output]));
 const replay=investigateTwoColumnChallenged((a,d)=>{
  const key=a+','+d;assert.ok(lookup.has(key));return lookup.get(key);
 },{budget:8});
 assert.deepEqual(replay.observations,trace);
 assert.equal(replay.state,row.probeState);
 assert.equal(replay.compatible[0]??null,row.candidate);
 assert.equal(trace.some(o=>o.output!==Math.floor(o.amount*(10000-o.discount)/10000)),row.probeDetected);
 assert.equal(row.genericTests.length,2);
 assert.deepEqual(row.genericTests.map(t=>t.name).sort(),['not_null','unique']);
 assert.equal(row.genericDetected,row.genericTests.some(t=>t.status!=='pass'));
 if(row.fault){const [a,d,y,expected]=row.firstWitness;assert.equal(expected,Math.floor(a*(10000-d)/10000));assert.notEqual(y,expected);}
 else assert.equal(row.materializedViolations,0);
}
console.log(JSON.stringify({cases:report.rows.length,faults:report.rows.filter(r=>r.fault).length,
 genericDetected:report.rows.filter(r=>r.fault&&r.genericDetected).length,
 probeDetected:report.rows.filter(r=>r.fault&&r.probeDetected).length}));
