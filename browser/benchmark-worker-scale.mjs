import {createBrowserServer} from './serve.mjs';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',dir=await mkdtemp(join(tmpdir(),'countertrace-worker-scale-'));
const server=createBrowserServer();server.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
const origin=`http://127.0.0.1:${server.address().port}`,chrome=spawn(edge,[`--user-data-dir=${join(dir,'profile')}`,'--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=0','--no-first-run','about:blank'],{stdio:'ignore'});
let socket;
try{
 const portFile=join(dir,'profile','DevToolsActivePort');for(let i=0;i<100;i++){try{await readFile(portFile,'utf8');break;}catch{await delay(100);}}
 const port=(await readFile(portFile,'utf8')).split(/\s+/)[0],target=await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'}).then(r=>r.json());
 socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 let id=0;const pending=new Map();socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
 const call=(method,params={})=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);socket.send(JSON.stringify({id:n,method,params}));});
 await call('Page.enable');await call('Runtime.enable');await call('Page.navigate',{url:origin+'/'});await delay(1000);
 const measurements=[];
 for(const size of [100,1000,10000,100000]){
  const samples=[];let state,observations=0,reason=null;
  for(let trial=0;trial<5;trial++){
   const expression=`new Promise((resolve,reject)=>{const start=performance.now(),w=new Worker('./worker.js'),timer=setTimeout(()=>{w.terminate();reject(Error('worker timeout'))},60000);w.onmessage=({data})=>{clearTimeout(timer);w.terminate();if(!data.ok){reject(Error(data.error));return;}const r=data.result;resolve({ms:performance.now()-start,state:r.state,observations:r.observations?.length??r.calls??0,reason:r.reason??null})};w.onerror=()=>{clearTimeout(timer);w.terminate();reject(Error('worker failed'))};w.postMessage({type:'contract',config:{columns:['a'],min:0,max:${size-1},actual:'a',expected:'a',full:true,budget:8}})})`;
   const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.result.exceptionDetails)throw Error(result.result.exceptionDetails.text);
   const value=result.result.result.value;samples.push(Number(value.ms.toFixed(3)));state=value.state;observations=value.observations;reason=value.reason;
  }
  measurements.push({domainCandidates:size,engine:'Browser Web Worker / SQLite WASM',trials:5,samplesMs:samples,p50Ms:percentile(samples,.5),p95Ms:percentile(samples,.95),state,observations,reason,peakMemory:'not measured',scope:'Exhaustive one-column integer identity contract in a new same-origin Worker per trial.'});
 }
 const targetFile='WAVE11-SCALE.json',report=JSON.parse(await readFile(targetFile,'utf8'));report.browserWorker=measurements;report.generatedUtc=new Date().toISOString();await writeFile(targetFile,JSON.stringify(report,null,2)+'\n');
 console.log(`Browser worker scale measured ${measurements.length} sizes × 5 trials into ${targetFile}`);
}finally{socket?.close();chrome.kill();if(chrome.exitCode===null)await new Promise(resolve=>chrome.once('exit',resolve));server.close();await rm(dir,{recursive:true,force:true});}
function percentile(values,p){const sorted=[...values].sort((a,b)=>a-b);return Number(sorted[Math.max(0,Math.ceil(p*sorted.length)-1)].toFixed(3));}
