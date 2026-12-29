import {createIncidentMemory,restoreIncidentMemory} from './incident-memory.mjs';
import {contracts,fixture} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';
import {writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const c=contracts.temperature,memory=createIncidentMemory(2);
const run=(m,fault)=>runDiagnosticAgent(c,x=>fixture(c,fault,x),{memory:m});
const first=run(memory,'missing offset'),repeat=run(memory,'missing offset'),noMemory=runDiagnosticAgent(contracts.temperature,x=>fixture(contracts.temperature,'missing offset',x));
assert.ok(repeat.agent.memoryHit);assert.ok(repeat.agent.events.findIndex(x=>x.state==='memory_hit')<repeat.agent.events.findIndex(x=>x.state==='preflight'));
const serialized=JSON.stringify(memory.snapshot());
const child=spawnSync(process.execPath,[fileURLToPath(new URL('./memory-resume.mjs',import.meta.url))],
 {input:serialized,encoding:'utf8',timeout:5000,maxBuffer:65536});
assert.equal(child.status,0,child.stderr);
const processResume=JSON.parse(child.stdout);
assert.equal(processResume.incident.occurrences,3);
const restored=restoreIncidentMemory(JSON.parse(serialized));
const afterRestart=run(restored,'missing offset');
const different=run(restored,'wrong scale');
const third=run(restored,'nonlinear unknown');
const afterEviction=run(restored,'missing offset');
const damaged=JSON.parse(serialized);damaged.entries[0][1].count++;
let corruptionRejected=false;
try{restoreIncidentMemory(damaged);}catch{corruptionRejected=true;}
assert.equal(first.agent.incident.occurrences,1);
assert.equal(repeat.agent.incident.occurrences,2);
assert.equal(afterRestart.agent.incident.occurrences,3);
assert.equal(afterEviction.agent.prior,null);
assert.ok(corruptionRejected);
const result={scope:'Local synthetic incident patterns. Snapshot checksum detects accidental corruption and is not authentication.',
 occurrences:[first,repeat,afterRestart].map(r=>r.agent.incident.occurrences),
 memory:{hit:!!repeat.agent.memoryHit,seenBefore:`prior counterexample at ${repeat.agent.memoryHit?.input}`,withoutMemoryQueries:noMemory.agent.queries,withMemoryQueries:repeat.agent.queries,probesSaved:Math.max(0,noMemory.agent.queries-repeat.agent.queries),measuredDelta:noMemory.agent.queries-repeat.agent.queries},
 distinctPatterns:[different,third].map(r=>r.agent.incident?.occurrences??null),
 afterEviction:afterEviction.agent.incident?.occurrences??null,corruptionRejected,
 processResume,
 decisionPreserved:first.agent.state===repeat.agent.state&&repeat.agent.state===afterRestart.agent.state};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./MEMORY-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
