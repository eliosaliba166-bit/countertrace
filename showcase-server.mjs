import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {runIncidentDemo} from './incident-demo.mjs';
import {createIncidentCache} from './incident-cache.mjs';
import {auditSumProvenance,sumProvenanceExample} from './sum-provenance.mjs';
import {replayStripeConversion} from './stripe-conversion-replay.mjs';
import {triageDbt} from './dbt-triage.mjs';
import {contextDbt} from './dbt-context.mjs';
import {planDbtProbe} from './dbt-probe-plan.mjs';
import {robustDbtProbe} from './dbt-robust-probe.mjs';
import {triageRelational} from './relational-triage.mjs';
import {relationalFixture} from './relational-fixture.mjs';
import {projectionDemo} from './dbt-projection-demo.mjs';
import {pageSecurityHeaders} from './local-security.mjs';
import {paymentReviewPage,jaffleBoundaryPage} from './payment-review-page.mjs';
import {activeSqlPage} from './active-sql-page.mjs';
import {liveSqlPage} from './active-sql-live.mjs';
import {incrementalPage} from './incremental-page.mjs';
import {investigationRecord,investigationWorkspace} from './investigation-workspace.mjs';
import {renderBoundaryLab} from './boundary-lab-server.mjs';

const html=await readFile(new URL('./showcase.html',import.meta.url),'utf8');
const headers=pageSecurityHeaders(html);
const aiReviewHtml=await readFile(new URL('./dbt-ai-review.html',import.meta.url),'utf8');
const aiReviewHeaders=pageSecurityHeaders(aiReviewHtml);
const dbtManifest=JSON.parse(await readFile(new URL('./examples/dbt-manifest.json',import.meta.url),'utf8'));
const dbtResults=JSON.parse(await readFile(new URL('./examples/dbt-run-results.json',import.meta.url),'utf8'));
const projectionManifest=JSON.parse(await readFile(new URL('./examples/dbt-expectations-manifest-projection.json',import.meta.url),'utf8'));
const projectionResults=JSON.parse(await readFile(new URL('./examples/dbt-expectations-results-projection.json',import.meta.url),'utf8'));
const container=process.argv.includes('--container');
const port=Number(process.env.PORT??4282);
if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
let origin=null;
if(process.env.COUNTERTRACE_PUBLIC_ORIGIN){
 const u=new URL(process.env.COUNTERTRACE_PUBLIC_ORIGIN);
 if(u.username||u.password||u.pathname!=='/'||u.search||u.hash||
  !(u.protocol==='https:'||(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname))))
  throw Error('Configure a bare HTTPS origin or a loopback HTTP origin');
 origin=u.origin;
}
const getIncident=createIncidentCache({run:runIncidentDemo});
let replayPageCache;
const server=http.createServer({maxHeaderSize:8192},async(req,res)=>{
 for(const [name,value] of Object.entries(headers))res.setHeader(name,value);
 res.setHeader('Cache-Control','no-store');
 const reply=(status,type,body)=>{res.writeHead(status,{'Content-Type':type});res.end(body);};
 const expected=origin??'http://127.0.0.1:'+server.address().port;
 const host=new URL(expected).host;
 if(req.headers.host?.toLowerCase()!==host||req.headers['sec-fetch-site']==='cross-site'||
  (req.headers.origin!==undefined&&req.headers.origin!==expected))
  return reply(403,'text/plain','Forbidden');
 if(req.method!=='GET'||req.headers['transfer-encoding']||
  (req.headers['content-length']!==undefined&&req.headers['content-length']!=='0'))
  return reply(405,'text/plain','Method not allowed');
 if(req.url==='/')return reply(200,'text/html; charset=utf-8',html);
 if(req.url==='/boundary-lab'||req.url.startsWith('/boundary-lab?')){
  try{
   const page=await renderBoundaryLab(new URL(req.url,'http://localhost').searchParams,{showcase:true});
   for(const [name,value] of Object.entries(pageSecurityHeaders(page)))res.setHeader(name,
    name==='Content-Security-Policy'?value.replace("form-action 'none'","form-action 'self'"):value);
   return reply(200,'text/html; charset=utf-8',page);
  }catch{return reply(400,'text/plain','Invalid boundary lab options');}
 }
 if(req.url==='/boundary-evidence'){
  try{return reply(200,'application/json',await readFile(new URL('./DBT-BRANCH-INVESTIGATION-EVIDENCE.json',import.meta.url),'utf8'));}
  catch{return reply(503,'text/plain','Recorded evidence unavailable');}
 }
 const investigation=req.url.match(/^\/(investigate|investigate-record)(?:\?behavior=(append|sql-equals-replace|sql-equals-add))?$/);
 if(investigation){
  try{
   const behavior=investigation[2]??null;
   if(investigation[1]==='investigate-record')
    return reply(200,'application/json',JSON.stringify(investigationRecord(behavior)));
   const page=investigationWorkspace(behavior);
   for(const [name,value] of Object.entries(pageSecurityHeaders(page)))res.setHeader(name,value);
   return reply(200,'text/html; charset=utf-8',page);
  }catch{return reply(503,'text/plain','Local investigation unavailable');}
 }
 const incrementalMatch=req.url.match(/^\/incremental-review\?model=(append|sql-equals-replace|sql-equals-add)$/);
 if(req.url==='/incremental-review'||incrementalMatch){
  try{
   const page=incrementalPage(incrementalMatch?.[1]??null);
   for(const [name,value] of Object.entries(pageSecurityHeaders(page)))res.setHeader(name,value);
   return reply(200,'text/html; charset=utf-8',page);
  }catch{return reply(503,'text/plain','Local incremental example unavailable');}
 }
 const liveMatch=req.url.match(/^\/active-sql-live\?case=(gate_1500_2|round_dollar|unknown_validation|unknown_holdout)&step=([0-5])(&challenge=1)?$/);
 if(req.url==='/active-sql-live'||liveMatch){
  try{
   const page=liveSqlPage(liveMatch?.[1]??'gate_1500_2',Number(liveMatch?.[2]??0),!!liveMatch?.[3]);
   for(const [name,value] of Object.entries(pageSecurityHeaders(page)))res.setHeader(name,value);
   return reply(200,'text/html; charset=utf-8',page);
  }catch{return reply(503,'text/plain','Local SQL example unavailable');}
 }
 const activeCases=new Map([['/active-sql-review','gate_1500_2'],
  ...['gate_1500_2','round_dollar','unknown_validation','unknown_holdout']
   .map(name=>['/active-sql-review?case='+name,name])]);
 if(activeCases.has(req.url)){
  const page=activeSqlPage(activeCases.get(req.url));
  for(const [name,value] of Object.entries(pageSecurityHeaders(page)))res.setHeader(name,value);
  return reply(200,'text/html; charset=utf-8',page);
 }
 if(req.url==='/jaffle-boundary'){
  try{
   const page=replayPageCache??=jaffleBoundaryPage();
   for(const [name,value] of Object.entries(pageSecurityHeaders(page)))res.setHeader(name,value);
   return reply(200,'text/html; charset=utf-8',page);
  }catch{return reply(503,'text/plain','Local replay unavailable');}
 }
 const paymentCases=new Map([['/payment-review','both'],...['both','source','transform','clean','unverified']
  .map(name=>['/payment-review?case='+name,name])]);
 if(paymentCases.has(req.url)){
  const page=paymentReviewPage(paymentCases.get(req.url));
  for(const [name,value] of Object.entries(pageSecurityHeaders(page)))res.setHeader(name,value);
  return reply(200,'text/html; charset=utf-8',page);
 }
 if(req.url==='/dbt-ai-review'){
  for(const [name,value] of Object.entries(aiReviewHeaders))res.setHeader(name,value);
  return reply(200,'text/html; charset=utf-8',aiReviewHtml);
 }
 if(req.url==='/healthz')return reply(200,'application/json',JSON.stringify({status:'ready'}));
 const scenarios=new Map([['/incident-story','scale'],['/incident-story?scenario=scale','scale'],['/incident-story?scenario=conditional','conditional'],
  ['/incident-story?scenario=downstream','downstream'],['/incident-story?scenario=healthy','healthy'],
  ['/relational-story?case=duplicate','relational-duplicate'],['/relational-story?case=mixed','relational-mixed'],
  ['/relational-story?case=clean','relational-clean'],
  ['/sum-story','sum'],['/stripe-story','stripe'],['/dbt-story','dbt'],['/dbt-context-story','dbt-context'],
  ['/dbt-contrast-story','dbt-contrast'],['/dbt-plan-story','dbt-plan'],['/dbt-robust-plan-story','dbt-robust-plan'],['/dbt-projection-story','dbt-projection']]);
 if(!scenarios.has(req.url))return reply(404,'text/plain','Not found');
 const scenario=scenarios.get(req.url);
 try{
  if(scenario.startsWith('relational-')){
   const family=scenario.slice('relational-'.length),{snapshot}=relationalFixture(family,700001);
   return reply(200,'application/json',JSON.stringify({family,report:triageRelational(snapshot)}));
  }
  if(scenario==='dbt-context')return reply(200,'application/json',JSON.stringify(contextDbt(dbtManifest,dbtResults)));
  if(scenario==='dbt-contrast')return reply(200,'application/json',JSON.stringify(contextDbt(dbtManifest,dbtResults,{usePassEvidence:true})));
  if(scenario==='dbt-plan')return reply(200,'application/json',JSON.stringify(planDbtProbe(dbtManifest,dbtResults)));
  if(scenario==='dbt-robust-plan')return reply(200,'application/json',JSON.stringify(robustDbtProbe(dbtManifest,dbtResults)));
  if(scenario==='dbt-projection')return reply(200,'application/json',JSON.stringify(projectionDemo(projectionManifest,projectionResults)));
  if(scenario==='dbt')return reply(200,'application/json',JSON.stringify(triageDbt(dbtManifest,dbtResults)));
  if(scenario==='stripe'){
   const result=replayStripeConversion(true);
   return reply(200,'application/json',JSON.stringify({
    scope:'Synthetic USD replay inspired by dbt_stripe release notes. Upstream dbt is not executed.',result}));
  }
  if(scenario==='sum'){
   const input=sumProvenanceExample(),report=auditSumProvenance(input);
   return reply(200,'application/json',JSON.stringify({input,report}));
  }
  const result=await getIncident(scenario);
  return reply(200,'application/json',JSON.stringify(result));
 }catch(error){
  if(error.code==='BUSY'||error.code==='RATE_LIMIT'){
   res.setHeader('Retry-After',String(error.retryAfter));
   return reply(error.code==='BUSY'?503:429,'application/json',JSON.stringify({error:'Incident capacity reached'}));
  }
  return reply(503,'application/json',JSON.stringify({error:'Local incident unavailable'}));
 }
});
server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
server.listen(port,container?'0.0.0.0':'127.0.0.1',()=>{
 console.log('Countertrace showcase listening on port '+server.address().port);
});
