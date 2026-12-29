import {auditBatchRuns} from './batch.mjs';
import {writeFile} from 'node:fs/promises';
let seed=63719;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
const oldClose=(a,b)=>Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
const counts={};
for(const kind of ['large','tiny']){
 const stats={cases:1000,oldMissed:0,newMissed:0,cleanRejected:0};
 for(let i=0;i<stats.cases;i++){
  const scale=kind==='large'?1e10+random()*1e12:1e-14+random()*1e-10;
  const target=scale,observed=target*(kind==='large'?1+1e-10:0.9);
  if(oldClose(observed,target))stats.oldMissed++;
  const runs=[{inputs:[1,2],outputs:[observed,2*scale]},{inputs:[1],outputs:[target]}];
  const fault=auditBatchRuns(runs,{scale});
  if(!fault.violations.length)stats.newMissed++;
  const clean=auditBatchRuns([{inputs:[1,2],outputs:[target,2*scale]},
   {inputs:[1],outputs:[target]}],{scale});
  if(clean.violations.length)stats.cleanRejected++;
 }
 counts[kind]=stats;
}
const evidence={scope:'Synthetic pointwise errors on large and tiny scales. The old comparator is reconstructed. No production error rates are inferred.',seed:63719,counts};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./BATCH-TOLERANCE-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
