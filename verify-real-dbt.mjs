import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL(n,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const report=JSON.parse(await read('REAL-DBT-AGENT-EVIDENCE.json'));
for(const [name,digest] of Object.entries(report.sourceHashes))assert.equal(hash(await read(name)),digest,name);
assert.deepEqual(report.results.map(r=>[r.scenario,r.upstreamCheck]),[
 ['clean',false],['staging-scale',false],['orders-scale',false],['duplicate-orders',false],
 ['dual-scale',false],['compensating',false],['compensating',true]]);
const expected=['abstain','review','review','review','review','abstain','review'];
for(const [i,r] of report.results.entries()){
 assert.equal(r.outcome.state,expected[i]);assert.ok(r.runs.length>=1&&r.runs.length<=4);
 assert.equal(new Set(r.runs.map(x=>x.invocationId)).size,r.runs.length);
 for(const run of r.runs){
  assert.equal(run.dbtVersion,'1.10.0');
  assert.match(run.manifestSha256,/^[a-f0-9]{64}$/);assert.match(run.runResultsSha256,/^[a-f0-9]{64}$/);
  for(const t of run.results){assert.ok(['pass','fail'].includes(t.status));assert.match(t.compiledSqlSha256,/^[a-f0-9]{64}$/);}
 }
 assert.equal(r.outcome.observations.length,r.runs.length-1);
}
assert.deepEqual(report.results[0].runs[0].results.map(x=>[x.id,x.status]),
 report.results[5].runs[0].results.map(x=>[x.id,x.status]));
assert.deepEqual(report.results[4].outcome.discrepancies,['test.shop.staging_matches_raw','test.shop.orders_match_stage']);
console.log('Verified recorded dbt evidence structure and source hashes. This does not rerun dbt.');
