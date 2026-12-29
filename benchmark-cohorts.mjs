import {auditCohorts} from './cohort-audit.mjs';
import {numericallyClose} from './core.mjs';
import {performance} from 'node:perf_hooks';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const rows=Array.from({length:10000},(_,i)=>{
 const group=i%500,input=Math.floor(i/500),want=1.25*input+2,kind=group%5;
 const output=kind===0?want:kind===1?want+3:kind===2?want+.5*input:
  kind===3?want+.1*input*input:5;
 return {group:'group-'+group,input,output};
});
const contract={scale:1.25,offset:2};
const baseline=()=>rows.reduce((n,r)=>n+Number(!numericallyClose(r.output,1.25*r.input+2,Math.max(2,1.25*r.input+2))),0);
const full=()=>auditCohorts(rows,contract);
const expectedViolations=7800;
assert.equal(baseline(),expectedViolations);
const verify=full();
assert.equal(verify.global.violations,expectedViolations);
const states=Object.fromEntries(['review','abstain','not needed'].map(s=>[s,verify.groups.filter(g=>g.repairPreview.state===s).length]));
function measure(fn){
 for(let i=0;i<2;i++)fn();
 const ms=[];
 for(let i=0;i<10;i++){const start=performance.now();fn();ms.push(performance.now()-start);}
 ms.sort((a,b)=>a-b);
 return {medianMs:(ms[4]+ms[5])/2,p95NearestRankMs:ms[9],samplesMs:ms};
}
const result={scope:'Local synthetic 10,000-row benchmark. The baseline only counts violations. The full audit also groups rows and fits guarded previews. Timings include allocations and vary by machine.',
 rows:rows.length,groups:verify.groups.length,violations:verify.global.violations,previewStates:states,
 baseline:measure(baseline),groupAudit:measure(full),repetitions:10};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./COHORT-PERFORMANCE.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
