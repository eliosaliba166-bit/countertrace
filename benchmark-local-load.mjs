import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const spec=JSON.parse(await readFile(new URL('./jaffle-lineage-example.json',import.meta.url),'utf8'));
const workloads=[
 {name:'health',path:'/healthz'},
 {name:'diagnosis',path:'/diagnose',body:{contract:'temperature',fault:'missing offset'}},
 {name:'lineage',path:'/lineage',body:spec},
 {name:'grid',path:'/domain-demo',body:{}}
];
const percentile=(v,p)=>[...v].sort((a,b)=>a-b)[Math.max(0,Math.ceil(v.length*p)-1)]??null;
const rounds=[];
for(let round=0;round<3;round++){
 const child=spawn(process.execPath,[path('./server.mjs'),'0'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 try{
  const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server exited')}),
   new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),8000);t.unref();})]);
  const url=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert.ok(url);
  const samples=Object.fromEntries(workloads.map(w=>[w.name,{ms:[],statuses:{},invalid:0,shared:0}]));
  let next=0;const start=performance.now();
  await Promise.all(Array.from({length:8},async()=>{
   for(;;){
    const index=next++;if(index>=80)return;
    const w=workloads[index%workloads.length],s=samples[w.name],t=performance.now();
    try{
     const response=await fetch(url+w.path,w.body===undefined?{}:{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify(w.body),signal:AbortSignal.timeout(15000)});
     const data=await response.json();s.statuses[response.status]=(s.statuses[response.status]??0)+1;
     if(response.ok&&data.execution?.shared)s.shared++;
     if(response.ok&&((w.name==='grid'&&data.calls!==6010)||
      (w.name==='lineage'&&data.sourceRows!==113)||(w.name==='health'&&data.status!=='ready')||
      (w.name==='diagnosis'&&!data.agent)))s.invalid++;
    }catch{s.statuses.error=(s.statuses.error??0)+1;}
    s.ms.push(performance.now()-t);
   }
  }));
  const metrics=Object.fromEntries(Object.entries(samples).map(([k,s])=>[k,{requests:s.ms.length,
   statuses:s.statuses,invalid:s.invalid,shared:s.shared,p50Ms:+percentile(s.ms,.5).toFixed(2),p95Ms:+percentile(s.ms,.95).toFixed(2)}]));
  rounds.push({elapsedMs:+(performance.now()-start).toFixed(2),metrics});
 }finally{child.kill();await once(child,'exit').catch(()=>{});}
}
const evidence={scope:'Loopback mixed workload, 80 requests per round, 8 concurrent clients, 3 fresh service lifecycles. Latency includes response JSON parsing. No production capacity claim.',node:process.version,rounds};
console.log(JSON.stringify(evidence,null,2));
if(process.argv[2])await writeFile(new URL(process.argv[2],import.meta.url),JSON.stringify(evidence,null,2)+'\n');
