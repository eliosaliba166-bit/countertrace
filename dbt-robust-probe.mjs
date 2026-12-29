import {contextDbt} from './dbt-context.mjs';

// Hypothetical likelihoods for sensitivity analysis. They are not calibrated.
export const probeScenarios=[{propagation:.45,noise:.20},{propagation:.8,noise:.08}];
export function failLikelihood(distance,{propagation,noise}){
 return distance===undefined?noise:noise+(1-2*noise)*propagation**(distance-1);
}
const entropy=p=>p<=0||p>=1?0:-p*Math.log2(p)-(1-p)*Math.log2(1-p);
export function probeInformation(prior,distances,scenario){
 const q=distances.map(d=>failLikelihood(d,scenario));
 const mean=q.reduce((s,v,i)=>s+v*prior[i],0);
 return Math.max(0,entropy(mean)-q.reduce((s,v,i)=>s+prior[i]*entropy(v),0));
}
export function robustDbtProbe(manifest,results){
 const context=contextDbt(manifest,results,{usePassEvidence:true});
 if(context.state==='abstain'||context.contextTruncated||context.context.length<2)
  return {state:'abstain',reason:'Insufficient bounded context',recommendation:null};
 const candidates=context.context.map(c=>c.node),scores=context.context.map(c=>c.score);
 const max=Math.max(...scores),raw=scores.map(s=>Math.exp((s-max)/2)),total=raw.reduce((a,b)=>a+b,0);
 const prior=raw.map(v=>v/total);
 const nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const seenResults=new Set(results.results.map(r=>r.unique_id)),options=[];let visits=0;
 for(const [id,node] of nodes){
  if(node.resource_type!=='test'||seenResults.has(id))continue;
  const distances=new Map([[id,0]]),queue=[id];
  for(let i=0;i<queue.length;i++){
   if(++visits>50000)return {state:'abstain',reason:'Probe search budget exhausted',recommendation:null};
   const current=queue[i],depth=distances.get(current);
   if(depth>=4)continue;
   for(const parent of nodes.get(current)?.depends_on?.nodes??[])if(!distances.has(parent)){
    distances.set(parent,depth+1);queue.push(parent);
   }
  }
  const ds=candidates.map(c=>distances.get(c));
  if(!ds.some(d=>d!==undefined)||!ds.some(d=>d===undefined))continue;
  const information=probeScenarios.map(s=>probeInformation(prior,ds,s));
  options.push({test:id,information,worstCaseBits:Math.min(...information),
   reachableCandidates:candidates.filter((_,i)=>ds[i]!==undefined)});
 }
 options.sort((a,b)=>b.worstCaseBits-a.worstCaseBits||a.test.localeCompare(b.test));
 const best=options[0];
 return {state:best&&best.worstCaseBits>1e-8?'recommend':'abstain',
  recommendation:best&&best.worstCaseBits>1e-8?best:null,options:options.slice(0,10),
  candidates,prior,scenarios:probeScenarios,
  reason:'Maximize minimum hypothetical information gain across two propagation and noise assumptions.',
  scope:'Conditional on the bounded candidates and uncalibrated assumptions. No test is executed.'};
}
