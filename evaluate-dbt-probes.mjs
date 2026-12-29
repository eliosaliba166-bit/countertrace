import {planDbtProbe} from './dbt-probe-plan.mjs';
import {writeFile} from 'node:fs/promises';
let state=381729;
const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
const groups=[];
for(const noise of [0,.15]){
 const n={noise,cases:0,recommendations:0,plannerRemaining:0,alphabeticalRemaining:0,
  plannerRootExcluded:0,alphabeticalRootExcluded:0};
 for(let i=0;i<500;i++){
  const ids=['model.a','model.b','model.c','model.d'],root=ids[Math.floor(random()*4)];
  const nodes=Object.fromEntries(ids.map(id=>[id,{resource_type:'model'}]));
  nodes['test.observed']={resource_type:'test',depends_on:{nodes:ids}};
  const subsets=[];
  for(let j=0;j<5;j++){
   const mask=1+Math.floor(random()*14),deps=ids.filter((_,k)=>mask&(1<<k));
   const id='test.next_'+j;nodes[id]={resource_type:'test',depends_on:{nodes:deps}};subsets.push({id,deps});
  }
  const plan=planDbtProbe({metadata:{invocation_id:'sim'},nodes},
   {metadata:{invocation_id:'sim'},results:[{unique_id:'test.observed',status:'fail'}]});
  n.cases++;if(!plan.recommendation)continue;n.recommendations++;
  const chosen=plan.recommendation,baseline=subsets[0];
  // The same random flip is applied to both strategies for a paired comparison.
  const flip=random()<noise;
  const evaluate=deps=>{
   const observed=deps.includes(root)!==flip;
   const remaining=ids.filter(id=>deps.includes(id)===observed);
   return {size:remaining.length,excluded:!remaining.includes(root)};
  };
  const a=evaluate(chosen.predictedFail),b=evaluate(baseline.deps);
  n.plannerRemaining+=a.size;n.alphabeticalRemaining+=b.size;
  n.plannerRootExcluded+=Number(a.excluded);n.alphabeticalRootExcluded+=Number(b.excluded);
 }
 groups.push(n);
}
const report={scope:'Synthetic four-candidate test partitions. The planner minimizes worst-case remaining candidates under full propagation. Noise flips observed test outcomes. This tests search efficiency under assumptions, not actual dbt causality or AI advantage.',seed:381729,groups};
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./DBT-PROBE-EVALUATION.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
