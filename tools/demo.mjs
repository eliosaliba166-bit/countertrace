#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {agentGate,makeCertificate} from '../wave5.mjs';
import {verify} from '../countertrace-api.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const contract={columns:['a','d'],min:0,max:10000,expected:'floor(a*(10000-d)/10000)'};
const wrong='case when a*a=36000000 and d=2500 then 0 else floor(a*(10000-d)/10000) end';
const gate=await agentGate({contract,sql:wrong,maxRounds:3});
const first=gate.rounds[0];
console.log(`blocked: ${first.verdict}${first.counterexample?` at ${JSON.stringify(first.counterexample)}`:''}`);
console.log(`repaired: ${gate.sql}`);
console.log(`re-checked: ${gate.verdict}`);
if(gate.verdict!=='VERIFIED_WITHIN_BOUNDS')process.exitCode=1;
else {
 const checked=await verify({sql:gate.sql,contract,budget:8});
 const certificate=makeCertificate(contract,gate.sql,{state:checked.result.state,observations:checked.result.observations},checked.budget);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'countertrace-demo-'));
 try {const file=path.join(dir,'certificate.json');fs.writeFileSync(file,JSON.stringify(certificate,null,2));console.log('certificate written: temporary local file');const run=spawnSync(process.execPath,[path.join(root,'verify-certificate.mjs'),file],{encoding:'utf8'});let result;try{result=JSON.parse(run.stdout)}catch{throw Error(`Certificate checker failed: ${run.stderr||run.stdout}`)}console.log(`certificate checked: ${result.valid?'valid':'invalid'} (${result.probes} recorded probes)`);if(run.status!==0||!result.valid)process.exitCode=1;}
 finally {fs.rmSync(dir,{recursive:true,force:true});}
}
