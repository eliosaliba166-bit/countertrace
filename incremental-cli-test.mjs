import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('CLI reverify persists and reuses a content-bound cache',()=>{
 const dir=mkdtempSync(join(tmpdir(),'countertrace-reverify-'));
 try{
  const input=join(dir,'models.json'),cache=join(dir,'cache.json'),fixture={payments:{columns:[{name:'amount',type:'INTEGER'}],rows:[[10],[20]]}},models=Array.from({length:3},(_,i)=>({id:`model-${i}`,sql:'select sum(amount) as total from payments',expectedSql:'select sum(amount) as total from payments',fixtures:fixture}));
  const invoke=(extra=[])=>spawnSync(process.execPath,['countertrace-cli.mjs','reverify','--input',input,...extra],{encoding:'utf8'});
  writeFileSync(input,JSON.stringify({models}));const first=invoke(['--out',cache]);assert.equal(first.status,0,first.stderr);assert.equal(JSON.parse(first.stdout).checked,3);
  const second=invoke(['--cache',cache,'--out',cache]);assert.equal(second.status,0,second.stderr);assert.equal(JSON.parse(second.stdout).reused,3);
  models[1]={...models[1],sql:'select sum(amount)+1 as total from payments'};writeFileSync(input,JSON.stringify({models}));const third=invoke(['--cache',cache,'--out',cache]);assert.equal(third.status,1,third.stderr);const result=JSON.parse(third.stdout);assert.equal(result.checked,1);assert.equal(result.reused,2);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
