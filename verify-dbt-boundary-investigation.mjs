import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL(n,import.meta.url));
const e=JSON.parse(await read('DBT-BRANCH-INVESTIGATION-EVIDENCE.json'));
const old=JSON.parse(await read('DBT-BRANCH-INVESTIGATION-30S.json'));
for(const [name,digest] of Object.entries(old.source)){
 const path=['boundary-investigator.mjs','dbt-boundary-investigation.mjs'].includes(name)?'evidence/timeout-30s-source/'+name+'.txt':name;
 assert.equal(createHash('sha256').update(await read(path)).digest('hex'),digest,path);
}
assert.equal(old.rows.length,7);
assert.equal(old.rows.filter(r=>r.outcome.termination==='tool unavailable: Tool timeout').length,4);
assert.deepEqual(Object.keys(e.source).sort(),['dbt-boundary-investigation.mjs','boundary-investigator.mjs',
 'contract-coverage-planner.mjs','dbt-feedback.mjs','run-dbt-lab.mjs','example-boundary-contract.json'].sort());
for(const [name,digest] of Object.entries(e.source))assert.equal(createHash('sha256').update(await read(name)).digest('hex'),digest,name);
const expected={clean:[], 'staging-scale':['test.shop.staging_matches_raw'],
 'orders-scale':['test.shop.orders_match_stage'],'duplicate-orders':['test.shop.orders_match_stage'],
 'dual-scale':['test.shop.staging_matches_raw'],'missing-order':['test.shop.orders_match_stage'],
 compensating:['test.shop.staging_matches_raw']};
assert.equal(e.toolTimeoutMs,150000);
assert.deepEqual(e.rows.map(r=>r.scenario).sort(),['orders-scale','duplicate-orders','missing-order','compensating'].sort());
for(const row of e.rows){
 assert.deepEqual(row.outcome.localized,expected[row.scenario],row.scenario);
 assert.equal(row.outcome.state,row.scenario==='clean'?'observed':'review',row.scenario);
 assert.ok(row.runs.length>=2&&row.runs.length<=3);
 assert.deepEqual(row.runs[0].results.map(r=>r.id).sort(),['test.shop.orders_match_raw','test.shop.raw_valid'].sort());
 assert.equal(row.outcome.observations.length,row.runs.length-1);
 const ids=new Set();
 for(const run of row.runs){
  assert.ok(run.invocationId&&!ids.has(run.invocationId));ids.add(run.invocationId);
  assert.match(run.manifestSha256,/^[a-f0-9]{64}$/);assert.match(run.resultsSha256,/^[a-f0-9]{64}$/);
  assert.equal(run.dbtVersion,'1.10.0');assert.equal(run.adapter,'sqlite');
  for(const result of run.results)assert.match(result.compiledSqlSha256,/^[a-f0-9]{64}$/);
 }
 for(const o of row.outcome.observations){
  const receipt=row.runs.find(r=>r.invocationId===o.runId);
  assert.ok(receipt);assert.equal(receipt.results.length,1);
  assert.equal(receipt.results[0].id,o.test);assert.equal(receipt.results[0].status,o.status);
 }
 if(row.scenario==='compensating')assert.equal(row.runs[0].results.find(r=>r.id==='test.shop.orders_match_raw').status,'pass');
}
console.log('Verified local dbt boundary receipts for '+e.rows.length+' scenarios');
