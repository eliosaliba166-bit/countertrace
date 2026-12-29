import {rankDbtSources} from './dbt-source-review.mjs';

// Plan a review of existing checks. Reachability is a hypothetical propagation
// model. No result is predicted as fact and no check is executed.
export function planSourceEvidence(manifest,results,{maxCandidates=10,maxVisits=50000}={}){
 if(!Number.isInteger(maxCandidates)||maxCandidates<2||maxCandidates>100||
  !Number.isInteger(maxVisits)||maxVisits<1||maxVisits>50000)throw Error('Invalid planning bounds');
 const review=rankDbtSources(manifest,results);
 const stop=reason=>({state:'abstain',reason,recommendation:null});
 if(review.state!=='advisory'||review.ranked.length<2)return stop('Insufficient candidate context');
 if(review.ranked.length>maxCandidates)return stop('Candidate limit would omit hypotheses');
 const candidates=review.ranked.map(c=>c.node);
 const nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const seenResults=new Set(results.results.map(r=>r.unique_id));
 const signatures=new Map(candidates.map(c=>[c,[]])),options=[];
 let visits=0;
 for(const [id,node] of nodes){
  if(node.resource_type!=='test'||seenResults.has(id))continue;
  const seen=new Set([id]),queue=[id];
  for(let i=0;i<queue.length;i++){
   if(++visits>maxVisits)return stop('Search budget exhausted');
   for(const dep of nodes.get(queue[i])?.depends_on?.nodes??[])if(!seen.has(dep)){
    seen.add(dep);queue.push(dep);
   }
  }
  const reached=candidates.filter(c=>seen.has(c)),outside=candidates.filter(c=>!seen.has(c));
  for(const c of reached)signatures.get(c).push(id);
  if(reached.length&&outside.length)options.push({test:id,reachable:reached,notReachable:outside,
   worstRemaining:Math.max(reached.length,outside.length)});
 }
 options.sort((a,b)=>a.worstRemaining-b.worstRemaining||a.test.localeCompare(b.test));
 const groups=new Map();
 for(const [candidate,tests] of signatures){
  const key=JSON.stringify(tests.sort());
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(candidate);
 }
 const indistinguishable=[...groups.values()].filter(g=>g.length>1);
 // Record actual manifest paths for ambiguous hypotheses. These paths establish
 // dependency reachability only. They do not establish fault propagation.
 const witnesses=new Map(),wanted=new Set(indistinguishable.flat());
 for(const result of results.results){
  if(!['fail','error','runtime error'].includes(result.status.toLowerCase()))continue;
  const parent=new Map([[result.unique_id,null]]),queue=[result.unique_id];
  for(let i=0;i<queue.length;i++){
   if(++visits>maxVisits)return stop('Search budget exhausted');
   const current=queue[i];
   if(wanted.has(current)&&!witnesses.has(current)){
    const path=[];for(let n=current;n!==null;n=parent.get(n))path.push(n);
    witnesses.set(current,path.reverse());
   }
   for(const dep of nodes.get(current)?.depends_on?.nodes??[])if(!parent.has(dep)){
    parent.set(dep,current);queue.push(dep);
   }
  }
 }
 const evidenceRequests=indistinguishable.slice(0,10).map(group=>({
  hypotheses:group.map(node=>({node,path:witnesses.get(node)??[],
   inspect:nodes.get(node)?.resource_type==='source'?
    'Request a time-aligned source profile for relevant keys and values.':
    'Inspect the compiled transformation and compare input and output rows.'})),
  purpose:'Find evidence that differs between these hypotheses before attributing a root cause.'
 }));
 return {state:options.length?'review':'abstain',reason:options.length?
  'An unrun check separates candidates under full propagation.':
  'No available unrun check separates these candidates. Request source-level or join-level evidence.',
  recommendation:options[0]??null,options:options.slice(0,10),candidates,indistinguishable,
  evidenceRequests,omittedEvidenceGroups:Math.max(0,indistinguishable.length-10),
  scope:'Structural partition only. Selective faults, missing lineage and test semantics can invalidate it. No checks executed.'};
}
