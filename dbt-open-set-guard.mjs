import {contextDbt} from './dbt-context.mjs';
import {learnedDbtProbe} from './dbt-learned-probe.mjs';
import {failLikelihood} from './dbt-robust-probe.mjs';

// Sensitivity analysis over an explicit unknown-cause alternative. These
// assumptions are illustrative and have not been calibrated on incidents.
export function guardEvidence(manifest,results){
 const context=contextDbt(manifest,results,{usePassEvidence:true});
 if(context.state==='abstain'||context.contextTruncated||context.context.length<2)
  return {state:'abstain',reason:'Insufficient bounded context'};
 const nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const observed=results.results.filter(r=>['fail','pass'].includes(r.status.toLowerCase())&&
  nodes.get(r.unique_id)?.resource_type==='test');
 if(observed.length<2)return {state:'abstain',reason:'At least two observed test outcomes are required'};
 const candidates=context.context.map(c=>c.node),distances=[];
 let visits=0;
 for(const r of observed){
  const ds=new Map([[r.unique_id,0]]),queue=[r.unique_id];
  for(let i=0;i<queue.length;i++){
   if(++visits>50000)return {state:'abstain',reason:'Evidence search budget exhausted'};
   const id=queue[i],d=ds.get(id);if(d>=4)continue;
   for(const p of nodes.get(id)?.depends_on?.nodes??[])if(!ds.has(p)){ds.set(p,d+1);queue.push(p);}
  }
  distances.push(candidates.map(c=>ds.get(c)));
 }
 const scenarios=[];
 for(const noise of [.08,.25,.4])for(const propagation of [.45,.85]){
  const config={noise,propagation};
  const likelihoods=[...candidates,null].map((_,i)=>{
   let log=0;
   for(const [j,r] of observed.entries()){
    const p=failLikelihood(i===candidates.length?undefined:distances[j][i],config);
    log+=Math.log(r.status.toLowerCase()==='fail'?p:1-p);
   }
   const prior=i===candidates.length?.2:.8/candidates.length;
   return log+Math.log(prior);
  });
  const max=Math.max(...likelihoods),weights=likelihoods.map(x=>Math.exp(x-max));
  const total=weights.reduce((a,b)=>a+b,0);
  scenarios.push({...config,unknownWeight:weights.at(-1)/total});
 }
 const range=[Math.min(...scenarios.map(s=>s.unknownWeight)),Math.max(...scenarios.map(s=>s.unknownWeight))];
 return {state:range[1]>=.5?'abstain':'review',unknownWeightRange:range,scenarios,
  reason:range[1]>=.5?'An unknown cause is plausible under at least one assumption':'Unknown cause remains possible',
  scope:'Illustrative sensitivity weights, not calibrated probabilities. Missing candidates and correlated tests can invalidate the model.'};
}
export function guardedLearnedDbtProbe(manifest,results,options={}){
 const guard=guardEvidence(manifest,results);
 if(guard.state==='abstain')return {state:'abstain',recommendation:null,guard};
 const proposal=learnedDbtProbe(manifest,results,options);
 return {...proposal,guard};
}
