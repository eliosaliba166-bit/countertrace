import {contextDbt} from './dbt-context.mjs';
import {failLikelihood} from './dbt-robust-probe.mjs';
import {learnedDbtProbe} from './dbt-learned-probe.mjs';

// Conservative sensitivity check. Equal modeled distance signatures are
// grouped because repeated outcomes can otherwise dominate the likelihood.
export function structuralGuard(manifest,results){
 const context=contextDbt(manifest,results,{usePassEvidence:true});
 const abstain=reason=>({state:'abstain',reason});
 if(context.state==='abstain'||context.contextTruncated||context.context.length<2)
  return abstain('Insufficient bounded context');
 const candidates=context.context.map(c=>c.node).sort();
 const nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const observed=results.results.filter(r=>['pass','fail'].includes(r.status.toLowerCase())&&
  nodes.get(r.unique_id)?.resource_type==='test');
 const groups=new Map();let visits=0;
 for(const r of observed){
  const ds=new Map([[r.unique_id,0]]),q=[r.unique_id];
  for(let i=0;i<q.length;i++){
   if(++visits>50000)return abstain('Evidence search budget exhausted');
   const id=q[i],d=ds.get(id);if(d>=4)continue;
   for(const p of nodes.get(id)?.depends_on?.nodes??[])if(!ds.has(p)){ds.set(p,d+1);q.push(p);}
  }
  const distances=candidates.map(c=>ds.get(c)),key=JSON.stringify(distances.map(d=>d??null));
  const status=r.status.toLowerCase(),previous=groups.get(key);
  if(previous&&previous.status!==status)return {...abstain('Conflicting outcomes share a modeled dependency signature'),
   conflictingTests:[...previous.tests,r.unique_id]};
  if(previous)previous.tests.push(r.unique_id);
  else groups.set(key,{distances,status,tests:[r.unique_id]});
 }
 if(groups.size<2)return abstain('At least two distinct modeled signatures are required');
 const scenarios=[];
 for(const noise of [.08,.25,.4])for(const propagation of [.45,.85]){
  const config={noise,propagation};
  const logWeights=[...candidates,null].map((_,i)=>{
   let log=Math.log(i===candidates.length?.2:.8/candidates.length);
   for(const g of groups.values()){
    const p=failLikelihood(i===candidates.length?undefined:g.distances[i],config);
    log+=Math.log(g.status==='fail'?p:1-p);
   }
   return log;
  });
  const max=Math.max(...logWeights),w=logWeights.map(v=>Math.exp(v-max)),sum=w.reduce((a,b)=>a+b,0);
  scenarios.push({...config,unknownWeight:w.at(-1)/sum});
 }
 const range=[Math.min(...scenarios.map(s=>s.unknownWeight)),Math.max(...scenarios.map(s=>s.unknownWeight))];
 return {state:range[1]>=.5?'abstain':'review',reason:range[1]>=.5?'Unknown cause plausible under an assumption':
  'Review remains conditional on the modeled candidates',unknownWeightRange:range,scenarios,
  observedTests:observed.length,modeledGroups:groups.size,
  scope:'Uncalibrated sensitivity analysis. Equal distance signatures are grouped conservatively; SQL semantics may differ.'};
}
export function structurallyGuardedProbe(manifest,results,options={}){
 const guard=structuralGuard(manifest,results);
 if(guard.state==='abstain')return {state:'abstain',recommendation:null,guard};
 return {...learnedDbtProbe(manifest,results,options),guard};
}
