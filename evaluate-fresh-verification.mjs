import {createContract,diagnose,expected} from './core.mjs';
import {classifyEvidence} from './fault-model.mjs';
import {runDiagnosticAgent} from './agent.mjs';
import {writeFile} from 'node:fs/promises';
let seed=194716;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
const counts={};
for(const kind of ['affine','quadratic','localized bump']){
 const stats={cases:0,priorReview:0,newReview:0,priorCalls:0,newCalls:0,
  priorWrongReview:0,newWrongReview:0,priorCorrectReview:0,newCorrectReview:0};
 for(let i=0;i<300;i++){
  const lo=-30+40*random(),hi=lo+20+100*random();
  const c=createContract({scale:.5+4*random(),offset:20*random(),min:lo,max:hi});
  const bias=2+8*random(),center=lo+(hi-lo)*random(),width=(hi-lo)*(.01+.19*random());
  const tool=x=>expected(c,x)+bias+(kind==='affine'?0:kind==='quadratic'?
   bias*((x-lo)/(hi-lo))**2:bias*Math.max(0,1-Math.abs(x-center)/width));
  let priorCalls=0;
  const query=x=>{priorCalls++;return tool(x);};
  query(c.probes[0]);query(c.probes[0]);
  const report=diagnose(c,x=>x===c.probes[0]?tool(x):query(x));
  const model=classifyEvidence(c,report);
  const prior=!!report.proposal&&!(model.state==='advisory'&&model.label==='nonlinear');
  const verificationSeed=Math.imul(i+1,2654435761)>>>0;
  const next=runDiagnosticAgent(c,tool,{verificationSeed}),review=next.agent.state==='review';
  stats.cases++;stats.priorCalls+=priorCalls;stats.newCalls+=next.agent.queries;
  if(prior){stats.priorReview++;stats[kind==='affine'?'priorCorrectReview':'priorWrongReview']++;}
  if(review){stats.newReview++;stats[kind==='affine'?'newCorrectReview':'newWrongReview']++;}
 }
 counts[kind]=stats;
}
const evidence={scope:'Synthetic challenge. Affine is invertible by construction. Quadratic and localized bumps violate the affine assumption. The prior policy is reconstructed with the same model and no fresh probes. Verification seeds vary by case. Hidden narrow bumps can escape both policies. Counts do not measure production accuracy.',seed:194716,counts};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./FRESH-VERIFICATION-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
