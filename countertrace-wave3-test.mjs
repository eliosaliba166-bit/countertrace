import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verify,sqlRuntime} from './countertrace-api.mjs';
import {DatabaseSync} from 'node:sqlite';

const cli=fileURLToPath(new URL('./countertrace-cli.mjs',import.meta.url));
const mcp=fileURLToPath(new URL('./mcp-server.mjs',import.meta.url));
const clean={columns:['a','d'],min:0,max:10000,expected:'floor(a*(10000-d)/10000)',actual:'floor(a*(10000-d)/10000)'};
function cliRun(args){return new Promise(resolve=>{const child=spawn(process.execPath,[cli,...args],{stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',x=>stdout+=x);child.stderr.on('data',x=>stderr+=x);child.on('close',code=>resolve({code,stdout,stderr}));});}
test('CLI returns a runnable witness, clean verification and invalid-input code',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'countertrace-cli-'));
 try{
  const sql=path.join(dir,'fault.sql'),contract=path.join(dir,'contract.json');
  const guided='case when a*a=36000000 and d=2500 then 0 else floor(a*(10000-d)/10000) end';
  fs.writeFileSync(sql,guided);fs.writeFileSync(contract,JSON.stringify(clean));
  const bad=await cliRun(['check','--sql',sql,'--contract',contract,'--budget','8','--json']);
  assert.equal(bad.code,1);const out=JSON.parse(bad.stdout);assert.equal(out.verdict,'COUNTEREXAMPLE_FOUND');assert.ok(out.counterexample_sql);assert.ok(fs.existsSync(out.trace_path));
  fs.writeFileSync(sql,clean.expected);const good=await cliRun(['check','--sql',sql,'--contract',JSON.stringify(clean),'--budget','4','--json']);assert.equal(good.code,0);assert.equal(JSON.parse(good.stdout).verdict,'VERIFIED_WITHIN_BOUNDS');
  fs.writeFileSync(sql,'a/2');const dialect=await cliRun(['check','--sql',sql,'--contract',contract,'--budget','8','--dialect','bigquery','--json']);assert.equal(dialect.code,2);assert.equal(JSON.parse(dialect.stdout).verdict,'ABSTAINED');assert.match(JSON.parse(dialect.stdout).reason,/dialect gap: integer division/);
  for(const hostile of ['select a','a; drop table x','readfile(a)','a -- comment','a + secret']){
   fs.writeFileSync(sql,hostile);const malformed=await cliRun(['check','--sql',sql,'--contract',JSON.stringify(clean),'--budget','8','--json']);assert.equal(malformed.code,3,hostile);
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('MCP performs handshake, lists tools, verifies, replays trace, and rejects bad requests',async()=>{
 const child=spawn(process.execPath,[mcp],{stdio:['pipe','pipe','pipe']});let buffer='',pending=new Map(),next=0;
 child.stdout.on('data',data=>{buffer+=data;for(;;){const i=buffer.indexOf('\n');if(i<0)break;const line=buffer.slice(0,i);buffer=buffer.slice(i+1);let msg;try{msg=JSON.parse(line);}catch{continue;}if(msg.id&&pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id);}}});
 const request=(method,params)=>new Promise(resolve=>{const id=++next;pending.set(id,resolve);child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});
 try{
  assert.equal((await request('initialize',{protocolVersion:'2024-11-05'})).result.serverInfo.name,'countertrace');
  assert.ok((await request('tools/list')).result.tools.length>=5);
  const checked=await request('tools/call',{name:'verify_sql_transform',arguments:{sql:'case when a=5000 then 0 else a end',contract:clean,max_observations:8}});
  const payload=checked.result.structuredContent;assert.equal(payload.verdict,'COUNTEREXAMPLE_FOUND');assert.ok(payload.counterexample_sql);assert.match(payload.dbt_unit_test,/unit_tests:/);assert.match(payload.sql_regression,/WHERE/);assert.ok(payload.fault_localization.minimalWitness);assert.ok(payload.fault_localization.suspect);assert.match(payload.receipt.receipt.fingerprint,/^[a-f0-9]{64}$/);assert.ok(payload.receipt.policyHash);
  const SQL=await sqlRuntime();assert.equal(SQL.Database.name,'SQLiteDatabase');
  const db=new DatabaseSync(':memory:');try{const row=db.prepare(payload.counterexample_sql).get();assert.notEqual(row.actual,row.expected);}finally{db.close();}
  assert.ok((await request('tools/call',{name:'explain_trace',arguments:{trace_id:payload.trace_id}})).result.structuredContent.trace.events.length>=5);
  const intent=await request('tools/call',{name:'analyze_wave7',arguments:{mode:'intent',columns:['status','amount'],rows:[{status:'completed',amount:12}],old_expression:'amount',new_expression:'amount+1',intent:{mayChangeWhen:"status='refunded'"}}});assert.equal(intent.result.structuredContent.verdict,'PRESERVATION_VIOLATED');
  const dialect=await request('tools/call',{name:'verify_sql_transform',arguments:{sql:'a/2',contract:{columns:['a'],min:0,max:100,expected:'a'},target_dialect:'bigquery'}});assert.equal(dialect.result.structuredContent.verdict,'ABSTAINED');assert.match(dialect.result.structuredContent.reason,/dialect gap: integer division/);
  const malformed=await request('tools/call',{name:'verify_sql_transform',arguments:{sql:'a; delete from x',contract:clean}});assert.equal(malformed.result.isError,true);
  const over=await request('tools/call',{name:'verify_sql_transform',arguments:{sql:'a',contract:clean,max_observations:99}});assert.equal(over.result.isError,true);
 }finally{child.kill();await once(child,'close');}
});
test('optional proposer validates probes and records deterministic fallback',async()=>{
 const contract={columns:['a','d'],min:0,max:10000,expected:'a',actual:'case when a=6000 and d=2500 then 0 else a end'};
 const valid=await verify({sql:contract.actual,contract,budget:1,proposer:'llm',complete:async()=>'{"probes":[[6000,2500]]}'});
 assert.equal(valid.verdict,'COUNTEREXAMPLE_FOUND');assert.equal(valid.observations,1);
 for(const output of ['not json','{"probes":[[0,0],[1,1]]}','{"probes":[["DROP TABLE",0]]}']){
  const fallback=await verify({sql:contract.actual,contract,budget:1,proposer:'llm',complete:async()=>output});
  assert.equal(fallback.trace.events.some(e=>e.fallback),true);assert.ok(fallback.observations<=1);
 }
});
