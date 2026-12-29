import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';
import {runDiff,shrinkWitness,localizeFault,agentGate,makeCertificate,checkCertificate,detectionPower,exportDbtUnitTest,exportSqlRegression} from './wave5.mjs';
import {verify} from './countertrace-api.mjs';
import {dialectGap} from './browser/dialect-guard.mjs';
const c={columns:['a'],min:0,max:100,actual:'case when a=30 then 0 else a end',expected:'a'};
test('differential mode finds changed behavior and bounds a clean result',()=>{
 assert.equal(runDiff({contract:c,oldExpression:'a',newExpression:'a+1'}).verdict,'BEHAVIOUR_CHANGED');
 assert.equal(runDiff({contract:c,oldExpression:'a',newExpression:'a'}).verdict,'NO_DIFFERENCE_FOUND_WITHIN_BUDGET');
});
test('witness shrinking preserves a discrepancy and returns a suspect',()=>{
 const w={inputs:{a:30},actual:0,expected:30};assert.equal(shrinkWitness(c,w).inputs.a,30);
 const located=localizeFault(c,w);assert.equal(located.minimalWitness.inputs.a,30);assert.equal(located.suspect,'a=30');assert.match(located.method,/neutralized CASE condition/);
});
test('counterexample exports a dbt unit test and SQL regression with safe names',()=>{
 const witness={inputs:{a:30},actual:0,expected:30};
 const yaml=exportDbtUnitTest(c,witness);assert.match(yaml,/unit_tests:/);assert.match(yaml,/model: YOUR_MODEL_NAME/);assert.match(yaml,/a: 30/);assert.match(yaml,/result: 30/);
 assert.match(exportSqlRegression(c,'case when a=30 then 0 else a end',witness),/WHERE \(case when a=30 then 0 else a end\) <> \(a\)/);
 assert.throws(()=>exportDbtUnitTest(c,witness,{modelName:'bad-name'}),/simple identifiers/);
});
test('scripted gate repairs once and rechecks the candidate',async()=>{
 const r=await agentGate({contract:c,sql:'a+1',maxRounds:3});
 assert.equal(r.verdict,'VERIFIED_WITHIN_BOUNDS');assert.equal(r.rounds.length,2);assert.equal(r.sql,'a');
});
test('certificate checker detects tampering and mutant power freezes its list',()=>{
 const cert=makeCertificate(c,'a',{state:'sampled-match',observations:[]},8);assert.equal(checkCertificate(cert).valid,true);
 assert.throws(()=>checkCertificate({...cert,expression:'a+1'}),/hash mismatch/);
 const p=detectionPower(c);assert.match(p.mutantListSha256,/^[a-f0-9]{64}$/);assert.equal(p.killed+p.survivors.length,p.total);
});
test('certificate integrity rejects edited observations, domain, budget, engine and truncated probes',()=>{
 const cert=makeCertificate(c,'a',{state:'sampled-match',observations:[{inputs:{a:3},actual:3,expected:3},{inputs:{a:4},actual:4,expected:4}]},8);
 for(const bad of [{...cert,probes:cert.probes.slice(0,1)},{...cert,probes:[{...cert.probes[0],actual:2},cert.probes[1]]},{...cert,domain:{...cert.domain,max:99}},{...cert,budget:0},{...cert,engineVersion:'other'}])assert.throws(()=>checkCertificate(bad));
});
test('independent certificate CLI replays SQLite observations and rejects broken chain and bad signature',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ct-cert-'));try{const file=path.join(dir,'cert.json');const cert=makeCertificate(c,'a',{state:'sampled-match',observations:[{inputs:{a:3},actual:3,expected:3}]},8);fs.writeFileSync(file,JSON.stringify(cert));const r=spawnSync(process.execPath,['verify-certificate.mjs',file],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).valid,true);for(const bad of [{...cert,probes:[{inputs:{a:3},actual:2,expected:3}]},{...cert,traceChain:cert.traceChain.map((x,i)=>i?x:{...x,event:{state:'TAMPERED'}})},{...cert,receipt:{...cert.receipt,signature:'AAAA'}}]){fs.writeFileSync(file,JSON.stringify(bad));assert.notEqual(spawnSync(process.execPath,['verify-certificate.mjs',file]).status,0);}}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('CLI gate, diff, power and report formats return structured outputs',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ct-cli5-'));try{const contract=path.join(dir,'contract.json'),sql=path.join(dir,'sql'),old=path.join(dir,'old'),next=path.join(dir,'new');fs.writeFileSync(contract,JSON.stringify({columns:['a'],min:0,max:100,expected:'a'}));fs.writeFileSync(sql,'case when a=50 then 0 else a end');fs.writeFileSync(old,'a');fs.writeFileSync(next,'a+1');const run=args=>spawnSync(process.execPath,['countertrace-cli.mjs',...args],{encoding:'utf8'});const gate=run(['gate','--sql',sql,'--contract',contract,'--rounds','3']);assert.equal(gate.status,0,gate.stderr);assert.equal(JSON.parse(gate.stdout).verdict,'VERIFIED_WITHIN_BOUNDS');const diff=run(['diff','--old',old,'--new',next,'--contract',contract]);assert.equal(JSON.parse(diff.stdout).verdict,'BEHAVIOUR_CHANGED');const power=run(['power','--contract',contract]);assert.ok(JSON.parse(power.stdout).mutantListSha256);const sarif=run(['check','--sql',next,'--contract',contract,'--budget','8','--sarif']);assert.equal(JSON.parse(sarif.stdout).version,'2.1.0');const junit=run(['check','--sql',next,'--contract',contract,'--budget','8','--junit']);assert.match(junit.stdout,/<testsuite/);const md=run(['check','--sql',next,'--contract',contract,'--budget','8','--markdown']);assert.match(md.stdout,/Countertrace/);const unit=run(['check','--sql',sql,'--contract',contract,'--budget','8','--dbt-test']);assert.equal(unit.status,1,unit.stderr);assert.match(unit.stdout,/unit_tests:/);assert.match(unit.stdout,/Countertrace regression/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('hostile, empty, over-budget and oversized-domain input fails with bounded messages',async()=>{
 await assert.rejects(verify({sql:'select a',contract:c,budget:8}),/Unknown column or function/i);
 await assert.rejects(verify({sql:'a',contract:{},budget:8}),/Choose one or two columns/);
 await assert.rejects(verify({sql:'a',contract:c,budget:17}),/Budget must be an integer from 1 to 16/);
 await assert.rejects(verify({sql:'a',contract:{...c,max:100000},budget:8}),/Domain must be within/);
});

test('proposer timeout falls back clearly and deterministic trace hashes repeat',async()=>{
 const timed=await verify({sql:'a+1',contract:{columns:['a'],min:0,max:100,expected:'a'},budget:4,proposer:'llm',complete:()=>new Promise(()=>{})});
 assert.ok(timed.trace.events.some(x=>String(x.fallback).includes('timed out')));
 assert.ok(timed.observations<=timed.budget);
 const input={sql:'case when a=30 then 0 else a end',contract:c,budget:8};
 const one=await verify(input),two=await verify(input);
 assert.deepEqual(one.trace.hashes,two.trace.hashes);
});
test('cross-dialect constructs produce an explicit abstention reason',async()=>{
 for(const [sql,label] of [['a/2','integer division'],["cast(a as integer)",'string-to-number cast'],['a nulls last','NULL ordering'],['date(a)','date function'],['round(a/2,0)','half-way rounding']])assert.match(dialectGap(sql,'bigquery'),new RegExp(label,'i'));
 assert.equal(dialectGap('a/2','sqlite'),null);
 const result=await verify({sql:'a/2',contract:{columns:['a'],min:0,max:100,expected:'a',targetDialect:'bigquery'},budget:8});
 assert.equal(result.verdict,'ABSTAINED');assert.match(result.reason,/dialect gap: integer division/);assert.equal(result.observations,0);
});
