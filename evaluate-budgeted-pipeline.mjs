import {inspectBudgetedPipeline,inspectFullPipeline} from './budgeted-pipeline.mjs';
import {writeFile} from 'node:fs/promises';
let seed=81273;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
const initialSeed=seed,counts={};
for(const kind of ['clean','affine sparse','edge sparse','midpoint sparse','dense']){
 const s={cases:100,fullCalls:0,budgetedCalls:0,fullFlagged:0,budgetedFlagged:0,
  fullOnly:0,budgetOnly:0,partialAtCap:0,cappedUntested:0};
 for(let i=0;i<s.cases;i++){
  const n=4+Math.floor(random()*9),faults=new Set();
  if(kind==='dense')for(let j=0;j<n;j++)faults.add(j);
  else if(kind!=='clean')while(faults.size<2)faults.add(Math.floor(random()*n));
  const stages=Array.from({length:n},(_,j)=>{
   const offset=1+Math.floor(random()*5);
   return {name:'stage-'+j,scale:1,offset:0,transform:x=>{
    if(!faults.has(j))return x;
    if(kind==='edge sparse')return x===-10?x+offset:x;
    if(kind==='midpoint sparse')return x===5?x+offset:x;
    return x+offset;
   }};
  });
  const full=inspectFullPipeline(stages,{min:-10,max:20});
  const active=inspectBudgetedPipeline(stages,{min:-10,max:20,maxCalls:40});
  const capped=inspectBudgetedPipeline(stages,{min:-10,max:20,maxCalls:8});
  const a=new Set(active.observedViolations),b=new Set(full.flagged);
  s.fullCalls+=full.calls;s.budgetedCalls+=active.calls;s.fullFlagged+=b.size;s.budgetedFlagged+=a.size;
  s.fullOnly+=[...b].filter(x=>!a.has(x)).length;s.budgetOnly+=[...a].filter(x=>!b.has(x)).length;
  if(capped.results.some(r=>r.state==='violation partial'))s.partialAtCap++;
  s.cappedUntested+=capped.results.filter(r=>r.state==='untested').length;
 }
 counts[kind]=s;
}
const evidence={scope:'Synthetic declared-stage probes on deterministic callbacks. Full and budgeted methods inspect the same three possible inputs. The budgeted method screens both endpoints and investigates observed failures at the midpoint. Midpoint-only faults can be missed. The cap-eight run reports partial coverage.',seed:initialSeed,counts};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./BUDGETED-PIPELINE-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
