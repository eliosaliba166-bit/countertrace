import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {predictDataTrace} from './datatrace-paired-study.mjs';
import {expandColumnEvidence,rankProjectionRelevance,rankPredicateRelevance} from './column-evidence.mjs';
const read=n=>JSON.parse(readFileSync(new URL(n,import.meta.url),'utf8'));
const fixture=read('./DATATRACE-STATIC-FIXTURE.json'),columns=read('./DATATRACE-COLUMN-LINEAGE.json');
function target(node){
 const [kind,name]=node.split(':');
 return ({model:'model.dt.',table:'source.dt.',column:'column.dt.'})[kind]?.concat(name)??null;
}
export function evaluateColumns(){
 const rows=fixture.tasks.map(t=>{
  const base=predictDataTrace(fixture.projects[t.project],t.observed).fused;
  const expanded=expandColumnEvidence({...fixture.projects[t.project],...columns.projects[t.project]},t.observed,base);
  const relevance=rankProjectionRelevance({...fixture.projects[t.project],...columns.projects[t.project]},t.observed,base);
  const predicates=rankPredicateRelevance({...fixture.projects[t.project],...columns.projects[t.project]},
   t.observed,relevance.ranking);
  const id=target(t.goldNode),rank=a=>id&&a.includes(id)?a.indexOf(id)+1:0;
  return {id:t.id,gold:t.goldNode,baseRank:rank(base),columnRank:rank(expanded.ranking),relevanceRank:rank(relevance.ranking),
   predicateRank:rank(predicates.ranking),evidence:expanded.evidence,ranking:expanded.ranking,relevance,predicates};
 });
 const metrics=key=>({total:rows.length,top1:rows.filter(r=>r[key]===1).length,
  top3:rows.filter(r=>r[key]>0&&r[key]<=3).length,
  mrr:rows.reduce((s,r)=>s+(r[key]?1/r[key]:0),0)/rows.length});
 return {scope:'Exploratory static lineage comparison on the same 15 inspected tasks. SQLGlot projection and bounded predicate references. No SQL execution or causal proof. Expanded candidates can displace correct table or model leads.',
  parser:columns.parser,base:metrics('baseRank'),expanded:metrics('columnRank'),relevance:metrics('relevanceRank'),
  predicates:metrics('predicateRank'),rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const r=evaluateColumns();
 if(process.argv.includes('--write'))writeFileSync(new URL('./DATATRACE-COLUMN-STUDY.json',import.meta.url),JSON.stringify(r,null,2)+'\n');
 console.log(JSON.stringify({base:r.base,expanded:r.expanded,relevance:r.relevance,predicates:r.predicates},null,2));
}
