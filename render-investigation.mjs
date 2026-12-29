import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {investigationWorkspace} from './investigation-workspace.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [browserPath,output]=process.argv.slice(2);
if(!browserPath||!output)throw Error('Usage: node render-investigation.mjs browser new-output-directory');
const dir=resolve(output),profile=join(dir,'profile');
await mkdir(dir);await mkdir(profile);
let browser,socket;
const pause=()=>new Promise(r=>setTimeout(r,100));
const hash=b=>createHash('sha256').update(b).digest('hex');
try{
 await writeFile(join(dir,'initial.html'),investigationWorkspace());
 await writeFile(join(dir,'followup.html'),investigationWorkspace('sql-equals-add'));
 browser=spawn(browserPath,['--headless=new','--disable-gpu','--disable-background-networking',
  '--disable-extensions','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe'],windowsHide:true});
 let browserError='';browser.stderr.on('data',chunk=>{if(browserError.length<1500)browserError+=String(chunk);});
 let debugPort;
 for(let i=0;i<150&&!debugPort;i++){
  if(browser.exitCode!==null)throw Error('Browser exited '+browser.exitCode+': '+browserError.slice(0,1500));
  try{debugPort=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);}catch{}
  if(!debugPort)await pause();
 }
 if(!debugPort)throw Error('Browser startup timed out');
 let target;
 for(let i=0;i<100&&!target;i++){
  target=(await (await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json()).find(t=>t.type==='page');
  if(!target)await pause();
 }
 if(!target)throw Error('No local browser target');
 socket=new WebSocket(target.webSocketDebuggerUrl);await once(socket,'open');
 let id=0;const pending=new Map();
 socket.addEventListener('message',event=>{
  const m=JSON.parse(event.data),p=pending.get(m.id);
  if(!p)return;clearTimeout(p.timer);pending.delete(m.id);
  if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);
 });
 const call=(method,params={})=>new Promise((resolve,reject)=>{
  const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout '+method));},10000);
  pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));
 });
 async function evaluate(expression){
  const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error('Page evaluation failed');return r.result.value;
 }
 await call('Page.enable');await call('Runtime.enable');
 const checks=[],images=[];
 for(const [width,height] of [[1440,1000],[390,844]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  for(const label of ['initial','followup']){
   const url=pathToFileURL(join(dir,label+'.html')).href;
   await call('Page.navigate',{url});
   let ready=false;
   for(let i=0;i<100&&!ready;i++){
    ready=await evaluate('location.href==='+JSON.stringify(url)+" && document.readyState==='complete' && !!document.querySelector('h1')");
    if(!ready)await pause();
   }
   assert.ok(ready);
   const layout=await evaluate(`({title:document.title,viewport:innerWidth,width:document.documentElement.scrollWidth,
    heading:document.querySelector('h1').textContent,links:document.querySelectorAll('nav a').length,
    followup:document.body.textContent.includes('One listed behavior remains')})`);
   assert.ok(layout.width<=width+1);assert.equal(layout.followup,label==='followup');assert.ok(layout.links>=3);
   checks.push({width,label,...layout});
   const shot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   const bytes=Buffer.from(shot.data,'base64'),name='investigate-'+label+'-'+width+'.png';
   await writeFile(join(dir,name),bytes);images.push({name,sha256:hash(bytes),width,height});
  }
 }
 const sources=['investigation-workspace.mjs','incremental-review.mjs','incremental-study.mjs',
  'example-incremental-issue.json','showcase-server.mjs'];
 const sourceHashes=Object.fromEntries(await Promise.all(sources.map(async name=>
  [name,hash(await readFile(new URL('./'+name,import.meta.url)))])));
 const evidence={scope:'Headless Chromium renders of locally generated workspace HTML. HTTP behavior is checked separately. Fixed SQLite simulations only.',
  sourceHashes,checks,images};
 await writeFile(join(dir,'INVESTIGATION-VISUAL.json'),JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({checks:checks.length,images:images.length},null,2));
 await call('Browser.close').catch(()=>{});
}finally{
 socket?.close();browser?.kill();
}
