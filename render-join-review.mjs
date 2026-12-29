import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createJoinReviewServer} from './join-review-server.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [browser,output,customPage]=process.argv.slice(2);
if(!browser||!output)throw Error('Usage: node render-join-review.mjs <browser-executable> <new-directory> [review.html|--server]');
const dir=resolve(output),profile=join(dir,'profile');await mkdir(dir);await mkdir(profile);
const serverMode=customPage==='--server';
const localServer=serverMode?await createJoinReviewServer(0):null;
const sourcePage=customPage&&!serverMode?pathToFileURL(resolve(customPage)):new URL('./join-review.html',import.meta.url);
const page=serverMode?new URL('http://127.0.0.1:'+localServer.address().port):sourcePage;
const html=await readFile(sourcePage,'utf8');
const scenarios=JSON.parse(html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)?.[1]??'null');
if(!Array.isArray(scenarios)||!scenarios.length||scenarios.length>20)throw Error('Invalid review page');
const hash=b=>createHash('sha256').update(b).digest('hex');
const child=spawn(browser,['--headless=new','--disable-gpu','--disable-background-networking',
 '--disable-extensions','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',
 '--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const pause=()=>new Promise(r=>setTimeout(r,100));
let socket;
try{
 let port;
 for(let i=0;i<150;i++){
  if(child.exitCode!==null)throw Error('Browser exited during startup');
  try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break;}catch{}
  await pause();
 }
 if(!port)throw Error('Browser startup timed out');
 let target;
 for(let i=0;i<100&&!target;i++){
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  target=tabs.find(t=>t.type==='page');if(!target)await pause();
 }
 if(!target)throw Error('Local page unavailable');
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await once(socket,'open');
 let id=0;const pending=new Map();
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){
  const {resolve,reject,timer}=pending.get(m.id);clearTimeout(timer);pending.delete(m.id);
  if(m.error)reject(Error(m.error.message));else resolve(m.result);
 }});
 function call(method,params={}){
  return new Promise((resolve,reject)=>{
   const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout '+method));},10000);
   pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));
  });
 }
 async function evaluate(expression){
  const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error('Page evaluation failed');return r.result.value;
 }
 await call('Page.enable');await call('Runtime.enable');await call('Page.navigate',{url:page.href});
 for(let i=0;i<100;i++){if(await evaluate("document.readyState==='complete' && document.querySelectorAll('#scenario option').length==="+scenarios.length))break;await pause();}
 assert.equal(await evaluate("document.querySelectorAll('#scenario option').length"),scenarios.length);
 const checks=[],images=[],uploads=[];
 for(const [width,height] of [[1440,1000],[390,844]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  for(const [index,item] of scenarios.entries()){
   const state=item.plan.state==='propose'?'Test proposed':'Abstained';
   const result=await evaluate(`(()=>{const s=document.getElementById('scenario');s.value='${index}';s.dispatchEvent(new Event('change'));return {state:document.getElementById('state').textContent,overflow:document.documentElement.scrollWidth>innerWidth};})()`);
   assert.equal(result.state,state);assert.equal(result.overflow,false);checks.push({width,index,...result});
  }
  await evaluate("(()=>{const s=document.getElementById('scenario');s.value='0';s.dispatchEvent(new Event('change'));return true;})()");
  const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const bytes=Buffer.from(shot.data,'base64'),name=(serverMode?'join-server-':'join-review-')+width+'.png';
  await writeFile(join(dir,name),bytes);images.push({name,width,height,sha256:hash(bytes)});
  if(serverMode){
   const doc=await call('DOM.getDocument'),input=await call('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#upload'});
   assert.ok(input.nodeId);
   await call('DOM.setFileInputFiles',{nodeId:input.nodeId,files:[fileURLToPath(new URL('./examples/relational-duplicate.json',import.meta.url))]});
   let loaded=false;
   for(let i=0;i<100;i++){
    loaded=await evaluate("document.getElementById('upload-status').textContent.includes('Snapshot loaded')");
    if(loaded)break;await pause();
   }
   assert.equal(loaded,true);
   const result=await evaluate("({title:document.getElementById('title').textContent,state:document.getElementById('state').textContent,overflow:document.documentElement.scrollWidth>innerWidth})");
   assert.deepEqual(result,{title:'Imported snapshot',state:'Test proposed',overflow:false});
   uploads.push({width,...result});
  }
 }
 const evidence={scope:serverMode?'Headless loopback service render and upload checks.':'Headless local file render and scenario interaction checks.',
  htmlSha256:hash(await readFile(sourcePage)),checks,images,...(serverMode?{uploads,
   sourceHashes:await Promise.all(['join-review-server.mjs','export-join-review.mjs','join-canary.mjs',
    'examples/relational-duplicate.json'].map(async name=>({name,sha256:hash(await readFile(new URL(name,import.meta.url)))})))}:{})};
 await writeFile(join(dir,serverMode?'JOIN-SERVER-BROWSER-EVIDENCE.json':'JOIN-REVIEW-VISUAL.json'),JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({verified:true,checks:checks.length,images},null,2));
}finally{socket?.close();child.kill();localServer?.close();}
