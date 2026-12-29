import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {rankDbtLearned} from './dbt-learned-rank.mjs';
import {rankDbtSources} from './dbt-source-review.mjs';

const fixture=JSON.parse(readFileSync(new URL('./DATATRACE-FIXTURE.json',import.meta.url),'utf8'));
const modelId=n=>'model.dt.'+n,sourceId=n=>'source.dt.'+n,testId=n=>'test.dt.'+n;

// Only observations and independently extracted dependency metadata enter inference.
// The gold label is deliberately unavailable to this adapter.
export function adaptObservation(project,observed){
 const nodes={},sources={},models=project.models;
 const id=n=>Object.hasOwn(models,n)?modelId(n):sourceId(n);
 for(const deps of Object.values(models))for(const n of deps)if(!Object.hasOwn(models,n))
  sources[sourceId(n)]={resource_type:'source',depends_on:{nodes:[]}};
 for(const [name,deps] of Object.entries(models))
  nodes[modelId(name)]={resource_type:'model',depends_on:{nodes:deps.map(id)}};
 for(const [name,model] of Object.entries(project.tests))
  nodes[testId(name)]={resource_type:'test',depends_on:{nodes:[modelId(model)]}};
 const results=[];
 for(const o of observed){
  if(o.type==='drift'){
   if(!Object.hasOwn(models,o.name))return null;
   const key=testId('observed_drift__'+o.name);
   // An adapter-created check represents a reported metric discrepancy.
   nodes[key]={resource_type:'test',depends_on:{nodes:[modelId(o.name)]}};
   results.push({unique_id:key,status:'fail'});
   continue;
  }
  const key=o.type==='test'?testId(o.name):o.type==='model'?modelId(o.name):null;
  if(!key||!nodes[key])return null;
  results.push({unique_id:key,status:o.type==='test'?'fail':'error'});
 }
 const metadata={invocation_id:'datatrace-adapter'};
 return {manifest:{metadata,nodes,sources},results:{metadata,results}};
}
function goldId(gold){
 const [kind,name]=gold.split(':');
 return kind==='model'?modelId(name):kind==='table'?sourceId(name):null;
}
export function evaluateDataTrace(){
 const rows=fixture.tasks.map(t=>{
  // Project names are taken from the published task ID only for fixture lookup.
  const project=fixture.projects[t.id.split('::')[0]],target=goldId(t.gold);
  const a=adaptObservation(project,t.observed);
  if(!a||!t.observed.length)return {id:t.id,target:t.gold,baseline:[],sourceAware:[],reason:'No supported structured observation'};
  const baseline=rankDbtLearned(a.manifest,a.results).ranked.map(x=>x.node);
  const sourceAware=rankDbtSources(a.manifest,a.results).ranked.map(x=>x.node);
  return {id:t.id,target:t.gold,baseline,sourceAware,
   baselineRank:target?baseline.indexOf(target)+1:0,sourceRank:target?sourceAware.indexOf(target)+1:0};
 });
 const metrics=key=>{
  const ranked=rows.filter(r=>r[key].length),rank=r=>key==='baseline'?r.baselineRank:r.sourceRank;
  const top=k=>rows.filter(r=>rank(r)>0&&rank(r)<=k).length;
  return {total:rows.length,ranked:ranked.length,abstained:rows.length-ranked.length,
   top1:top(1),top3:top(3),top1All:top(1)/rows.length,top3All:top(3)/rows.length};
 };
 const signatures=new Map();
 for(const t of fixture.tasks){
  if(!t.observed.length)continue;
  const key=JSON.stringify([t.id.split('::')[0],t.observed]);
  if(!signatures.has(key))signatures.set(key,[]);
  signatures.get(key).push({id:t.id,gold:t.gold});
 }
 const ambiguous=[...signatures.values()].filter(g=>new Set(g.map(x=>x.gold)).size>1);
 return {scope:'15 published controlled-fault tasks, first three projects. Exact node match. Column labels cannot be matched. Drift observations become adapter-created checks. Exploratory evaluation, not a reproduction of DataTrace grading.',
  ambiguousObservationGroups:ambiguous,
  provenance:fixture.provenance,baseline:metrics('baseline'),sourceAware:metrics('sourceAware'),rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=evaluateDataTrace();
 if(process.argv.includes('--write'))writeFileSync(new URL('./DATATRACE-EVALUATION.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({baseline:report.baseline,sourceAware:report.sourceAware},null,2));
}
