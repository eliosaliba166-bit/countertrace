import {triageDbt} from './dbt-triage.mjs';
import {candidateFeatures,featureNames} from './dbt-learned-rank.mjs';
import {readFileSync} from 'node:fs';

// Experimental extension. Source nodes are investigation targets, not proven causes.
export function rankDbtSources(manifest,results,{maxDepth=4,maxVisits=50000}={}){
 if(!Number.isInteger(maxDepth)||maxDepth<1||maxDepth>5||
  !Number.isInteger(maxVisits)||maxVisits<1||maxVisits>50000)throw Error('Invalid search bounds');
 const base=triageDbt(manifest,results);
 const abstain=reason=>({state:'abstain',ranked:[],reason});
 if(base.state==='abstain')return abstain('Invalid artifact graph');
 if(!base.failed.length)return abstain('No observed failure');
 const nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const candidates=new Map();let visits=0;
 function walk(start,visit){
  const seen=new Set([start]),queue=[{node:start,distance:0}];
  for(let i=0;i<queue.length;i++){
   if(++visits>maxVisits)return false;
   const {node,distance}=queue[i],entry=nodes.get(node);
   visit(node,distance,entry);
   if(distance===maxDepth)continue;
   for(const parent of entry?.depends_on?.nodes??[])if(!seen.has(parent)){
    seen.add(parent);queue.push({node:parent,distance:distance+1});
   }
  }
  return true;
 }
 for(const f of base.failed)if(!walk(f.node,(node,distance,entry)=>{
  if(!['model','source'].includes(entry?.resource_type))return;
  if(!candidates.has(node))candidates.set(node,{node,evidence:[],passingTests:[]});
  candidates.get(node).evidence.push({failure:f.node,distance});
 }))return abstain('Search budget exhausted');
 if(candidates.size>100)return abstain('Candidate budget exhausted');
 for(const r of results.results){
  if(!['pass','success'].includes(r.status.toLowerCase())||nodes.get(r.unique_id)?.resource_type!=='test')continue;
  if(!walk(r.unique_id,(node,distance)=>{
   candidates.get(node)?.passingTests.push({test:r.unique_id,distance});
  }))return abstain('Search budget exhausted');
 }
 if(!candidates.size)return abstain('No reachable model or source');
 const model=JSON.parse(readFileSync(new URL('./DBT-RANK-MODEL-V2.json',import.meta.url),'utf8'));
 const weights=model.weights;
 if(JSON.stringify(model.features)!==JSON.stringify(featureNames)||
  !Array.isArray(weights)||weights.length!==featureNames.length||weights.some(w=>!Number.isFinite(w)))
  throw Error('Invalid frozen model');
 const ranked=[...candidates.values()].map(c=>({...c,
  score:candidateFeatures(c).reduce((sum,x,i)=>sum+x*weights[i],0)}))
  .sort((a,b)=>b.score-a.score||a.node.localeCompare(b.node));
 return {state:'advisory',ranked,reason:'Experimental ordering. Source scores extrapolate a model-only trained ranker.'};
}
