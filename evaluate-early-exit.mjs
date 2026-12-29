import {inspectEarlyExitPipeline,inspectFullPipeline} from './budgeted-pipeline.mjs';
import {writeFile} from 'node:fs/promises';
let seed=412849;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
const initialSeed=seed,counts={};
for(const kind of ['clean','endpoint','midpoint','mixed','dense','outside probes']){
 const result={cases:250,fullCalls:0,earlyCalls:0,fullFlagged:0,earlyFlagged:0,
  mismatches:0,cappedPartialStages:0};
 for(let k=0;k<result.cases;k++){
  const n=4+Math.floor(random()*9),stages=Array.from({length:n},(_,i)=>{
   const faulty=kind==='dense'||(kind!=='clean'&&random()<0.35);
   const point=kind==='endpoint'?-10:kind==='midpoint'?5:
    kind==='outside probes'?7:([-10,20,5][Math.floor(random()*3)]);
   return {name:'stage-'+i,scale:1,offset:0,transform:x=>faulty&&x===point?x+1:x};
  });
  const full=inspectFullPipeline(stages,{min:-10,max:20});
  const early=inspectEarlyExitPipeline(stages,{min:-10,max:20,maxCalls:36});
  const capped=inspectEarlyExitPipeline(stages,{min:-10,max:20,maxCalls:8});
  result.fullCalls+=full.calls;result.earlyCalls+=early.calls;
  result.fullFlagged+=full.flagged.length;result.earlyFlagged+=early.observedViolations.length;
  if(JSON.stringify(full.flagged)!==JSON.stringify(early.observedViolations))result.mismatches++;
  result.cappedPartialStages+=capped.results.filter(r=>['partial','untested'].includes(r.state)).length;
 }
 counts[kind]=result;
}
const evidence={scope:'Deterministic synthetic stages and the same three declared probes. Early exit stops after a violation. Agreement with this baseline does not cover other inputs, nondeterministic tools or capped runs.',seed:initialSeed,counts};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./EARLY-EXIT-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
if(Object.values(counts).some(c=>c.mismatches))process.exitCode=1;
