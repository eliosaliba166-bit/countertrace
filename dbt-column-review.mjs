import {createHash} from 'node:crypto';
import {rankDbtSources} from './dbt-source-review.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
export function reviewDbtColumns(manifestBytes,results,context,{predicateRanking=false}={}){
 if(typeof predicateRanking!=='boolean')throw Error('Invalid ranking mode');
 const normalized=Buffer.from(manifestBytes.toString('utf8').replace(/\r\n?/g,'\n'));
 if(context?.formatVersion!==1||(sha(manifestBytes)!==context.manifestSha256&&
  (!context.manifestTextSha256||sha(normalized)!==context.manifestTextSha256)))
  throw Error('Column context does not match manifest bytes');
 const manifest=JSON.parse(manifestBytes.toString()),nodes={...manifest.nodes,...manifest.sources};
 if(context.invocationId!==manifest.metadata?.invocation_id||
  context.invocationId!==results.metadata?.invocation_id)throw Error('Invocation mismatch');
 const base=rankDbtSources(manifest,results);
 if(base.state==='abstain')return {state:'abstain',reason:base.reason,ranking:[]};
 const support=new Map(),predicateSupport=new Map(),warnings=[],ancestorCache=new Map();
 function ancestors(id){
  if(ancestorCache.has(id))return ancestorCache.get(id);
  const seen=new Set(),queue=[id];
  while(queue.length){
   const n=queue.pop();if(seen.has(n))continue;
   if(seen.size>=2000)throw Error('Lineage budget exceeded');
   seen.add(n);for(const d of nodes[n]?.depends_on?.nodes??[])queue.push(d);
  }
  ancestorCache.set(id,seen);return seen;
 }
 for(const r of results.results){
  if(!['fail','error','runtime error'].includes(r.status.toLowerCase())||nodes[r.unique_id]?.resource_type!=='test')continue;
  const test=context.tests?.[r.unique_id];if(!test)continue;
  const deps=new Set(nodes[r.unique_id].depends_on?.nodes??[]);
  for(const model of test.models??[]){
   if(!deps.has(model)||nodes[model]?.resource_type!=='model'){warnings.push('Unsupported test target');continue;}
   const reachable=ancestors(model);
   for(const owner of reachable){
    if(nodes[owner]?.resource_type!=='model')continue;
    const clauses=(context.predicates?.[owner]??[]).filter(p=>{
     if(!(p.kind==='join'||(test.kind==='cardinality'&&p.kind==='filter')))return false;
     if(!Array.isArray(p.nodes)||!p.nodes.length||p.nodes.some(n=>!ancestors(owner).has(n)||!nodes[n])){
      warnings.push('Unreachable predicate reference');return false;
     }
     return true;
    });
    if(!clauses.length)continue;
    if(!predicateSupport.has(owner))predicateSupport.set(owner,[]);
    predicateSupport.get(owner).push({test:r.unique_id,kind:test.kind,
     clauses:clauses.map(p=>({kind:p.kind,column:p.column,nodes:p.nodes}))});
   }
   for(const column of test.columns??[]){
    const path=context.paths?.[model]?.[column];if(!path)continue;
    for(const id of [...(path.models??[]),...(path.sources??[])]){
     if(!reachable.has(id)||!nodes[id]){warnings.push('Unreachable projection reference');continue;}
     if(!support.has(id))support.set(id,new Set());
     support.get(id).add(r.unique_id+':'+model+'.'+column);
    }
   }
  }
 }
 const predicateScore=id=>(predicateSupport.get(id)??[]).filter(e=>['cardinality','comparison'].includes(e.kind)).length;
 const ranking=[...base.ranked].sort((a,b)=>
  (predicateRanking?predicateScore(b.node)-predicateScore(a.node):0)||
  (support.get(b.node)?.size??0)-(support.get(a.node)?.size??0))
  .map(c=>{
   const predicateEvidence=predicateSupport.get(c.node)??[];
   const kinds=new Set(predicateEvidence.flatMap(e=>e.clauses.map(p=>p.kind)));
   const suggestedChecks=[];
   if(kinds.has('join'))suggestedChecks.push('Compare join-key multiplicities and unmatched keys on the same snapshot');
   if(kinds.has('filter'))suggestedChecks.push('Compare row counts before and after the filter on the same snapshot');
   return {node:c.node,projectionEvidence:[...(support.get(c.node)??[])].sort(),
    predicateEvidence,suggestedChecks,lineageEvidence:c.evidence};
  });
 return {state:'advisory',mode:predicateRanking?'predicate relevance':'projection relevance',ranking,warnings:[...new Set(warnings)],
  scope:'Static projection and predicate leads only. Unsupported SQL may be omitted. Context is not authenticated and does not prove cause.'};
}
