import {readFileSync} from 'node:fs';
import {contextDbt} from './dbt-context.mjs';
import {candidateFeatures,featureNames} from './dbt-learned-rank.mjs';
import {probeInformation,probeScenarios} from './dbt-robust-probe.mjs';

// Experimental model-guided test ordering. The softmax weights are search
// weights, not calibrated causal probabilities.
function selectProbe(manifest,results,{costs,heuristic=false}={}){
 const context=contextDbt(manifest,results,{usePassEvidence:true});
 const abstain=reason=>({state:'abstain',reason,recommendation:null});
 if(context.state==='abstain'||context.contextTruncated||context.context.length<2)
  return abstain('Insufficient bounded candidate context');
 const model=heuristic?null:JSON.parse(readFileSync(new URL('./DBT-RANK-MODEL-V2.json',import.meta.url),'utf8'));
 if(!heuristic&&(JSON.stringify(model.features)!==JSON.stringify(featureNames)||!Array.isArray(model.weights)||
  model.weights.length!==featureNames.length||model.weights.some(w=>!Number.isFinite(w))))throw Error('Invalid model');
 const candidates=context.context.map(c=>c.node);
 const scores=context.context.map(c=>heuristic?c.score/2:
  candidateFeatures(c).reduce((s,x,i)=>s+x*model.weights[i],0));
 const max=Math.max(...scores),weights=scores.map(s=>Math.exp(s-max)),sum=weights.reduce((a,b)=>a+b,0);
 const prior=weights.map(w=>w/sum),nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const seenResults=new Set(results.results.map(r=>r.unique_id)),options=[];let visits=0;
 for(const [id,node] of nodes){
  if(node.resource_type!=='test'||seenResults.has(id))continue;
  const distances=new Map([[id,0]]),queue=[id];
  for(let i=0;i<queue.length;i++){
   if(++visits>50000)return abstain('Probe search budget exhausted');
   const current=queue[i],depth=distances.get(current);if(depth>=4)continue;
   for(const parent of nodes.get(current)?.depends_on?.nodes??[])if(!distances.has(parent)){
    distances.set(parent,depth+1);queue.push(parent);
   }
  }
  const ds=candidates.map(c=>distances.get(c));
  if(!ds.some(d=>d!==undefined)||!ds.some(d=>d===undefined))continue;
  const cost=costs===undefined?1:costs&&Object.hasOwn(costs,id)?costs[id]:null;
  if(!Number.isFinite(cost)||cost<=0||cost>1000000)return abstain('Missing or invalid declared test cost');
  const information=probeScenarios.map(s=>probeInformation(prior,ds,s));
  const worstCaseBits=Math.min(...information);
  options.push({test:id,worstCaseBits,information,...(costs===undefined?{}:{cost,bitsPerCost:worstCaseBits/cost})});
 }
 options.sort((a,b)=>(b.bitsPerCost??b.worstCaseBits)-(a.bitsPerCost??a.worstCaseBits)||a.test.localeCompare(b.test));
 const best=options[0];
 return {state:best&&best.worstCaseBits>1e-8?'recommend':'abstain',
  recommendation:best&&best.worstCaseBits>1e-8?best:null,candidates,searchWeights:prior,
  reason:(heuristic?'Heuristic':'Experimental learned')+' ordering weights guide hypothetical information gain. No test is executed.',
  scope:(heuristic?'Heuristic':'Synthetic-trained')+' weights and assumed propagation scenarios. Weights are uncalibrated and do not establish causality.'};
}
export function learnedDbtProbe(manifest,results,options={}){return selectProbe(manifest,results,{costs:options.costs});}
export function costAwareHeuristicProbe(manifest,results,costs){return selectProbe(manifest,results,{costs,heuristic:true});}
