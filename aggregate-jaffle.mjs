// Execute pinned upstream dbt SQL in SQLite with a narrow, explicit Jinja
// expansion. This compatibility harness does not run dbt or DuckDB.
import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {parseCsv} from './cohort-audit.mjs';
import {auditOrderAggregates,paymentMethods} from './aggregate-audit.mjs';
import {recordedClose} from './core.mjs';
import {selectSqlScaleCandidate} from './sql-scale-search.mjs';
import {incidentScenarios} from './incident-scenarios.mjs';
import {classifyEvidence} from './fault-model.mjs';
import {auditLineage} from './lineage.mjs';
import {assessSqlReviewPolicy} from './sql-review-policy.mjs';
import {checkJaffleOrderSchema} from './jaffle-schema-check.mjs';

const blobs={
 'LICENSE':'8dada3edaf50dbc082c9a125058f25def75e625a',
 'models-orders.sql':'cbb293491182131b5f630e619bcb74a70f08deda',
 'models-staging-stg_orders.sql':'a654dcb9474a783aa8cb0aee566e87d9ad185421',
 'models-staging-stg_payments.sql':'700cf7f4f657b7c42c679699d0005f97cec52f4b',
 'seeds-raw_orders.csv':'7c2be078882c545e662356f865c0d3ca03060a80',
 'seeds-raw_payments.csv':'a587baab5955d158a8892e0f79c3ace43d372828'};
const source={};
for(const [name,sha] of Object.entries(blobs)){
 const bytes=await readFile(new URL('./vendor/jaffle-shop/'+name,import.meta.url));
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha,'Blob mismatch '+name);
 source[name]=bytes.toString('utf8');
}
function compile(sql){
 sql=sql.replace(/\{#-?[\s\S]*?-?#\}/g,'');
 sql=sql.replace(/\{% set payment_methods = \['credit_card', 'coupon', 'bank_transfer', 'gift_card'\] %\}/g,'');
 let loops=0;
 sql=sql.replace(/\{%-?\s*for payment_method in payment_methods\s*-?%\}([\s\S]*?)\{%-?\s*endfor\s*-?%\}/g,(_,body)=>{
  loops++;return paymentMethods.map(m=>body.replace(/\{\{ payment_method \}\}/g,m)).join('');
 });
 for(const name of ['raw_orders','raw_payments','stg_orders','stg_payments'])
  sql=sql.replaceAll(`{{ ref('${name}') }}`,name);
 if(/[{}]/.test(sql)||(!loops&&sql.includes('payment_method in')))throw Error('Unsupported Jinja in pinned SQL');
 return sql;
}
function records(name,header){
 const rows=parseCsv(source[name]);assert.deepEqual(rows.shift(),header);
 return rows.map(row=>{assert.equal(row.length,header.length);return row;});
}
export async function runAggregateJaffle(){
 const orders=records('seeds-raw_orders.csv',['id','user_id','order_date','status']);
 const payments=records('seeds-raw_payments.csv',['id','order_id','payment_method','amount']);
 for(const [id,user] of orders)assert.ok(Number.isSafeInteger(+id)&&Number.isSafeInteger(+user));
 for(const [id,order,,amount] of payments)assert.ok([id,order,amount].every(v=>Number.isSafeInteger(+v)));
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table raw_orders(id integer,user_id integer,order_date text,status text);'+
   'create table raw_payments(id integer,order_id integer,payment_method text,amount real)');
  const putOrder=db.prepare('insert into raw_orders values(?,?,?,?)');
  const putPayment=db.prepare('insert into raw_payments values(?,?,?,?)');
  for(const [id,user,date,status] of orders)putOrder.run(+id,+user,date,status);
  for(const [id,order,method,cents] of payments)putPayment.run(+id,+order,method,+cents);
  db.exec('create view stg_orders as '+compile(source['models-staging-stg_orders.sql']));
  db.exec('create view stg_payments as '+compile(source['models-staging-stg_payments.sql']));
  const sql=compile(source['models-orders.sql']);
  const normalize=rows=>rows.map(r=>({id:String(r.order_id),total:r.amount,
   methods:Object.fromEntries(paymentMethods.map(m=>[m,r[m+'_amount']]))}));
  const input={orders:orders.map(r=>r[0]),payments:payments.map(([id,orderId,method,cents])=>({id,orderId,method,cents:+cents}))};
  const actualRows=db.prepare(sql).all(),actual=normalize(actualRows);
  const clean=auditOrderAggregates({...input,outputs:actual});
  // Apply a local scale error to all monetary columns in a SQL wrapper.
  // The upstream schema tests check presence and categories, not unit meaning.
  const methodColumns=paymentMethods.map(m=>m+'_amount');
  const scaledRows=db.prepare(`select order_id,customer_id,status,amount * 10 as amount,
   ${methodColumns.map(m=>m+' * 10 as '+m).join(', ')} from (${sql})`).all();
  const schemaComparison={source:'https://github.com/dbt-labs/jaffle_shop_duckdb/blob/duckdb/models/schema.yml',
   scope:'Locally translated subset of upstream schema checks. The customer relationship test and dbt execution are excluded.',
   clean:checkJaffleOrderSchema(actualRows),scaled:checkJaffleOrderSchema(scaledRows),
   scaledContract:auditOrderAggregates({...input,outputs:normalize(scaledRows)})};
  const eligible=actual.filter(r=>r.total!==null).slice(0,2);assert.equal(eligible.length,2);
  // A local wrapper introduces equal and opposite order-total errors.
  const mutation=`select order_id, ${paymentMethods.map(m=>m+'_amount').join(', ')},
   amount + case when order_id=? then 1 when order_id=? then -1 else 0 end as amount from (${sql})`;
  const changed=normalize(db.prepare(mutation).all(+eligible[0].id,+eligible[1].id));
  const mutated=auditOrderAggregates({...input,outputs:changed});
  assert.equal(clean.requiresHumanReview,false);
  assert.equal(mutated.totalViolations,2);assert.equal(mutated.aggregateMasksViolations,true);
  return {source:'https://github.com/dbt-labs/jaffle_shop_duckdb/tree/duckdb',blobs,
   scope:'Pinned upstream staging and orders SQL executed in SQLite after narrow Jinja expansion. Seeds are fictional. The wrapper mutation is local. No dbt or DuckDB execution.',
   clean,schemaComparison,mutation:{orderIds:eligible.map(r=>r.id),audit:mutated}};
 }finally{db.close();}
}

// A single local incident, including an actual SQL correction and rollback.
// The injected fault is a known fixture. Candidate SQL is selected from a
// bounded divisor search using only training rows, then checked on holdouts.
export function runIncidentStory({scenario='scale',classify=classifyEvidence}={}){
 if(!incidentScenarios.includes(scenario))throw Error('Unknown incident scenario');
 const started=performance.now(),trace=[];
 let schemaEvidence=null;
 const record=(step,status,detail)=>trace.push({step,status,detail,
  elapsedMs:Math.round((performance.now()-started)*100)/100});
 const finish=result=>({...result,trace,...(schemaEvidence?{schemaEvidence}:{})});
 const orders=records('seeds-raw_orders.csv',['id','user_id','order_date','status']);
 const payments=records('seeds-raw_payments.csv',['id','order_id','payment_method','amount']);
 const staging=compile(source['models-staging-stg_payments.sql']);
 assert.equal(staging.split('amount / 100').length,2);
 const broken=['healthy','downstream'].includes(scenario)?staging:staging.replace('amount / 100',
  scenario==='conditional'?'amount / 10 + case when id > 100 then 1 else 0 end':'amount / 10');
 const orderSql=compile(source['models-orders.sql']);
 // This fixture changes only the final order total, leaving payment staging intact.
 const finalSql=scenario==='downstream'?`select order_id, ${paymentMethods.map(m=>m+'_amount').join(', ')},
  amount + case when order_id=1 then 1 else 0 end as amount from (${orderSql})`:orderSql;
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table raw_orders(id integer,user_id integer,order_date text,status text);'+
   'create table raw_payments(id integer,order_id integer,payment_method text,amount real)');
  const putOrder=db.prepare('insert into raw_orders values(?,?,?,?)');
  const putPayment=db.prepare('insert into raw_payments values(?,?,?,?)');
  for(const [id,user,date,status] of orders)putOrder.run(+id,+user,date,status);
  for(const [id,order,method,cents] of payments)putPayment.run(+id,+order,method,+cents);
  db.exec('create view stg_orders as '+compile(source['models-staging-stg_orders.sql']));
  db.exec('create view stg_payments as '+broken);
  const input={orders:orders.map(r=>r[0]),payments:payments.map(([id,orderId,method,cents])=>({id,orderId,method,cents:+cents}))};
  const outputs=()=>db.prepare(finalSql).all().map(r=>({id:String(r.order_id),total:r.amount,
   methods:Object.fromEntries(paymentMethods.map(m=>[m,r[m+'_amount']]))}));
  const stage=db.prepare('select payment_id,amount from stg_payments order by payment_id').all();
  const raw=new Map(input.payments.map(p=>[+p.id,p.cents]));
  const scope='Local SQLite incident with pinned upstream SQL and fictional Jaffle seeds. Faults are injected locally. No production change is applied.';
  if(stage.some(r=>!raw.has(r.payment_id))||new Set(stage.map(r=>r.payment_id)).size!==stage.length){
   record('Lineage inspection','abstain','Unknown or duplicate payment IDs');
   return finish({scenario,state:'abstain',scope,stage:'stg_payments',before:{orders:0,totalViolations:0},
    diagnosis:{reason:'Resolve invalid payment identities before review',model:{state:'not run',label:null}},candidate:null,rollback:null});
  }
  const sourceRows=db.prepare('select id,amount from raw_payments order by id').all();
  const lineage=auditLineage({stages:[
   {name:'raw_payments',scale:1,offset:0,rows:sourceRows.map(r=>({id:String(r.id),input:r.amount,output:r.amount}))},
   {name:'stg_payments',scale:.01,offset:0,rows:stage.map(r=>({id:String(r.payment_id),input:raw.get(r.payment_id),output:r.amount}))}
  ]});
  const lineageEvidence={firstObservedDivergence:lineage.firstObservedDivergence,
   stages:lineage.stages.map(s=>({name:s.name,counts:s.counts}))};
  record('Lineage routing',lineage.firstObservedDivergence?'divergence':'passed',
   lineage.firstObservedDivergence??'No stage divergence observed');
  const rows=stage.map(r=>({id:r.payment_id,observed:r.amount,expected:raw.get(r.payment_id)/100}));
  const before=auditOrderAggregates({...input,outputs:outputs()});
  schemaEvidence={...checkJaffleOrderSchema(db.prepare(finalSql).all()),
   scope:'Translated upstream schema subset. Relationship checks and dbt execution are excluded.'};
  const witness=rows.find(r=>!recordedClose(r.observed,r.expected));
  record('Contract inspection',witness||before.requiresHumanReview?'violation':'passed',
   rows.length+' payment rows inspected');
  if(lineage.stages.some(s=>s.counts.missingSourceIds||s.counts.unexpectedIds||s.counts.linkMismatches||s.counts.missingPreviousIds)||
   (lineage.firstObservedDivergence&&lineage.firstObservedDivergence!=='stg_payments')){
   record('Review policy','abstain','Unsupported or incomplete lineage');
   return finish({scenario,state:'abstain',scope,stage:lineage.firstObservedDivergence??'stg_payments',lineage:lineageEvidence,
    before:{orders:before.orders,totalViolations:before.totalViolations},diagnosis:{reason:'Resolve incomplete or unsupported lineage before review',
     model:{state:'not run',label:null}},candidate:null,rollback:null});
  }
  if(!witness&& !before.requiresHumanReview)return finish({scenario,state:'complete',scope,
   stage:'stg_payments',lineage:lineageEvidence,before:{orders:before.orders,totalViolations:before.totalViolations},
   diagnosis:{reason:'Recorded stage and order contracts match',model:{state:'no fault observed',label:null}},candidate:null,rollback:null});
  if(!witness&&before.requiresHumanReview){
   record('Review policy','abstain','Failure occurs outside the supported payment stage');
   return finish({scenario,state:'abstain',scope,stage:'order aggregation',lineage:lineageEvidence,
    before:{orders:before.orders,totalViolations:before.totalViolations},
    aggregateWitnesses:before.witnesses.slice(0,5),
    diagnosis:{reason:'Order aggregation failed while payment staging passed',model:{state:'not run',label:null}},
    candidate:null,rollback:null});
  }
  const training=rows.filter(r=>r.id%3!==0);
  let model;
  try{
   model=classify({a:.01,b:0},{violations:training.filter(r=>!recordedClose(r.observed,r.expected)).length,
    holdout:training.map(r=>({x:raw.get(r.id),observed:r.observed}))});
   if(!model||typeof model.state!=='string')throw Error('Invalid model response');
  }catch{model={state:'unavailable',label:null};}
  record('Model advisory',model.state,model.label??'No supported label');
  const selection=selectSqlScaleCandidate(db,broken,raw,{approvedSql:staging});
  record('SQL candidate checks',selection.state,selection.reason??selection.holdoutMatches+' holdout matches');
  if(selection.state!=='review')return finish({scenario,state:'abstain',scope,stage:'stg_payments',witness,lineage:lineageEvidence,
   before:{orders:before.orders,totalViolations:before.totalViolations},
   diagnosis:{reason:selection.reason,candidates:selection.candidates,model},candidate:null,rollback:null});
  const policy=assessSqlReviewPolicy({model,selection,approvedSql:staging,contract:{a:.01,b:0},
   trainingRows:training.map(r=>({x:raw.get(r.id),observed:r.observed}))});
  if(!policy.allowed){
   record('Review policy','abstain','No permitted advisory or exact-restoration fallback');
   return finish({scenario,state:'abstain',scope,stage:'stg_payments',witness,lineage:lineageEvidence,
    before:{orders:before.orders,totalViolations:before.totalViolations},
    diagnosis:{reason:policy.reason,model},candidate:null,rollback:null});
  }
  record('Review policy','passed',policy.reason);
  const factor=selection.current/selection.divisor;
  let repaired,afterRollback;
  db.exec('savepoint candidate_review');
  try{
   db.exec('drop view stg_payments');
   db.exec('create view stg_payments as '+selection.sql);
   repaired=auditOrderAggregates({...input,outputs:outputs()});
   assert.equal(repaired.requiresHumanReview,false);
   record('Sandbox replay','passed',repaired.totalViolations+' order-total violations');
  }finally{db.exec('rollback to candidate_review; release candidate_review');}
  afterRollback=auditOrderAggregates({...input,outputs:outputs()});
  assert.equal(afterRollback.totalViolations,before.totalViolations);
  record('Rollback','restored',afterRollback.totalViolations+' original violations');
  return finish({scenario,state:'review',scope,
   source:'https://github.com/dbt-labs/jaffle_shop_duckdb',stage:'stg_payments',
   witness:rows.find(r=>!recordedClose(r.observed,r.expected)),lineage:lineageEvidence,
   diagnosis:{candidateFactor:factor,trainingRows:selection.trainingRows,holdoutRows:selection.holdoutRows,
    holdoutMatches:selection.holdoutMatches,candidates:selection.candidates,model},
   before:{orders:before.orders,totalViolations:before.totalViolations},
   candidate:{sourceChange:'amount / '+selection.current+' → amount / '+selection.divisor,totalViolations:repaired.totalViolations,
    methodViolations:repaired.methodViolations,requiresHumanApproval:true},
   rollback:{totalViolations:afterRollback.totalViolations,restored:afterRollback.totalViolations===before.totalViolations}});
 }finally{db.close();}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const result=await runAggregateJaffle();console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--save'))await writeFile(new URL('./AGGREGATE-JAFFLE-EVIDENCE.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
}
