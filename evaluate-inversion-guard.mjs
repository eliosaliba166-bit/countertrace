import {auditCohorts,previewCorrection} from './cohort-audit.mjs';
import {numericallyClose} from './core.mjs';
import {writeFile} from 'node:fs/promises';
const counts={contracts:0,previewAvailable:0,previewAbstained:0,attempts:0,
 oldFitAcceptedWrong:0,newAcceptedWrong:0,newAcceptedCorrect:0,newRejected:0};
const examples=[];
for(let exponent=-8;exponent<=3;exponent++)for(const intercept of [0,1,10000]){
 const slope=10**exponent;
 const rows=Array.from({length:9},(_,input)=>({group:'A',input,output:slope*input+intercept}));
 const p=auditCohorts(rows,{scale:1}).groups[0].repairPreview;
 counts.contracts++;
 if(p.state!=='review'){counts.previewAbstained++;continue;}
 counts.previewAvailable++;
 for(const perturbation of [0,1e-9,1e-8,5e-8,-5e-8]){
  const input=2.5,observed=slope*input+intercept+perturbation;
  const target=input,reference=p.targetContract.reference;
  const matches=numericallyClose(observed,p.observedFit.slope*input+p.observedFit.intercept,p.observedReference);
  const naive=p.correction.scale*observed+p.correction.offset;
  const naiveCorrect=numericallyClose(naive,target,reference);
  counts.attempts++;
  if(matches&&!naiveCorrect)counts.oldFitAcceptedWrong++;
  try{
   const value=previewCorrection(p,{input,observed});
   if(numericallyClose(value,target,reference))counts.newAcceptedCorrect++;
   else counts.newAcceptedWrong++;
  }catch{
   counts.newRejected++;
   if(matches&&!naiveCorrect&&examples.length<5)examples.push({slope,intercept,perturbation,naive,target});
  }
 }
}
if(counts.newAcceptedWrong)throw Error('Target validation failed');
const evidence={scope:'Synthetic affine observations with bounded perturbations. The prior policy is reconstructed from its fit-only condition. Counts are not production rates.',
 counts,examples};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./INVERSION-GUARD-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
