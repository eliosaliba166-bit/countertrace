import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const entry=fileURLToPath(new URL('./server.mjs',import.meta.url));
async function start(){
 const child=spawn(process.execPath,[entry,'0'],{stdio:['ignore','pipe','pipe']});
 try{
  const [chunk]=await Promise.race([
   once(child.stdout,'data'),
   once(child,'exit').then(()=>{throw Error('Service exited before readiness')}),
   new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Startup timeout')),8000);timer.unref();})
  ]);
  const url=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  if(!url)throw Error('Missing service address');
  return {child,url};
 }catch(error){child.kill();throw error;}
}
async function stop(child){
 if(child.exitCode!==null||child.signalCode!==null)return;
 const done=once(child,'exit');child.kill();await done;
}
async function json(url,path,body){
 const response=await fetch(url+path,body===undefined?{}:{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
 });
 assert.equal(response.status,200,path);return response.json();
}
const checks=[];
for(let cycle=0;cycle<2;cycle++){
 const {child,url}=await start();
 try{
  assert.deepEqual(await json(url,'/healthz'),{status:'ready',service:'Countertrace'});
  const page=await fetch(url);assert.equal(page.status,200);
  assert.match(page.headers.get('content-security-policy'),/script-src 'sha256-/);
  const first=await json(url,'/diagnose',{contract:'temperature',fault:'missing offset'});
  assert.equal(first.agent.incident.occurrences,1);
  const repeat=await json(url,'/diagnose',{contract:'temperature',fault:'missing offset'});
  assert.equal(repeat.agent.incident.occurrences,2);
  const reference=await json(url,'/reference');assert.equal(reference.seedRows,113);
  const cohorts=await json(url,'/cohorts',{scale:1,csv:'group,input,output\nA,10,11\nB,10,9'});
  assert.equal(cohorts.global.violations,2);assert.equal(cohorts.aggregateMasksViolations,true);
  checks.push({cycle:cycle+1,ready:true,scriptPolicy:true,diagnosis:true,
   memoryStartsFresh:true,sqlSeedRows:reference.seedRows,cohortViolations:cohorts.global.violations});
 }finally{await stop(child);}
}
const evidence={scope:'Two independent loopback service lifecycles and real HTTP requests. No public deployment or load test.',
 node:process.version,checks};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./LOCAL-DEPLOYMENT-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
