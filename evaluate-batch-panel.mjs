import {reviewBatchEvidence} from './batch-panel.mjs';
import {writeFile} from 'node:fs/promises';
let seed=746219;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
const counts={};
for(const kind of ['clean','context','pointwise','unstable','unreplicated','unrelated repeat']){
 const stat={cases:0,expected:kind==='clean'?'complete':['context','pointwise'].includes(kind)?'review':'abstain',
  complete:0,review:0,abstain:0,disagreements:0};
 for(let i=0;i<100;i++){
  const scale=.5+random()*10,x=1+random()*9,y=x+.25,delta=1+random()*5;
  const whole={inputs:[x,y],outputs:[scale*x,scale*y]};
  const single={inputs:[x],outputs:[scale*x]};
  let runs;
  if(kind==='clean')runs=[whole,single,whole];
  if(kind==='context'){
   const changed={...whole,outputs:[scale*x+delta,scale*y]};
   runs=[changed,single,changed];
  }
  if(kind==='pointwise'){
   const changed={...whole,outputs:[scale*x,scale*y+delta]};
   runs=[changed,single,changed];
  }
  if(kind==='unstable')runs=[whole,single,{...whole,outputs:[scale*x+delta,scale*y]}];
  if(kind==='unreplicated')runs=[{...whole,outputs:[scale*x+delta,scale*y]},single];
  if(kind==='unrelated repeat'){
   const other={inputs:[-x],outputs:[-scale*x]};
   runs=[{...whole,outputs:[scale*x+delta,scale*y]},single,other,other];
  }
  const state=reviewBatchEvidence(runs,{scale}).roles.arbiter.state;
  stat.cases++;stat[state]++;if(state!==stat.expected)stat.disagreements++;
 }
 counts[kind]=stat;
}
const evidence={scope:'Generated policy conformance cases. Expected states are specified by fixture construction. This is not independent judging or a production accuracy measurement.',seed:746219,counts};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./BATCH-PANEL-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
