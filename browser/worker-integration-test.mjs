import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {checkRelationalCertificate} from '../relational-contract.mjs';
const root=new URL('./',import.meta.url),read=n=>readFileSync(new URL(n,root));
async function run(data){
 const requests=[];let receive;
 const reply=new Promise(resolve=>{receive=resolve;});
 const sandbox={URL,WebAssembly,TextDecoder,TextEncoder,Response,Request,Headers,Uint8Array,ArrayBuffer,crypto:webcrypto,
  setTimeout,clearTimeout,console,atob,btoa,
  performance:{getEntriesByType:()=>requests.map(name=>({name}))},
  location:{href:'http://127.0.0.1:4291/worker.js'},
  postMessage:receive,
  fetch:async url=>{
   const name=String(url);requests.push(name);
   if(name!=='http://127.0.0.1:4291/vendor/sqljs/sql-wasm.wasm')throw Error('Unexpected request '+name);
   return new Response(read('vendor/sqljs/sql-wasm.wasm'),{headers:{'content-type':'application/wasm'}});
  }};
 sandbox.self=sandbox;
 const ctx=vm.createContext(sandbox);
 sandbox.importScripts=path=>{
  if(path!=='./vendor/sqljs/sql-wasm.js')throw Error('Unexpected script '+path);
  vm.runInContext(read('vendor/sqljs/sql-wasm.js').toString(),ctx,{filename:'sql-wasm.js'});
 };
 const script=new vm.Script(read('worker.js').toString(),{filename:'worker.js',
  importModuleDynamically:specifier=>import(new URL(specifier,root))});
 script.runInContext(ctx);
 await sandbox.onmessage({data});
 const result=await reply;
 return {result,requests};
}
test('worker executes real WASM with only a same-origin asset request',async()=>{
 const {result,requests}=await run({expression:'case when a*a=36000000 and d=2500 then 0 else floor(a*(10000-d)/10000) end',budget:8});
 assert.equal(result.ok,true,result.error);assert.equal(result.result.planned.state,'violation');
 assert.equal(result.result.planned.witness.a,6000);
 assert.deepEqual(requests,['http://127.0.0.1:4291/vendor/sqljs/sql-wasm.wasm']);
});
test('worker rejects SQL statements without executing them',async()=>{
 const {result}=await run({expression:'select * from secrets',budget:8});
 assert.equal(result.ok,false);
});
test('worker runs custom contracts and generated public searches',async()=>{
  const custom=await run({type:'contract',config:{columns:['weight'],min:0,max:9999,
  actual:'case when weight>5000 then 12 else 4 end',
  expected:'case when weight>=5000 then 12 else 4 end',full:true,budget:8}});
 assert.equal(custom.result.ok,true,custom.result.error);
 assert.equal(custom.result.result.witness.inputs.weight,5000);
 const search=await run({type:'public-search',id:'shopify-172',seed:1});
 assert.equal(search.result.ok,true,search.result.error);
 assert.equal(search.result.result.state,'violation');
});
test('worker exhaustively checks bounded domains and abstains above 10,000 candidates',async()=>{
 for(const size of [100,1000,10000]){
  const result=await run({type:'contract',config:{columns:['a'],min:0,max:size-1,actual:'a',expected:'a',full:true,budget:8}});
  assert.equal(result.result.ok,true,result.result.error);assert.equal(result.result.result.observations.length,size);
 }
 const limited=await run({type:'contract',config:{columns:['a'],min:0,max:99999,actual:'a',expected:'a',full:true,budget:8}});
 assert.equal(limited.result.ok,true);assert.equal(limited.result.result.state,'abstained');assert.match(limited.result.result.reason,/resource limit reached/);
});
test('worker lazily loads PGlite and returns SQLite/PostgreSQL repair results',async()=>{
 const fixtures={payments:{columns:[{name:'customer_id',type:'INTEGER'},{name:'amount',type:'INTEGER'}],rows:[[1,40],[1,60]]},customers:{columns:[{name:'customer_id',type:'INTEGER'}],rows:[[1],[1]]}};
 const actualSql='select p.customer_id, sum(p.amount) as revenue from payments p join customers c on p.customer_id=c.customer_id group by p.customer_id';
 const expectedSql='select p.customer_id, sum(p.amount) as revenue from payments p join (select distinct customer_id from customers) c on p.customer_id=c.customer_id group by p.customer_id';
 const result=await run({type:'cross-engine',config:{actualSql,expectedSql,fixtures}});
 assert.equal(result.result.ok,true,JSON.stringify(result));assert.equal(result.result.result.state,'COUNTEREXAMPLE_FOUND');assert.equal(result.result.result.sqlite.actual[0].revenue,200);assert.equal(result.result.result.postgres.actual[0].revenue,200);
 assert.ok(result.result.result.engines.includes('PostgreSQL WASM (PGlite)'));
});
test('browser worker creates a relational receipt accepted by the independent Node checker',async()=>{
 const config={sql:'select sum(amount) as revenue from payments',contract:{expectedSql:'select sum(amount) as revenue from payments'},fixtures:{payments:{columns:[{name:'amount',type:'INTEGER'}],rows:[[40],[60]]}}};
 const result=await run({type:'relational-contract',config});assert.equal(result.result.ok,true,result.result.error);assert.ok(checkRelationalCertificate(result.result.result.receipt).valid);
});
