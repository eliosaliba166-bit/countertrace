import {triageDbt} from './dbt-triage.mjs';

// Expand investigation candidates through a bounded number of dependency
// edges. A score is a search heuristic, never a causal probability.
export function contextDbt(manifest,results,{maxDepth=3,maxCandidates=100,usePassEvidence=false}={}){
 if(!Number.isInteger(maxDepth)||maxDepth<1||maxDepth>5||
  !Number.isInteger(maxCandidates)||maxCandidates<1||maxCandidates>100||typeof usePassEvidence!=='boolean')
  throw Error('Invalid context search bounds');
 const base=triageDbt(manifest,results);
 if(base.state==='abstain')return {...base,context:[],contextTruncated:false};
 const nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const candidates=new Map();let visits=0;
 for(const failure of base.failed){
  const seen=new Set([failure.node]),queue=[{node:failure.node,distance:0}];
  for(let i=0;i<queue.length;i++){
   if(++visits>50000)return {...base,context:[],contextTruncated:true,
    contextScope:'Search budget exhausted. No context ranking is available.'};
   const {node,distance}=queue[i],entry=nodes.get(node);
   if(entry?.resource_type==='model'){
    if(!candidates.has(node))candidates.set(node,[]);
    candidates.get(node).push({failure:failure.node,distance});
   }
   if(distance>=maxDepth)continue;
   for(const parent of entry?.depends_on?.nodes??[])if(!seen.has(parent)){
    seen.add(parent);queue.push({node:parent,distance:distance+1});
   }
  }
 }
 const passing=new Map();
 if(usePassEvidence)for(const result of results.results){
  if(!['pass','success'].includes(result.status.toLowerCase())||
   nodes.get(result.unique_id)?.resource_type!=='test')continue;
  const seen=new Set([result.unique_id]),queue=[{node:result.unique_id,distance:0}];
  for(let i=0;i<queue.length;i++){
   if(++visits>50000)return {...base,context:[],contextTruncated:true,
    contextScope:'Search budget exhausted. No context ranking is available.'};
   const {node,distance}=queue[i],entry=nodes.get(node);
   if(candidates.has(node)){
    if(!passing.has(node))passing.set(node,[]);
    passing.get(node).push({test:result.unique_id,distance});
   }
   if(distance>=maxDepth)continue;
   for(const parent of entry?.depends_on?.nodes??[])if(!seen.has(parent)){
    seen.add(parent);queue.push({node:parent,distance:distance+1});
   }
  }
 }
 const ranked=[...candidates].map(([node,evidence])=>({
  node,score:evidence.reduce((s,e)=>s+1/(1+e.distance)**2,0)-
   (passing.get(node)??[]).reduce((s,e)=>s+.15/(1+e.distance)**2,0),
  passingTests:passing.get(node)??[],
  direct:evidence.some(e=>e.distance<=1),
  evidence:evidence.sort((a,b)=>a.distance-b.distance||a.failure.localeCompare(b.failure))
 })).sort((a,b)=>b.score-a.score||Number(b.direct)-Number(a.direct)||a.node.localeCompare(b.node));
 return {...base,context:ranked.slice(0,maxCandidates),contextTruncated:ranked.length>maxCandidates,
  contextScope:'Bounded ancestor search. '+(usePassEvidence?'Passing tests apply a small heuristic penalty. ':'')+
   'Scores order investigations and are not causal probabilities.'};
}
