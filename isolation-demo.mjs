import {performance} from 'node:perf_hooks';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {contracts} from './core.mjs';
import {runIsolatedDiagnostic} from './isolation.mjs';
const results=[];
for(const tool of ['correct','missing offset','throw','nonfinite','hang','correct']){
 const start=performance.now();
 const r=await runIsolatedDiagnostic(contracts.temperature,tool,{timeoutMs:100});
 results.push({tool,worker:r.state,started:r.started,agent:r.result?.agent.state??null,
  elapsedMs:Math.round(performance.now()-start)});
}
assert.equal(results[0].agent,'complete');
assert.equal(results[2].agent,'abstain');
assert.equal(results[3].agent,'abstain');
assert.equal(results[4].worker,'timeout');
assert.equal(results[5].agent,'complete');
const evidence={scope:'One local run of fixed worker fixtures. Elapsed time includes startup and termination and is not a production latency benchmark.',
 executionDeadlineMs:100,concurrencyLimit:2,results};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./ISOLATION-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
