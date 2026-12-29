import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {adaptObservation} from './evaluate-datatrace.mjs';
import {rankDbtSources} from './dbt-source-review.mjs';
import {rankDbtLearned} from './dbt-learned-rank.mjs';
import {issueLeads,fuseIssueLeads} from './dbt-issue-ranker.mjs';
const fixture=JSON.parse(readFileSync(new URL('./DATATRACE-STATIC-FIXTURE.json',import.meta.url),'utf8'));

// This function cannot see task IDs, gold labels, fault operators or gold paths.
export function predictDataTrace(project,observations){
 const adapted=adaptObservation(project,observations);
 if(!adapted||!observations.length)return {learned:[],distance:[],modelOnly:[],issueAware:[],fused:[]};
 const {manifest,results}=adapted;
 const candidates=rankDbtSources(manifest,results).ranked;
 const distance=[...candidates].sort((a,b)=>{
  const score=c=>c.evidence.reduce((s,e)=>s+1/(1+e.distance)**2,0)-
   c.passingTests.reduce((s,e)=>s+.15/(1+e.distance)**2,0);
  return score(b)-score(a)||a.node.localeCompare(b.node);
 });
 const issues=issueLeads(project.issues??[],observations,candidates);
 return {learned:candidates.map(c=>c.node),distance:distance.map(c=>c.node),
  modelOnly:rankDbtLearned(manifest,results).ranked.map(c=>c.node),
  issueAware:issues.map(c=>c.node),fused:fuseIssueLeads(candidates,issues)};
}
function targetId(node){
 const [kind,name]=node.split(':');
 return kind==='model'?'model.dt.'+name:kind==='table'?'source.dt.'+name:null;
}
export function evaluatePaired(){
 const rows=fixture.tasks.map(t=>{
  const prediction=predictDataTrace(fixture.projects[t.project],t.observed);
  const target=targetId(t.goldNode);
  const ranks=Object.fromEntries(Object.entries(prediction).map(([key,ranking])=>[key,
   target&&ranking.includes(target)?ranking.indexOf(target)+1:0]));
  return {id:t.id,project:t.project,goldNode:t.goldNode,ranks,prediction};
 });
 const metrics=Object.fromEntries(['learned','distance','modelOnly','issueAware','fused'].map(key=>{
  const ranks=rows.map(r=>r.ranks[key]);
  return [key,{total:rows.length,ranked:rows.filter(r=>r.prediction[key].length).length,
   top1:ranks.filter(n=>n===1).length,top3:ranks.filter(n=>n>0&&n<=3).length,
   meanReciprocalRank:ranks.reduce((s,n)=>s+(n?1/n:0),0)/rows.length}];
 }));
 const paired=(k,first='learned',second='distance')=>{
  const hit=n=>n>0&&n<=k;
  return {first,second,firstOnly:rows.filter(r=>hit(r.ranks[first])&&!hit(r.ranks[second])).length,
   secondOnly:rows.filter(r=>hit(r.ranks[second])&&!hit(r.ranks[first])).length,
   both:rows.filter(r=>hit(r.ranks[first])&&hit(r.ranks[second])).length};
 };
 const projects=Object.fromEntries(Object.keys(fixture.projects).map(p=>[p,{
  total:rows.filter(r=>r.project===p).length,
  top1:Object.fromEntries(Object.keys(metrics).map(k=>[k,rows.filter(r=>r.project===p&&r.ranks[k]===1).length])),
  top3:Object.fromEntries(Object.keys(metrics).map(k=>[k,rows.filter(r=>r.project===p&&r.ranks[k]>0&&r.ranks[k]<=3).length]))
 }]));
  return {scope:'Exploratory exact-node evaluation on 15 public DataTrace tasks across three projects. Static graph, symptom parsing and optional issue mentions only. No upstream agents or SQL executed. Columns and constraints cannot match. This is not official DataTrace grading. These tasks were previously inspected, so this is not a pristine held-out test.',
  source:fixture.source,gitBlobs:fixture.gitBlobs,metrics,projects,
  paired:{learnedVsDistance:{top1:paired(1),top3:paired(3)},
   fusedVsLearned:{top1:paired(1,'fused','learned'),top3:paired(3,'fused','learned')}},rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=evaluatePaired();
 if(process.argv.includes('--write'))writeFileSync(new URL('./DATATRACE-PAIRED-STUDY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({metrics:report.metrics,paired:report.paired},null,2));
}
