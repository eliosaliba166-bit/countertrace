import {createContract,expected,diagnose} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';
import {writeFile} from 'node:fs/promises';
let seed=72631;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const kinds=['offset','scale','affine','nonlinear','clean'];
const counts=Object.fromEntries(kinds.map(k=>[k,{cases:0,modelCorrect:0,modelWrong:0,modelAbstained:0,
 symbolicProposals:0,agentProposals:0,modelVetoes:0}]));
for(const kind of kinds)for(let i=0;i<200;i++){
 const lo=-30+40*random(),hi=lo+20+100*random(),a=.1+5*random(),b=20*random();
 const c=createContract({scale:a,offset:b,min:lo,max:hi}),d=1+8*random(),s=(random()<.5?-1:1);
 const f=x=>expected(c,x)+(kind==='clean'?0:kind==='offset'?s*d:
  kind==='scale'?s*d*x/hi:kind==='affine'?s*d*(1+x/hi):
  i%3===0?s*d*Math.round(x/3)*3-x*s*d:i%3===1?s*d*(x/hi)**2:s*d*(x/hi)**3);
 const baseline=diagnose(c,f),run=runDiagnosticAgent(c,f),r=counts[kind];r.cases++;
 if(run.agent.model?.label===kind)r.modelCorrect++;
 else if(run.agent.model?.label)r.modelWrong++;
 else r.modelAbstained++;
 if(baseline.proposal)r.symbolicProposals++;
 if(run.report?.proposal)r.agentProposals++;
 if(run.agent.events.some(e=>e.detail.includes('Model flags possible nonlinear')))r.modelVetoes++;
}
const narrow={};
for(const kind of ['rounded','affine']){
 const r={cases:500,symbolicProposals:0,agentProposals:0,modelVetoes:0};
 for(let i=0;i<r.cases;i++){
  const min=-3+random()*6,max=min+.02+random()*3;
  const c=createContract({scale:.1+random()*5,offset:random()*20,min,max});
  const f=x=>kind==='rounded'?c.a*Math.round(x)+c.b:expected(c,x)+.5;
  const baseline=diagnose(c,f),run=runDiagnosticAgent(c,f);
  if(baseline.proposal)r.symbolicProposals++;
  if(run.report?.proposal)r.agentProposals++;
  if(run.agent.events.some(e=>e.detail.includes('Model flags possible nonlinear')))r.modelVetoes++;
 }
 narrow[kind]=r;
}
const result={scope:'Synthetic workflow challenge with fresh seed, including rounding, quadratic and cubic faults. Clean cases have no model label by design. Confidence is uncalibrated. Proposal counts describe review suggestions, not applied changes. Narrow-range tests separately measure nonlinear vetoes and potential affine false vetoes.',
 seed:72631,counts,narrow};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./MODEL-WORKFLOW-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
