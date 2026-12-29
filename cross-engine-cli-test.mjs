import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('CLI cross-engine command uses the vendored PGlite package and returns both engine results',()=>{
 const dir=mkdtempSync(join(tmpdir(),'countertrace-pglite-cli-'));
 try{
  const actual=join(dir,'candidate.sql'),expected=join(dir,'reference.sql'),fixtures=join(dir,'fixtures.json');
  writeFileSync(actual,'select p.customer_id, sum(p.amount) as revenue from payments p join customers c on p.customer_id=c.customer_id group by p.customer_id');
  writeFileSync(expected,'select p.customer_id, sum(p.amount) as revenue from payments p join (select distinct customer_id from customers) c on p.customer_id=c.customer_id group by p.customer_id');
  writeFileSync(fixtures,JSON.stringify({payments:{columns:[{name:'customer_id',type:'INTEGER'},{name:'amount',type:'INTEGER'}],rows:[[1,40],[1,60]]},customers:{columns:[{name:'customer_id',type:'INTEGER'}],rows:[[1],[1]]}}));
  const run=()=>spawnSync(process.execPath,['countertrace-cli.mjs','cross-engine','--sql',actual,'--expected',expected,'--fixtures',fixtures],{encoding:'utf8',timeout:60000});
  const failed=run();assert.equal(failed.status,1,failed.stderr);const result=JSON.parse(failed.stdout);assert.equal(result.state,'COUNTEREXAMPLE_FOUND');assert.equal(result.postgres.actual[0].revenue,200);assert.equal(result.sqlite.actual[0].revenue,200);
  writeFileSync(actual,readFileSync(expected,'utf8'));
  const passed=run();assert.equal(passed.status,0,passed.stderr);assert.equal(JSON.parse(passed.stdout).state,'REPAIR_CHECK_PASSED');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
