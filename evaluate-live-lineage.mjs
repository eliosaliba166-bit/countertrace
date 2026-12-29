import {verifyLineageLive} from './verify-lineage-live.mjs';
import {assessLineage} from './lineage-agent.mjs';
import {readFile,writeFile} from 'node:fs/promises';
let seed=871932;const initial=seed;
const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
const counts={};
for(const width of [0,.1,.5,.9]){
 const count={cases:250,recordedReview:0,smallReview:0,largeReview:0,
  smallCalls:0,largeCalls:0,smallMissedFaults:0,largeMissedFaults:0,smallFalseAbstain:0,largeFalseAbstain:0};
 for(let n=0;n<count.cases;n++){
  const cell=Math.floor(random()*17),center=cell+.5,probeSeed=Math.floor(random()*4294967296);
  const fn=x=>2*x+5+(width&&Math.abs(x-center)<width/2?9:0);
  const spec={stages:[{name:'Convert',scale:2,offset:0,
   rows:Array.from({length:18},(_,i)=>({id:String(i),input:i,output:fn(i)}))}]};
  const recorded=assessLineage(spec).decisions[0].state==='review';
  if(recorded)count.recordedReview++;
  for(const [label,probes] of [['small',4],['large',24]]){
   const result=verifyLineageLive(spec,(_,x)=>fn(x),{maxCalls:40,seed:probeSeed,freshProbes:probes});
   const review=result.decisions[0].state==='review';
   count[label+'Calls']+=result.calls;
   if(review)count[label+'Review']++;
   if(width&&review)count[label+'MissedFaults']++;
   if(!width&&!review)count[label+'FalseAbstain']++;
  }
 }
 counts[String(width)]=count;
}
const spec=JSON.parse(await readFile(new URL('./jaffle-lineage-example.json',import.meta.url),'utf8'));
const evidence={scope:'Synthetic deterministic functions. Hidden faults occupy one interval between recorded integer inputs. Four or 24 stratified fresh probes may still miss them. No production outcomes or independent study.',seed:initial,counts};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./LIVE-LINEAGE-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
