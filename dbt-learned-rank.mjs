import {readFileSync} from 'node:fs';
import {contextDbt} from './dbt-context.mjs';

// An experimental ordering aid. Scores are not causal probabilities.
export const featureNames=['directFailure','nearFailure','failureCount','directPass',
 'nearPass','passCount','failureShare','nearestFailure'];
const bounded=n=>Math.min(1,n);
export function candidateFeatures(candidate){
 const failures=candidate.evidence,passes=candidate.passingTests;
 const weighted=items=>items.reduce((s,e)=>s+1/(1+e.distance)**2,0);
 const f=weighted(failures),p=weighted(passes);
 return [
  bounded(failures.filter(e=>e.distance<=1).length/3),bounded(f/3),
  bounded(failures.length/8),bounded(passes.filter(e=>e.distance<=1).length/3),
  bounded(p/3),bounded(passes.length/8),f/(f+p||1),
  1/(1+Math.min(...failures.map(e=>e.distance)))
 ];
}
export function rankDbtLearned(manifest,results,weights){
 const context=contextDbt(manifest,results,{usePassEvidence:true,maxDepth:4});
 if(context.state==='abstain'||context.contextTruncated||!context.context.length)
  return {state:'abstain',ranked:[],reason:'Insufficient bounded context'};
 if(weights===undefined){
  const model=JSON.parse(readFileSync(new URL('./DBT-RANK-MODEL-V2.json',import.meta.url),'utf8'));
  if(JSON.stringify(model.features)!==JSON.stringify(featureNames))throw Error('Feature mismatch');
  weights=model.weights;
 }
 if(!Array.isArray(weights)||weights.length!==featureNames.length||weights.some(w=>!Number.isFinite(w)))
  throw Error('Invalid ranking weights');
 const ranked=context.context.map(c=>({node:c.node,score:candidateFeatures(c).reduce((s,x,i)=>s+x*weights[i],0),
  evidence:c.evidence,passingTests:c.passingTests})).sort((a,b)=>b.score-a.score||a.node.localeCompare(b.node));
 return {state:'advisory',ranked,reason:'Synthetic-trained ordering only. Inspect evidence before acting.'};
}
