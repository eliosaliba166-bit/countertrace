import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Additional outcomes are caller-supplied observations from separate runs.
// The derived view is never represented as an original dbt artifact.
export function applyDbtFeedback(manifest,results,feedback){
 const manifestSha256=hash(manifest),incidentResultsSha256=hash(results);
 if(feedback==null)return {results,manifestSha256,incidentResultsSha256,added:[]};
 if(typeof feedback!=='object'||feedback.manifestSha256!==manifestSha256||
  feedback.incidentResultsSha256!==incidentResultsSha256)throw Error('Feedback fingerprints do not match this incident');
 if(!Array.isArray(feedback.observations)||feedback.observations.length>12||
  !Array.isArray(results?.results))throw Error('Expected at most 12 feedback observations');
 const seen=new Set(results.results.map(r=>r.unique_id)),added=[];
 for(const o of feedback.observations){
  if(!o||typeof o.test!=='string'||manifest?.nodes?.[o.test]?.resource_type!=='test'||
   !['pass','fail'].includes(o.status)||typeof o.runId!=='string'||!o.runId.trim()||o.runId.length>100||
   o.runId===results.metadata?.invocation_id||
   seen.has(o.test))throw Error('Feedback requires a new manifest test, pass/fail and a separate run ID');
  seen.add(o.test);added.push({test:o.test,status:o.status,runId:o.runId});
 }
 const derived={...results,results:[...results.results,...added.map(o=>({unique_id:o.test,status:o.status}))]};
 return {results:derived,manifestSha256,incidentResultsSha256,added};
}
