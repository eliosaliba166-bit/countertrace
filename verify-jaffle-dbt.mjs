import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {jaffleScenarios} from './run-jaffle-dbt.mjs';
const root=new URL('./',import.meta.url);
const report=JSON.parse(await readFile(new URL('JAFFLE-DBT-EVIDENCE.json',root)));
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=/^[a-f0-9]{64}$/;
for(const [name,hash] of Object.entries(report.hashes)){
 assert(!name.includes('..')&&!name.includes(':'),name);
 assert.equal(sha(await readFile(new URL(name,root))),hash,name);
}
assert.deepEqual(report.scenarios.map(r=>r.scenario),jaffleScenarios);
const expected={clean:'abstain','staging-scale':'review','orders-scale':'review',
 'dual-scale':'review',compensating:'abstain','compensating-upstream':'review'};
let invocations=0;
const ids=new Set();
for(const s of report.scenarios){
 assert.equal(s.outcome.state,expected[s.scenario],s.scenario);
 assert.equal(s.runs.length,1+s.outcome.observations.length);
 for(const r of s.runs){
  assert(!ids.has(r.invocationId));ids.add(r.invocationId);invocations++;
  assert.equal(r.dbtVersion,'1.10.0');assert.equal(r.adapter,'sqlite');
  assert(digest.test(r.manifestSha256)&&digest.test(r.runResultsSha256));
  for(const t of r.results){
   assert(['pass','fail'].includes(t.status));assert(digest.test(t.compiledSqlSha256));
   assert.equal(t.status==='pass',t.failures===0);
  }
 }
 for(const o of s.outcome.observations){
  const r=s.runs.find(r=>r.invocationId===o.runId);
  assert(r);assert.equal(r.results[0].id,o.test);assert.equal(r.results[0].status,o.status);
 }
 const initial=s.runs[0].results;
 assert.equal(initial.find(t=>t.id==='test.shop.orders_match_raw').status,
  ['clean','compensating','compensating-upstream'].includes(s.scenario)?'pass':'fail');
 if(s.scenario==='compensating-upstream')
  assert.equal(initial.find(t=>t.id==='test.shop.staging_matches_raw').status,'fail');
}
console.log(JSON.stringify({verified:true,scenarios:report.scenarios.length,dbtTestInvocations:invocations,
 limitation:'Checks recorded evidence consistency and source hashes; does not rerun dbt or establish independent validation.'},null,2));
