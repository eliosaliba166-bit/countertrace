// Optional headless Chromium capture. No external browser packages required.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createLocalReviewServer} from './local-review-server.mjs';
import assert from 'node:assert/strict';
const [chrome,scratch]=process.argv.slice(2);
if(!chrome||!scratch)throw Error('Pass Chromium executable and workspace scratch directory');
const profile=await mkdtemp(join(resolve(scratch),'countertrace-dbt-browser-'));
const server=createLocalReviewServer();server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port+'/dbt';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){
 for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await delay(100);}
 throw Error('Browser state timeout');
}
const hash=b=>createHash('sha256').update(b).digest('hex');
let browser,socket;
try{
 browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
  {stdio:['ignore','ignore','pipe'],windowsHide:true});
 let browserErrors='';browser.stderr.on('data',b=>{browserErrors=(browserErrors+b.toString()).slice(-1200);});
 browser.on('error',e=>{browserErrors=e.message;});
 const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await once(socket,'open');
 let id=0;const pending=new Map();
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;
  pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},8000);
  pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));
 });
 const evaluate=async expression=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;
 };
 await send('Page.enable');
 const images=[],checks=[];
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  try{await send('Page.navigate',{url});}catch(e){
   // A navigation response can time out while the page continues loading.
   if(browser.exitCode!==null)throw Error('Browser exited: '+browserErrors);
   if(!String(e.message).includes('timed out'))throw e;
  }
  await until(()=>evaluate("document.readyState==='complete' && !!document.querySelector('form[action=\"/dbt\"]')"));
  for(const state of ['initial','result']){
   if(state==='result'){
    await evaluate("document.querySelector('form[action=\"/dbt\"]').requestSubmit()");
    await until(()=>evaluate("document.readyState==='complete' && !!document.querySelector('.decision')"));
   }
   const check=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth, title:document.querySelector('h1').textContent, decision:!!document.querySelector('.decision'), inputCollapsed:!document.querySelector('form details').open})");
   assert.equal(check.overflow,false);assert.equal(check.decision,state==='result');
   const image=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   const bytes=Buffer.from(image.data,'base64'),name='local-dbt-'+state+'-'+width+'.png';
   await writeFile(new URL(name,import.meta.url),bytes);
   images.push({name,width,height:900,sha256:hash(bytes)});checks.push({width,state,...check});
  }
 }
 const sourceHashes=Object.fromEntries(await Promise.all(['local-dbt-review.mjs','local-review-server.mjs','dbt-feedback.mjs','capture-local-dbt.mjs']
  .map(async n=>[n,hash(await readFile(new URL(n,import.meta.url)))])));
 const evidence={scope:'Automated headless Chromium, local synthetic form and result. No human usability evaluation.',images,checks,sourceHashes};
 await writeFile(new URL('LOCAL-DBT-VISUAL.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({images:images.length,checks}));
}finally{socket?.close();browser?.kill();server.close();}
