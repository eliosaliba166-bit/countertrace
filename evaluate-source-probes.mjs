import {readFileSync,writeFileSync} from 'node:fs';
import {adaptObservation} from './evaluate-datatrace.mjs';
import {planSourceEvidence} from './dbt-source-probes.mjs';
const fixture=JSON.parse(readFileSync(new URL('./DATATRACE-FIXTURE.json',import.meta.url),'utf8'));
const rows=fixture.tasks.map(t=>{
 const input=adaptObservation(fixture.projects[t.id.split('::')[0]],t.observed);
 if(!input)return {id:t.id,state:'abstain',reason:'Unsupported observation'};
 const plan=planSourceEvidence(input.manifest,input.results,{maxCandidates:100});
 const [kind,name]=t.gold.split(':');
 const target=kind==='model'?'model.dt.'+name:kind==='table'?'source.dt.'+name:null;
 return {id:t.id,state:plan.state,reason:plan.reason,
  targetInCandidates:!!target&&!!plan.candidates?.includes(target),
  recommendation:plan.recommendation?.test??null,
  worstRemaining:plan.recommendation?.worstRemaining??null,
  candidateCount:plan.candidates?.length??null,
  indistinguishable:plan.indistinguishable??[],
  evidenceRequests:plan.evidenceRequests??[]};
});
const report={
 scope:'Exploratory structural planning on 15 published controlled-fault tasks. No proposed check was executed. A split is conditional on complete propagation and correct lineage.',
 total:rows.length,proposed:rows.filter(r=>r.state==='review').length,
 abstained:rows.filter(r=>r.state==='abstain').length,
 targetInCandidates:rows.filter(r=>r.targetInCandidates).length,rows};
if(process.argv.includes('--write'))writeFileSync(new URL('./SOURCE-PROBE-EVALUATION.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({total:report.total,proposed:report.proposed,abstained:report.abstained,
 targetInCandidates:report.targetInCandidates},null,2));
