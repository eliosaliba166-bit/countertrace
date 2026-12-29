// Local defense-in-depth check. Node's permission model is not a security
// sandbox for hostile code. The showcase executes only bundled trusted code.
import {spawn,execFile} from 'node:child_process';
import {once} from 'node:events';
import {promisify} from 'node:util';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
if(!process.argv[2])throw Error('Pass the curated showcase directory');
const root=resolve(process.argv[2]);
const flags=['--permission','--allow-fs-read='+root,'--allow-worker'];
const {stdout}=await promisify(execFile)(process.execPath,[...flags,'-e',
 'process.stdout.write(JSON.stringify({read:process.permission.has("fs.read",process.argv[1]),write:process.permission.has("fs.write",process.argv[1]),child:process.permission.has("child")}))',root]);
const permissions=JSON.parse(stdout);
assert.equal(permissions.read,true);assert.equal(permissions.write,false);assert.equal(permissions.child,false);
const child=spawn(process.execPath,[...flags,join(root,'showcase-server.mjs')],{
 env:{PORT:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Restricted server exited');}),
  new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),8000);t.unref();})]);
 const port=Number(String(chunk).match(/port (\d+)/)?.[1]);assert.ok(port);
 const get=async path=>{
  const response=await fetch('http://127.0.0.1:'+port+path,{signal:AbortSignal.timeout(15000)});
  assert.equal(response.status,200);return response.json();
 };
 const incident=await get('/incident-story');assert.equal(incident.state,'review');
 assert.equal(incident.rollback.restored,true);
 const conditional=await get('/incident-story?scenario=conditional');assert.equal(conditional.state,'abstain');
 const sum=await get('/sum-story');assert.equal(sum.report.totalsMaskLineageIssues,true);
 const stripe=await get('/stripe-story');assert.deepEqual(stripe.result.stageViolations,[0,8]);
 const dbt=await get('/dbt-story');assert.equal(dbt.state,'review');
 const context=await get('/dbt-context-story');assert.ok(context.context.length>0);
 const contrast=await get('/dbt-contrast-story');assert.match(contrast.contextScope,/Passing tests/);
 const plan=await get('/dbt-plan-story');assert.equal(plan.state,'recommend');
  const robust=await get('/dbt-robust-plan-story');assert.ok(robust.recommendation.worstCaseBits>0);
  const relational=await get('/relational-story?case=duplicate');assert.equal(relational.report.suggestedLead,'duplicate business key');
 const projection=await get('/dbt-projection-story');assert.equal(projection.original.coverage.reportedNodes,139);
 console.log(JSON.stringify({scope:'Local Node permission-model check. Not a container or hostile-code sandbox.',
  permissions,incident:true,abstention:true,contributions:true,stripe:true,dbt:true},null,2));
}finally{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit').catch(()=>{});}}
