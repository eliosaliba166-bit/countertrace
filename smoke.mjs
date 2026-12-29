import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
import http from 'node:http';
const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),'0'],{stdio:['ignore','pipe','pipe']});
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server exited')}),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),5000);t.unref()})]);
 const url=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert.ok(url);
 const page=await fetch(url);assert.equal(page.status,200);const html=await page.text();
 assert.match(page.headers.get('content-security-policy'),/script-src 'sha256-/);
 assert.equal(page.headers.get('x-frame-options'),'DENY');
 const rawStatus=headers=>new Promise((resolve,reject)=>{
  const request=http.get(url,{headers},response=>{response.resume();response.on('end',()=>resolve(response.statusCode));});
  request.on('error',reject);
 });
 assert.equal(await rawStatus({Host:'rebind.example'}),403);
 assert.equal(await rawStatus({Origin:'http://evil.example'}),403);
 assert.equal(await rawStatus({'Sec-Fetch-Site':'cross-site'}),403);
 assert.equal((await fetch(url+'/diagnose',{method:'POST',body:'{}'})).status,415);
 const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];assert.ok(script);new Script(script);
 const opts=await (await fetch(url+'/options')).json();assert.equal(Object.keys(opts.contracts).length,3);
 const post=(path,data)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const csvResponse=await post('/aggregate-csv',{
  orders:'id\nA\nB',
  payments:'id,order_id,payment_method,cents\np1,A,credit_card,1000\np2,B,coupon,500',
  outputs:'order_id,amount,credit_card_amount,coupon_amount,bank_transfer_amount,gift_card_amount\nA,11,10,0,0,0\nB,4,0,5,0,0'
 });
 assert.equal(csvResponse.status,200);
 const csvAudit=await csvResponse.json(),csvReport=csvAudit.report;
 assert.match(csvAudit.evidence.reportSha256,/^[a-f0-9]{64}$/);
 assert.equal(csvReport.totalViolations,2);assert.equal(csvReport.aggregateMasksViolations,true);
 assert.equal((await post('/aggregate-csv',{orders:'id'})).status,400);
 const sumExample=await (await fetch(url+'/sum-provenance-example')).json();
 const sumResponse=await post('/sum-provenance',sumExample);
 assert.equal(sumResponse.status,200);
 const sumReport=await sumResponse.json();
 assert.equal(sumReport.totalsPass,true);assert.equal(sumReport.counts.wrongContribution,2);
 assert.equal((await post('/sum-provenance',{})).status,400);
 const incident=await (await fetch(url+'/incident-story')).json();
 assert.equal(incident.candidate.totalViolations,0);assert.equal(incident.rollback.restored,true);
 const tick=await (await post('/tick-audit',{ticks:['9007199254740993','0'],observed:'9007199254740992'})).json();
 assert.equal(tick.state,'review');assert.equal(tick.expected,'9007199254740993');
 assert.equal((await post('/tick-audit',{ticks:[1],observed:'1'})).status,400);
 const tickGroups=await (await post('/tick-groups',{groups:[{id:'a',ticks:['3'],observed:'2'},
  {id:'b',ticks:['3'],observed:'4'}]})).json();
 assert.equal(tickGroups.aggregateMasksViolations,true);
 const d=await (await post('/diagnose',{contract:'temperature',fault:'missing offset'})).json();
 assert.equal(d.identified,'scale only');assert.equal(d.repairAvailable,true);
 assert.equal(d.agent.incident.occurrences,1);
 const repeated=await (await post('/diagnose',{contract:'temperature',fault:'missing offset'})).json();
 assert.equal(repeated.agent.incident.occurrences,2);
 assert.equal(repeated.agent.prior.occurrences,1);
 const isolated=await (await post('/isolated',{tool:'hang'})).json();
 assert.equal(isolated.state,'timeout');assert.equal(isolated.started,true);
 const recovered=await (await post('/isolated',{tool:'correct'})).json();
 assert.equal(recovered.state,'done');assert.equal(recovered.result.agent.state,'complete');
 assert.equal((await post('/isolated',{tool:'unknown'})).status,400);
 const grid=await (await post('/domain-demo',{})).json();
 assert.equal(grid.calls,6010);assert.equal(grid.decisions[0].checked,3001);
 assert.equal((await post('/domain-demo',{adapter:'ignored'})).status,400);
 const a=await (await post('/audit',{contract:'temperature',records:[{input:0,output:0},{input:10,output:18}]})).json();
 assert.equal(a.violations,2);
 assert.equal((await post('/audit',{contract:'temperature',records:[]})).status,400);
 const batch=await (await post('/batch-audit',{contract:{scale:60},runs:[
  {inputs:[.5,2],outputs:[30,120e-9]},{inputs:[2],outputs:[120]}]})).json();
 assert.equal(batch.report.conflicts.length,1);
 assert.equal((await post('/batch-audit',{contract:{scale:60},runs:[]})).status,400);
 assert.equal((await fetch(url+'/batch?scenario=unknown')).status,400);
 assert.equal((await post('/diagnose',{contract:'__proto__',fault:'correct'})).status,400);
 console.log('HTTP smoke checks passed, including browser script syntax and invalid requests.');
}finally{child.kill();}
