import {writeFile} from 'node:fs/promises';
import {minimizeBatchWitness} from './batch.mjs';
// Ground truth is the generator's known trigger set. This is synthetic.
let seed=73191;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const rows=[];
for(let trial=0;trial<100;trial++){
 const inputs=Array.from({length:6+Math.floor(random()*7)},(_,i)=>i+1);
 for(let i=inputs.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[inputs[i],inputs[j]]=[inputs[j],inputs[i]];}
 const target=inputs[0],required=inputs.slice(1,1+1+Math.floor(random()*3));
 const transform=xs=>xs.map(x=>x===target&&required.every(v=>xs.includes(v))?x+100:x);
 const result=minimizeBatchWitness(transform,inputs,{maxCalls:128});
 const greedy=minimizeBatchWitness(transform,inputs,{maxCalls:128,strategy:'greedy'});
 const w=result.witness;
 const valid=!!w&&transform(w.inputs)[w.targetIndex]!==transform([w.target])[0];
 const minimal=valid&&w.inputs.every((_,i)=>{
  if(i===w.targetIndex)return true;
  const reduced=w.inputs.filter((_,j)=>j!==i);
  return transform(reduced)[reduced.indexOf(w.target)]===transform([w.target])[0];
 });
 rows.push({original:inputs.length,reduced:w?.inputs.length??0,minimum:required.length+1,
  calls:result.calls,greedyCalls:greedy.calls,greedyValid:!!greedy.witness,
  valid,minimal,exact:!!w&&w.inputs.length===required.length+1});
}
const sum=key=>rows.reduce((s,r)=>s+Number(r[key]),0);
const result={scope:'Synthetic unique-input trigger rules. No production latency or general minimality guarantee.',
 seed:73191,cases:rows.length,valid:sum('valid'),singleDeletionMinimal:sum('minimal'),
 exactKnownMinimum:sum('exact'),originalInputs:sum('original'),reducedInputs:sum('reduced'),
 toolCalls:sum('calls'),greedyCalls:sum('greedyCalls'),greedyValid:sum('greedyValid'),
 note:'Default uses chunk deletion followed by single deletions. Validation calls are excluded. Arbitrary transforms can have multiple local minima.'};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./WITNESS-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
