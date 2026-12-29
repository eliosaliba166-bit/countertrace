import {DatabaseSync} from 'node:sqlite';
import {applyDbtFeedback} from './dbt-feedback.mjs';
import {guardedLearnedDbtProbe} from './dbt-open-set-guard.mjs';
import {rankDbtLearned} from './dbt-learned-rank.mjs';
const tests={
 'test.shop.orders_match_raw':['model.shop.orders','source.shop.raw_payments'],
 'test.shop.staging_matches_raw':['model.shop.stg_payments','source.shop.raw_payments'],
 'test.shop.orders_match_stage':['model.shop.orders','model.shop.stg_payments'],
 'test.shop.orders_unique':['model.shop.orders'],
 'test.shop.staging_unique':['model.shop.stg_payments'],
 'test.shop.orders_nonnegative':['model.shop.orders'],
 'test.shop.staging_nonnegative':['model.shop.stg_payments'],
 'test.shop.raw_valid':['source.shop.raw_payments']
};
const grouped=t=>`select order_id,cents,count(*) multiplicity from ${t} group by order_id,cents`;
const equal=(a,b)=>`select count(*) n from (
 select * from (${grouped(a)} except ${grouped(b)})
 union all select * from (${grouped(b)} except ${grouped(a)}))`;
const sql={
 'test.shop.orders_match_raw':equal('orders','raw'),
 'test.shop.staging_matches_raw':equal('staging','raw'),
 'test.shop.orders_match_stage':equal('orders','staging'),
 'test.shop.orders_unique':'select count(*) n from (select order_id from orders group by order_id having count(*)>1)',
 'test.shop.staging_unique':'select count(*) n from (select order_id from staging group by order_id having count(*)>1)',
 'test.shop.orders_nonnegative':'select count(*) n from orders where cents<0',
 'test.shop.staging_nonnegative':'select count(*) n from staging where cents<0',
 'test.shop.raw_valid':'select count(*) n from raw where cents<0 or order_id is null'
};
export const scenarios=['clean','staging-scale','orders-scale','duplicate-orders',
 'dual-scale','missing-order','compensating','compensating-upstream-check','invalid-source'];
// Restrict this demo's tool catalog to boundary comparisons. Generic validity
// checks can be uninformative for scale and multiplicity faults.
const planningTests=new Set(['test.shop.orders_match_raw','test.shop.raw_valid',
 'test.shop.staging_matches_raw','test.shop.orders_match_stage']);
const boundaryTests=['test.shop.staging_matches_raw','test.shop.orders_match_stage'];
function planningManifest(manifest){
 return {...manifest,nodes:Object.fromEntries(Object.entries(manifest.nodes)
  .filter(([id,node])=>node.resource_type!=='test'||planningTests.has(id)))};
}
export function createSqliteIncident(scenario){
 if(!scenarios.includes(scenario))throw Error('Unknown local scenario');
 const db=new DatabaseSync(':memory:');
 db.exec('create table raw(order_id integer not null,cents integer not null);create table staging(order_id integer,cents integer);create table orders(order_id integer,cents integer)');
 const insert=db.prepare('insert into raw values(?,?)');
 for(let i=1;i<=24;i++)insert.run(i,100+i*37);
 if(scenario==='invalid-source')db.exec('update raw set cents=-1 where order_id=1');
 const scaledStage=['staging-scale','dual-scale','compensating','compensating-upstream-check'].includes(scenario);
 db.exec('insert into staging select order_id,cents'+(scaledStage?'*10':'')+' from raw');
 const factor=scenario==='orders-scale'?'*10':scenario==='dual-scale'?'*2':
  ['compensating','compensating-upstream-check'].includes(scenario)?'/10':'';
 db.exec('insert into orders select order_id,cents'+factor+' from staging'+(scenario==='missing-order'?' where order_id<>1':''));
 if(scenario==='duplicate-orders')db.exec('insert into orders select order_id,cents from staging where order_id%3=0');
 const nodes={
  'model.shop.stg_payments':{resource_type:'model',depends_on:{nodes:['source.shop.raw_payments']}},
  'model.shop.orders':{resource_type:'model',depends_on:{nodes:['model.shop.stg_payments']}}
 };
 for(const [id,deps] of Object.entries(tests))nodes[id]={resource_type:'test',depends_on:{nodes:deps}};
 const metadata={invocation_id:'local-'+scenario};
 const manifest={metadata,nodes,sources:{'source.shop.raw_payments':{resource_type:'source'}}};
 const observe=id=>{
  if(!Object.hasOwn(sql,id))throw Error('Test is outside the local allowlist');
  const violations=db.prepare(sql[id]).get().n;
  return {test:id,status:violations?'fail':'pass',runId:'probe-'+scenario,violations};
 };
 const initial=['test.shop.orders_match_raw','test.shop.raw_valid',
  ...(scenario==='compensating-upstream-check'?['test.shop.staging_matches_raw']:[])].map(id=>{
  const r=observe(id);return {unique_id:id,status:r.status};
 });
 return {manifest,results:{metadata,results:initial},observe,close:()=>db.close()};
}
// The observer is supplied by the caller. Only allowlisted test IDs may be
// requested. No SQL or remediation is executed by the agent itself.
export async function runDbtEvidenceAgent(manifest,results,observe,{budget=3,timeoutMs=2000}={}){
 if(typeof observe!=='function'||!Number.isInteger(budget)||budget<0||budget>8||
  !Number.isInteger(timeoutMs)||timeoutMs<10||timeoutMs>30000)throw Error('Invalid agent options');
 const base=applyDbtFeedback(manifest,results,null),observations=[],trace=[];
 let decision=null;
 for(let i=0;i<=budget;i++){
  const feedback={manifestSha256:base.manifestSha256,incidentResultsSha256:base.incidentResultsSha256,observations};
  const view=applyDbtFeedback(manifest,results,feedback).results;
  decision=guardedLearnedDbtProbe(planningManifest(manifest),view);
  let test=decision.recommendation?.test,policy='learned';
  // Dependency reachability cannot distinguish two boundaries sharing the
  // same ancestors. A fixed read-only boundary check supplies direct evidence.
  const relevantFailure=view.results.some(r=>r.status==='fail'&&
   ['test.shop.orders_match_raw',...boundaryTests].includes(r.unique_id));
  if(!test&&relevantFailure){
   test=boundaryTests.find(id=>!view.results.some(r=>r.unique_id===id));
   policy='boundary fallback';
  }
  trace.push({stage:'plan',test:test??null,guard:decision.guard.state,policy:test?policy:null});
  if(!test){
   const discrepancies=boundaryTests.filter(id=>view.results.some(r=>r.unique_id===id&&r.status==='fail'));
   return {state:discrepancies.length?'review':'abstain',
    reason:discrepancies.length?'Observed boundary discrepancies require review':
     relevantFailure?'Insufficient evidence to localize a discrepancy':'No relevant discrepancy observed in supplied checks',
    discrepancies,observations,trace};
  }
  if(i===budget)return {state:'budget',reason:'Observation budget exhausted',observations,trace};
  if(!Object.hasOwn(tests,test)||manifest.nodes?.[test]?.resource_type!=='test')
   return {state:'abstain',reason:'Proposed test is outside the local allowlist or manifest',observations,trace};
  let timer;const controller=new AbortController();
  try{
   const r=await Promise.race([Promise.resolve().then(()=>observe(test,{signal:controller.signal})),
    new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Tool timeout'));},timeoutMs);})]);
   if(r?.test!==test)throw Error('Tool returned a different test');
   const next={test,status:r.status,runId:r.runId};
   applyDbtFeedback(manifest,results,{...feedback,observations:[...observations,next]});
   observations.push(next);trace.push({stage:'observation',test,status:r.status,
    ...(Number.isSafeInteger(r.violations)&&r.violations>=0?{violations:r.violations}:{})});
  }catch(e){return {state:'abstain',reason:String(e.message).slice(0,160),observations,trace};}
  finally{clearTimeout(timer);}
 }
}
export async function runLocalDbtScenario(scenario,budget=3){
 const incident=createSqliteIncident(scenario);
 try{
  const result=await runDbtEvidenceAgent(incident.manifest,incident.results,incident.observe,{budget});
  const base=applyDbtFeedback(incident.manifest,incident.results,null);
  const view=applyDbtFeedback(incident.manifest,incident.results,{manifestSha256:base.manifestSha256,
   incidentResultsSha256:base.incidentResultsSha256,observations:result.observations}).results;
  const ranking=rankDbtLearned(incident.manifest,view).ranked.map(r=>({node:r.node,score:r.score}));
  const status=id=>view.results.find(r=>r.unique_id===id)?.status??'unobserved';
  const boundaries=[{boundary:'raw → staging',status:status('test.shop.staging_matches_raw')},
   {boundary:'staging → orders',status:status('test.shop.orders_match_stage')}];
  return {scenario,...result,initial:incident.results.results,boundaries,ranking,
   scope:'In-memory SQLite multiset checks on synthetic data. Boundary discrepancies do not prove root cause. No changes applied.'};
 }finally{incident.close();}
}
