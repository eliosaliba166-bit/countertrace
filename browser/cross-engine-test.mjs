import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {crossEngineCheck} from './cross-engine.mjs';

const require=createRequire(import.meta.url),init=require('./vendor/sqljs/sql-wasm.js');
const SQL=await init({wasmBinary:fs.readFileSync(new URL('./vendor/sqljs/sql-wasm.wasm',import.meta.url))});
const fixtures={payments:{columns:[{name:'customer_id',type:'INTEGER'},{name:'amount',type:'INTEGER'}],rows:[[1,40],[1,60]]},customers:{columns:[{name:'customer_id',type:'INTEGER'}],rows:[[1],[1]]}};
const buggy='select p.customer_id, sum(p.amount) as revenue from payments p join customers c on p.customer_id=c.customer_id group by p.customer_id';
const repaired='select p.customer_id, sum(p.amount) as revenue from payments p join (select distinct customer_id from customers) c on p.customer_id=c.customer_id group by p.customer_id';
test('cross-engine repair check exposes a fan-out and verifies the repaired query in both engines',async()=>{
 const failed=await crossEngineCheck(SQL,{actualSql:buggy,expectedSql:repaired,fixtures});
 assert.equal(failed.state,'COUNTEREXAMPLE_FOUND');assert.equal(failed.sqlite.actual[0].revenue,200);assert.equal(failed.sqlite.expected[0].revenue,100);assert.equal(failed.postgres.actual[0].revenue,200);assert.equal(failed.postgres.expected[0].revenue,100);
 const passed=await crossEngineCheck(SQL,{actualSql:repaired,expectedSql:repaired,fixtures});
 assert.equal(passed.state,'REPAIR_CHECK_PASSED');assert.equal(passed.sqlite.match,true);assert.equal(passed.postgres.match,true);
});
test('cross-engine checks reject writes and invalid fixture identifiers',async()=>{
 await assert.rejects(crossEngineCheck(SQL,{actualSql:'delete from payments',expectedSql:repaired,fixtures}),/read-only SELECT required/);
 await assert.rejects(crossEngineCheck(SQL,{actualSql:repaired,expectedSql:repaired,fixtures:{'x;drop table y':{columns:[],rows:[]}}}),/invalid fixture/);
});
