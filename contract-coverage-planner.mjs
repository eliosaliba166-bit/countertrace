import {applyDbtFeedback} from './dbt-feedback.mjs';

// Contracts are supplied by the operator. Manifest lineage verifies references
// and reachability, while test semantics remain the operator's responsibility.
export function planContractCoverage(manifest,results,contract,feedback=null,{maxChecks=3,costBudget=1000}={}){
 if(!Number.isInteger(maxChecks)||maxChecks<0||maxChecks>12||
  !Number.isSafeInteger(costBudget)||costBudget<0||costBudget>12000)throw Error('Invalid planning budget');
 if(!manifest?.metadata?.invocation_id||manifest.metadata.invocation_id!==results?.metadata?.invocation_id||
  !manifest.nodes||!Array.isArray(results?.results))throw Error('Artifacts must share an invocation ID');
 if(contract?.version!==1||!Array.isArray(contract.boundaries)||!contract.boundaries.length||
  contract.boundaries.length>12)throw Error('Expected one to twelve declared boundaries');
 const nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const view=applyDbtFeedback(manifest,results,feedback);
 const observed=new Map();
 for(const r of view.results.results){
  if(observed.has(r.unique_id))throw Error('Duplicate result ID');
  observed.set(r.unique_id,r.status);
 }
 const used=new Set(),boundaries=[];
 function reaches(child,parent){
  const seen=new Set(),queue=[child];
  while(queue.length){
   const id=queue.pop();
   if(id===parent)return true;
   if(seen.has(id))continue;
   if(seen.size>=5000)throw Error('Lineage traversal exceeds limit');
   seen.add(id);
   const n=nodes.get(id);
   if(!n)throw Error('Missing lineage node '+id);
   for(const dep of n.depends_on?.nodes??[])queue.push(dep);
  }
  return false;
 }
 for(const b of contract.boundaries){
  if(!b||typeof b.test!=='string'||typeof b.upstream!=='string'||typeof b.downstream!=='string'||
   b.upstream===b.downstream||used.has(b.test)||!Number.isInteger(b.priority)||b.priority<1||b.priority>5||
   !Number.isInteger(b.cost)||b.cost<1||b.cost>1000)throw Error('Invalid or duplicate boundary');
  used.add(b.test);
  const test=nodes.get(b.test),deps=test?.depends_on?.nodes??[];
  const dataNode=id=>['model','source','seed','snapshot'].includes(nodes.get(id)?.resource_type);
  if(test?.resource_type!=='test'||!dataNode(b.upstream)||!dataNode(b.downstream)||
   !deps.includes(b.upstream)||!deps.includes(b.downstream)||!reaches(b.downstream,b.upstream))
   throw Error('Boundary must reference a test of both endpoints on a connected lineage');
  const status=observed.get(b.test);
  boundaries.push({...b,status:['pass','fail'].includes(status)?status:status===undefined?'unobserved':'unsupported result'});
 }
 const candidates=boundaries.filter(b=>b.status==='unobserved')
  .sort((a,b)=>b.priority/b.cost-a.priority/a.cost||b.priority-a.priority||a.test.localeCompare(b.test));
 // At most twelve boundaries. Enumerate feasible subsets to maximize declared
 // priority under both limits. Break ties by lower cost and stable ordering.
 let best=[],plannedCost=0,bestPriority=0;
 for(let mask=1;mask<(1<<candidates.length);mask++){
  const subset=candidates.filter((_,i)=>mask&(1<<i));
  if(subset.length>maxChecks)continue;
  const cost=subset.reduce((s,b)=>s+b.cost,0),priority=subset.reduce((s,b)=>s+b.priority,0);
  if(cost>costBudget)continue;
  if(priority>bestPriority||(priority===bestPriority&&cost<plannedCost)){
   best=subset;plannedCost=cost;bestPriority=priority;
  }
 }
 const chosen=new Set(best.map(b=>b.test));
 const proposed=best.map(b=>b.test),deferred=candidates.filter(b=>!chosen.has(b.test)).map(b=>b.test);
 return {state:boundaries.some(b=>b.status==='fail')?'review':proposed.length?'proposed':'abstain',
  fingerprints:{manifest:view.manifestSha256,results:view.incidentResultsSha256},
  boundaries,proposed,deferred,plannedCost,plannedPriority:bestPriority,
  scope:'Declared test references and lineage checked. Test semantics, costs and priorities are operator supplied. No SQL is executed.'};
}
