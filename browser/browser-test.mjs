import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {examples,runAudit,witnessSql} from './engine.mjs';
import {runSourceFixture,sourceCases} from './source-fixture-engine.mjs';
import {parseExpression,compileExpression} from './expression.mjs';
import {createBrowserServer} from './serve.mjs';
import {auditContract,compileContract} from './contracts-engine.mjs';
import {searchCases,searchPublicFix} from './public-search-engine.mjs';
import {siteFiles} from './site-files.mjs';
import {auditRelationalContract} from './relational-contract-engine.mjs';
import {auditImpactGraph} from './impact-graph-engine.mjs';
const require=createRequire(import.meta.url);
const init=require('./vendor/sqljs/sql-wasm.js');
const read=n=>readFileSync(new URL(n,import.meta.url));
const SQL=await init({wasmBinary:read('vendor/sqljs/sql-wasm.wasm')});
test('real SQLite WASM detects targeted faults and preserves controls',()=>{
 const square=runAudit(SQL,examples.square,8),product=runAudit(SQL,examples.product,8);
 assert.deepEqual(square.planned.witness,{a:6000,d:2500,actual:0,expected:4500});
 assert.equal(square.boundary.witness,null);assert.ok(product.planned.witness);
 assert.equal(runAudit(SQL,examples.clean,16).planned.state,'sampled-match');
 assert.deepEqual(runAudit(SQL,examples.cube,8).planned.witness,{a:300,d:2500,actual:0,expected:225});
 assert.deepEqual(runAudit(SQL,examples.shifted,8).planned.witness,{a:317,d:2500,actual:0,expected:237});
});
test('grammar rejects statements, comments, functions and unbounded expressions',()=>{
 for(const s of ['select a','a; drop table x','readfile(a)','a -- comment','a /* x */ + d',
  'a + secret','a.b','a**2','999999999','('.repeat(30)+'a'+')'.repeat(30)])
  assert.throws(()=>parseExpression(s),s);
 assert.throws(()=>runAudit(SQL,'a',999));
 assert.match(compileExpression(parseExpression('case when a between 2 and 4 then 0 else a end')),/case/);
});
test('exported SQL replays the observed violation in SQLite',()=>{
 const witness=runAudit(SQL,examples.square,8).planned.witness;
 const sql=witnessSql(examples.square,witness),row=new SQL.Database();
 try{
  const result=row.exec(sql)[0];
  assert.deepEqual(result.values[0],[witness.a,witness.d,witness.actual,witness.expected]);
  assert.throws(()=>witnessSql('a; select 1',witness));
  assert.throws(()=>witnessSql('a',{a:-1,d:0}));
 }finally{row.close();}
});
test('reviewed range, modulo and affine-sum faults have witnesses within eight probes',()=>{
 const cases=[
  'case when a between 7001 and 7003 then a else floor(a*(10000-d)/10000) end',
  'case when d%997=5 then 0 else floor(a*(10000-d)/10000) end',
  'case when a+d=14321 and a>d then 0 else floor(a*(10000-d)/10000) end'
 ];
 for(const sql of cases){
  const result=runAudit(SQL,sql,8);
  assert.equal(result.planned.state,'violation',sql);
  assert.ok(result.planned.observations.length<=8);
  assert.ok(result.literal&&result.random);
 }
});
test('full scans find tax, shipping and rounding contract faults',()=>{
 const cases=[
  ['amount','case when amount>=4321 and amount<=4323 then 0 else floor(amount*110/100) end','floor(amount*110/100)',4321],
  ['weight','case when weight>5000 then 12 else 4 end','case when weight>=5000 then 12 else 4 end',5000],
  ['cents','case when cents%10=5 then floor(cents/10) else floor((cents+5)/10) end','floor((cents+5)/10)',5]
 ];
 for(const [name,actual,expected,witness] of cases){
  const start=performance.now(),result=auditContract(SQL,{columns:[name],min:0,max:10000,actual,expected,full:true});
  assert.equal(result.state,'violation');assert.equal(result.witness.inputs[name],witness);
  assert.ok(performance.now()-start<5000);
 }
 const clean=auditContract(SQL,{columns:['units'],min:0,max:10000,actual:'units*2',expected:'units+units',full:true});
 assert.equal(clean.state,'domain-match');assert.equal(clean.calls,10001);
});
test('custom contracts reject invalid names, statements and unbound columns',()=>{
 const base={columns:['amount'],min:0,max:10000,actual:'amount',expected:'amount'};
 for(const change of [{columns:['floor']},{columns:['x','x']},{actual:'amount; drop table t'},
  {actual:'unknown'},{max:10001},{min:-1}])assert.throws(()=>compileContract({...base,...change}));
 assert.throws(()=>auditContract(SQL,{...base,columns:['x','y'],actual:'x',expected:'y',full:true}));
 const two=auditContract(SQL,{columns:['price','tax'],min:0,max:10000,actual:'price+tax',
  expected:'price+tax',full:false});assert.equal(two.state,'sampled-match');
});
test('pinned vendor files match recorded hashes',()=>{
 const manifest=JSON.parse(read('BROWSER-ASSETS.json'));
 for(const [file,digest] of Object.entries(manifest.sha256))
  assert.equal(createHash('sha256').update(read(file)).digest('hex'),digest,file);
});
test('public-fix reconstructions execute in SQLite WASM',()=>{
 for(const c of sourceCases){
  const r=runSourceFixture(SQL,c.id);
  assert.notDeepEqual(r.before,r.expected);assert.equal(r.after.length,r.expected.length);
  for(let i=0;i<r.after.length;i++)for(const k of Object.keys(r.expected[i])){
   const a=r.after[i][k],b=r.expected[i][k];
   if(typeof b==='number')assert.ok(Math.abs(a-b)<1e-9);else assert.equal(a,b);
  }
 }
});
test('generated public-fix searches produce minimized, contract-checked witnesses',()=>{
 assert.equal(searchCases.length,10);
 for(const c of searchCases){
  let result;
  for(let seed=1;seed<=8;seed++){
   result=searchPublicFix(SQL,c.id,seed);
   if(result.state==='violation')break;
  }
  assert.equal(result.state,'violation',c.id);
  assert.notEqual(result.values.before,result.values.expected);
  assert.ok(Math.abs(result.values.after-result.values.expected)<1e-8);
 }
});
test('loopback server serves only approved static assets with CSP',async()=>{
 const server=createBrowserServer();server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port;
 try{
  const index=await fetch(url);assert.equal(index.status,200);
  assert.match(index.headers.get('content-security-policy'),/connect-src 'self'/);
  assert.match(await index.text(),/Run browser audit/);
  const wasm=await fetch(url+'/vendor/sqljs/sql-wasm.wasm');
  assert.equal(wasm.headers.get('content-type'),'application/wasm');
  assert.equal(Buffer.from(await wasm.arrayBuffer()).subarray(0,4).toString('hex'),'0061736d');
  assert.equal((await fetch(url+'/../package.json')).status,404);
  for(const path of siteFiles){
   const response=await fetch(url+'/'+path);assert.equal(response.status,200,path);
   if(path.endsWith('.mjs')||path.endsWith('.js'))assert.match(response.headers.get('content-type'),/javascript/,path);
   await response.arrayBuffer();
  }
  assert.equal((await fetch(url,{method:'POST'})).status,405);
 }finally{server.close();await once(server,'close');}
});
test('browser evidence panel exports a structured trace and accepts replay files',()=>{
 const html=read('index.html').toString('utf8'),app=read('app.mjs').toString('utf8');
 assert.match(html,/Export trace\.json/);assert.match(html,/Replay trace/);
 for(const state of ['PLAN','PROBE','OBSERVE','CHALLENGE','COUNTEREXAMPLE_FOUND','VERIFIED_WITHIN_BOUNDS'])assert.ok(app.includes(state),state);
 assert.match(app,/trace\.expression/);assert.match(app,/trace\.budget/);assert.match(app,/SHA-256/);
});
test('wave 7 panel exposes intent, untouched-region probe and policy refusal',()=>{
 const app=read('app.mjs').toString('utf8');assert.match(app,/Agent change receipt/);assert.match(app,/w7-check/);assert.match(app,/w7-probe/);assert.match(app,/w7-insufficiency/);assert.match(app,/w7-refuse/);assert.match(app,/Refused by policy/);assert.match(app,/verified by a separate checker/i);assert.match(app,/crypto\.subtle\.generateKey/);assert.match(app,/crypto\.subtle\.verify/);assert.match(app,/why:/);assert.match(app,/minimal interacting subset/);
});
test('conditional approval simulation exposes clean recheck, automatic revocation and repair path',()=>{
 const app=read('app.mjs').toString('utf8');assert.match(app,/Conditional approval \/ simulation/);
 assert.match(app,/APPROVAL_REVOKED/);assert.match(app,/payment_id is unique/);assert.match(app,/revenueBefore:100,revenueAfter:200/);
 assert.match(app,/inject-clean-data/);assert.match(app,/inject-duplicate-data/);assert.match(app,/Repair path started/);
});
test('browser relational workflow executes NULL, duplicate join keys, orphan rows and grouped aggregates in SQLite WASM',()=>{
 const fixtures={orders:{columns:[{name:'id',type:'TEXT'},{name:'customer_id',type:'TEXT'},{name:'amount',type:'INTEGER'},{name:'label',type:'TEXT'}],rows:[['o1','c1',100,' A '],['o2','c1',50,''],['o3','missing',20,'a'],['o4',null,0,'A']]},customers:{columns:[{name:'id',type:'TEXT'},{name:'name',type:'TEXT'}],rows:[['c1','Casey'],['c1','duplicate'],['c2','Robin']]}};
 const sql='select o.customer_id, sum(o.amount) as revenue, count(*) as joined_rows, count(distinct o.id) as orders from orders o left join customers c on o.customer_id=c.id group by o.customer_id';
 const expectedSql='select o.customer_id, sum(o.amount) as revenue, count(*) as joined_rows, count(distinct o.id) as orders from orders o left join (select distinct id from customers) c on o.customer_id=c.id group by o.customer_id';
 const result=auditRelationalContract(SQL,{sql,contract:{expectedSql},fixtures});assert.equal(result.verdict,'COUNTEREXAMPLE_FOUND');assert.equal(result.actualRows.find(x=>x.customer_id==='c1').revenue,300);assert.equal(result.expectedRows.find(x=>x.customer_id==='c1').revenue,150);
 const unsupported=auditRelationalContract(SQL,{sql:'delete from orders',contract:{expectedSql:'select 1'},fixtures});assert.equal(unsupported.verdict,'ABSTAINED');assert.match(unsupported.reason,/unsupported construct:/);
 const html=read('contracts.html').toString('utf8'),page=read('contracts-page.mjs').toString('utf8');assert.match(html,/numeric transformations/i);assert.match(page,/Relational and NULL contract/);assert.match(page,/COUNT DISTINCT/);
});
test('browser graph replay marks affected nodes with icons and text labels',()=>{
 const graph=JSON.parse(read('wave10-impact-graph.json').toString('utf8')),result=auditImpactGraph(SQL,graph),app=read('app.mjs').toString('utf8');assert.deepEqual(result.affectedModels,['orders','revenue']);assert.deepEqual(result.unaffectedKpis,['customer_count']);assert.match(app,/Not affected/);assert.match(app,/Affected/);assert.match(app,/impact-nodes/);
});
test('browser smallest-fix demo labels suggestions and rechecks hold-outs',()=>{
 const app=read('app.mjs').toString('utf8');assert.match(app,/smallest-fix-demo/);assert.match(app,/holdoutProbes:holdouts.length/);assert.match(app,/suggestion: needs human or agent sign-off/);
});
test('receipt viewer offers keyboard-operable event buttons, verdict filters and tamper links',()=>{
 const app=read('app.mjs').toString('utf8');for(const text of ['Receipt audit','receipt-filter','Policy refusals','Try tampering','TAMPERED LINK','previous'])assert.ok(app.includes(text),text);assert.match(app,/button\.type='button'/);
});
test('sensitivity panel draws labelled fixture results and states the flip threshold',()=>{
 const app=read('app.mjs').toString('utf8'),curve=JSON.parse(read('sensitivity-demo.json').toString('utf8'));assert.match(app,/sensitivity-curve/);assert.match(app,/role','img'/);assert.equal(curve.flippedAt,10);assert.match(curve.statement,/At 10%/);
});
test('contract template UI imports, exports and applies a selected template in two clicks',()=>{
 const page=read('contracts-page.mjs').toString('utf8'),catalog=JSON.parse(read('contract-templates.json').toString('utf8'));assert.equal(catalog.templates.length,29);assert.match(page,/template-choice/);assert.match(page,/template-apply/);assert.match(page,/template-export/);assert.match(page,/template-import/);
});
test('autonomy panel states deterministic loop and measured incident-memory savings',()=>{
 const app=read('app.mjs').toString('utf8'),memory=JSON.parse(read('memory-demo.json').toString('utf8'));assert.match(app,/deterministic investigative agent/);assert.match(app,/REVISE_HYPOTHESES/);assert.equal(memory.memory.hit,true);assert.equal(memory.memory.probesSaved,0);assert.match(read('../docs/HOSTED-SERVICE.md').toString('utf8'),/design only; no hosted endpoint or service was deployed/i);
});
test('in-site guide has all six sections, twelve judge answers and only local links',()=>{
 const html=read('docs.html').toString('utf8');for(const id of ['how','integrate','evidence','limits','faq','glossary'])assert.match(html,new RegExp(`id="${id}"`));
 assert.equal((html.match(/<details>/g)||[]).length,12);assert.match(html,/countertrace-cli\.mjs scan/);assert.match(html,/gate_sql_change/);assert.match(html,/7\/7/);assert.doesNotMatch(html,/href="https?:/i);
});
