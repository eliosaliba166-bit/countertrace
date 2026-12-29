import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,relative,sep} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';

if(!process.argv[2])throw Error('Pass the extracted showcase directory');
const root=resolve(process.argv[2]);
async function list(dir){
 const paths=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name),name=relative(root,path).split(sep).join('/');
  if(entry.isSymbolicLink())throw Error('Symbolic links are unsupported');
  if(entry.isDirectory())paths.push(...await list(path));
  else if(entry.isFile()&&name!=='SHOWCASE-MANIFEST.json')paths.push(name);
 }
 return paths.sort();
}
const entries=[];
for(const path of await list(root))entries.push({path,
 sha256:createHash('sha256').update(await readFile(join(root,path))).digest('hex')});
const manifest=JSON.parse(await readFile(join(root,'SHOWCASE-MANIFEST.json'),'utf8'));
assert.equal(manifest.algorithm,'sha256');assert.deepEqual(entries,manifest.entries);
const child=spawn(process.execPath,[join(root,'showcase-server.mjs')],{
 env:{PORT:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server exited');}),
  new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),8000);t.unref();})]);
 const port=Number(String(chunk).match(/port (\d+)/)?.[1]);assert.ok(port);
 const get=async path=>{
  const r=await fetch('http://127.0.0.1:'+port+path,{signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200);return r;
 };
 assert.match(await (await get('/')).text(),/Countertrace/);
 const boundary=await (await get('/boundary-lab?scenario=compensating&budget=4')).text();
 assert.match(boundary,/test\.lab\.raw_a/);
 const receipts=await (await get('/boundary-evidence')).json();assert.equal(receipts.toolTimeoutMs,150000);
 assert.match(await (await get('/dbt-ai-review')).text(),/Held-out synthetic study/);
 const incident=await (await get('/incident-story')).json();
 assert.equal(incident.state,'review');assert.equal(incident.rollback.restored,true);
 const conditional=await (await get('/incident-story?scenario=conditional')).json();
 assert.equal(conditional.state,'abstain');
 const sum=await (await get('/sum-story')).json();
 assert.equal(sum.report.totalsMaskLineageIssues,true);
 const stripe=await (await get('/stripe-story')).json();
 assert.deepEqual(stripe.result.stageViolations,[0,8]);assert.equal(stripe.result.sqlBaselineViolations,8);
 const dbt=await (await get('/dbt-story')).json();
 assert.equal(dbt.state,'review');assert.equal(dbt.ranked[0].node,'model.shop.stg_payments');
 const context=await (await get('/dbt-context-story')).json();
 assert.ok(context.context.some(c=>c.node==='model.shop.stg_payments'&&c.evidence.length>1));
 const contrast=await (await get('/dbt-contrast-story')).json();assert.match(contrast.contextScope,/Passing tests/);
 const plan=await (await get('/dbt-plan-story')).json();assert.equal(plan.state,'recommend');
  const robust=await (await get('/dbt-robust-plan-story')).json();assert.ok(robust.recommendation.worstCaseBits>0);
  const relational=await (await get('/relational-story?case=mixed')).json();assert.equal(relational.report.ambiguous,true);
 const projection=await (await get('/dbt-projection-story')).json();
 assert.equal(projection.original.coverage.reportedNodes,139);assert.equal(projection.mutation.state,'review');
 console.log(JSON.stringify({scope:'Curated package inventory and loopback HTTP only. No image built or published.',
  files:entries.length,incident:true,abstention:true,contributions:true,stripe:true,dbt:true},null,2));
}finally{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit').catch(()=>{});}}
