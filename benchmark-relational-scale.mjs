import {spawnSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {triageRelational} from './relational-triage.mjs';
import {auditRelationalCsv} from './relational-csv.mjs';
import {auditRelationalCsv as auditBufferedCsv} from './relational-csv-buffered.mjs';
import {relationalSqlEvidence} from './blind-study.mjs';
const root=fileURLToPath(new URL('./',import.meta.url));
const sizes=[1000,10000,50000],methods=['snapshot','csv-buffered','csv','sqlite'];
const hash=b=>createHash('sha256').update(b).digest('hex');
const normalized=report=>report.findings.map(({kind,count,witnesses})=>({kind,count,witnesses}));
export function scaleFixture(size){
 if(!sizes.includes(size))throw Error('Unsupported benchmark size');
 const pad=i=>String(i).padStart(6,'0');
 const customers=Array.from({length:Math.min(5000,size)},(_,i)=>({id:'c'+pad(i)}));
 const orders=[],joined=[];
 for(let i=0;i<size;i++){
  const rid='r'+pad(i),orderId='o'+pad(i===25?24:i);
  const customerId=i>0&&i%997===0?null:i>0&&i%991===0?'missing':customers[i%customers.length].id;
  orders.push({rid,orderId,customerId});
  if(customerId!==null&&customerId!=='missing'&&i%97!==0)joined.push({rid});
 }
 return {orders,customers,joined};
}
export function scaleCsv(snapshot){
 return {orders:'rid,order_id,customer_id\n'+snapshot.orders.map(o=>[o.rid,o.orderId,o.customerId??''].join(',')).join('\n')+'\n',
  customers:'id\n'+snapshot.customers.map(c=>c.id).join('\n')+'\n',
  joined:'rid\n'+snapshot.joined.map(j=>j.rid).join('\n')+'\n'};
}
function digestFindings(findings){return hash(JSON.stringify(findings));}
async function sourceHashes(){
 const files=['benchmark-relational-scale.mjs','relational-triage.mjs','relational-csv.mjs',
  'relational-csv-buffered.mjs','csv-records.mjs','blind-study.mjs','cohort-audit.mjs','audit-csv.mjs','aggregate-audit.mjs','core.mjs','probe-planner.mjs'];
 return Object.fromEntries(await Promise.all(files.map(async f=>[f,hash(await readFile(join(root,f)))])));
}
function worker(method,size){
 assert.ok(methods.includes(method)&&sizes.includes(size));
 const snapshot=scaleFixture(size),csv=method.startsWith('csv')?scaleCsv(snapshot):null;
 const run=()=>method==='snapshot'?normalized(triageRelational(snapshot)):
  method==='csv'?normalized(auditRelationalCsv(csv).report):
  method==='csv-buffered'?normalized(auditBufferedCsv(csv).report):relationalSqlEvidence(snapshot);
 const first=run(),digest=digestFindings(first),times=[];
 for(let i=0;i<3;i++){
  const start=performance.now(),result=run();times.push(performance.now()-start);
  assert.equal(digestFindings(result),digest);
 }
 return {method,size,digest,findings:first.map(f=>({kind:f.kind,count:f.count})),
  milliseconds:times,medianMs:[...times].sort((a,b)=>a-b)[1],
  peakRssKiB:process.resourceUsage().maxRSS,
  csvBytes:csv?Object.values(csv).reduce((s,v)=>s+Buffer.byteLength(v),0):null};
}
if(process.argv[2]==='--worker'){
 console.log(JSON.stringify(worker(process.argv[3],Number(process.argv[4]))));
}else if(process.argv[2]==='--verify'){
 const report=JSON.parse(await readFile(join(root,'RELATIONAL-SCALE-EVIDENCE.json'),'utf8'));
 assert.deepEqual(report.sourceSha256,await sourceHashes());
 assert.deepEqual(report.sizes,sizes);assert.equal(report.runs.length,sizes.length*methods.length);
 for(const size of sizes){
  const expected=digestFindings(normalized(triageRelational(scaleFixture(size))));
  for(const method of methods){
   const r=report.runs.find(x=>x.size===size&&x.method===method);
   assert.ok(r&&r.digest===expected&&r.milliseconds.length===3&&r.milliseconds.every(v=>Number.isFinite(v)&&v>=0));
   assert.equal(r.medianMs,[...r.milliseconds].sort((a,b)=>a-b)[1]);
   assert.ok(Number.isFinite(r.peakRssKiB)&&r.peakRssKiB>0);
  }
 }
 console.log(JSON.stringify({verified:true,scope:'Saved source hashes and semantic digests checked. Timings are historical measurements.'}));
}else{
 const runs=[];
 for(const size of sizes)for(const method of methods){
  const p=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--worker',method,String(size)],
   {encoding:'utf8',timeout:120000,maxBuffer:1024*1024,windowsHide:true});
  if(p.error||p.status!==0)throw Error(p.error?.message||p.stderr||'Worker failed');
  runs.push(JSON.parse(p.stdout));
 }
 for(const size of sizes)assert.equal(new Set(runs.filter(r=>r.size===size).map(r=>r.digest)).size,1);
 const report={scope:'Local synthetic benchmark. Each method runs in a fresh process, with one warmup and three timed runs. Snapshot checks receive parsed records. Both CSV adapters include parsing and fingerprints. SQLite includes loading, indexing and queries. Peak RSS includes process startup and fixture generation. No production capacity claim.',
  node:process.version,platform:process.platform,arch:process.arch,sizes,sourceSha256:await sourceHashes(),runs};
 if(process.argv.includes('--save'))await writeFile(join(root,'RELATIONAL-SCALE-EVIDENCE.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}
