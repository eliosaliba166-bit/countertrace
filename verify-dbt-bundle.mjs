import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {runDbtEvidenceAgent} from './dbt-sqlite-agent.mjs';
const root=new URL('./',import.meta.url);
const read=n=>readFile(new URL(n,root));
const hash=b=>createHash('sha256').update(b).digest('hex');
const objectHash=o=>hash(JSON.stringify(o));
const digest=/^[a-f0-9]{64}$/;
export async function verifyDbtBundle(){
 const bundle=JSON.parse(await read('DBT-AGENT-REPLAY-BUNDLE.json'));
 assert.equal(bundle.formatVersion,1);
 for(const [name,sha] of Object.entries(bundle.sourceHashes)){
  assert.ok(/^[A-Za-z0-9_.\/-]+$/.test(name)&&!name.includes('..')&&!name.startsWith('/'));
  assert.equal(hash(await read(name)),sha,name);
 }
 assert.deepEqual(bundle.scenarios.map(s=>[s.scenario,s.upstream]),[
  ['clean',false],['staging-scale',false],['dual-scale',false],['compensating',false],['compensating',true]]);
 let invocations=0;
 for(const [i,s] of bundle.scenarios.entries()){
  const ids=new Set();
  for(const r of s.runs){
   const {manifest,results,compiled,receipt}=r;
   assert.equal(manifest.metadata.invocation_id,receipt.invocationId);
   assert.equal(results.metadata.invocation_id,receipt.invocationId);
   assert.equal(receipt.dbtVersion,'1.10.0');assert.equal(receipt.adapter,'sqlite');
   assert.ok(!ids.has(receipt.invocationId));ids.add(receipt.invocationId);invocations++;
   assert.match(receipt.originalManifestSha256,digest);assert.match(receipt.originalResultsSha256,digest);
   assert.equal(objectHash({manifest,results,compiled}),receipt.projectionSha256);
   assert.deepEqual(compiled.map(x=>x.id),results.results.map(x=>x.unique_id));
   for(const row of results.results)assert.ok(['pass','fail'].includes(row.status));
  }
  let cursor=1;
  const observe=async test=>{
   const r=s.runs[cursor++];assert.ok(r,'Missing recorded observation');
   assert.equal(r.results.results.length,1);const row=r.results.results[0];
   assert.equal(row.unique_id,test);assert.equal(r.compiled[0].id,test);
   return {test,status:row.status,runId:r.receipt.invocationId,violations:r.compiled[0].failures??0};
  };
  const replay=await runDbtEvidenceAgent(s.runs[0].manifest,s.runs[0].results,observe,{budget:3,timeoutMs:30000});
  assert.deepEqual(replay,s.outcome);assert.equal(cursor,s.runs.length);
  assert.equal(replay.state,['abstain','review','review','abstain','review'][i]);
 }
 return {verified:true,scenarios:bundle.scenarios.length,recordedInvocations:invocations,
  limitation:'Replays the recorded projections and decisions. Original artifact hashes are receipts and cannot be authenticated from projections.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
 console.log(JSON.stringify(await verifyDbtBundle(),null,2));
