import {createContractReviewServer} from './contract-review-server.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [chrome,scratch]=process.argv.slice(2);
if(!chrome||!scratch)throw Error('Pass Chromium executable and existing scratch directory');
const profile=await mkdtemp(join(resolve(scratch),'countertrace-contract-browser-'));
const server=createContractReviewServer();server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port+'/';
const root=new URL('./',import.meta.url),hash=b=>createHash('sha256').update(b).digest('hex');
const sample={};
for(const [key,name] of [['manifest','manifest.json'],['results','results.json'],['columnContext','context.json']])
 sample[key]=await readFile(new URL('examples/column-context/'+name,root),'utf8');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){
 for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await delay(100);}
 throw Error('Browser state timeout');
}
let browser,socket;
try{
 browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
  {stdio:['ignore','ignore','pipe'],windowsHide:true});
 browser.stderr.resume();browser.on('error',()=>{});
 const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await once(socket,'open');
 let id=0;const pending=new Map();
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;
  pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},10000);
  pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));
 });
 const evaluate=async expression=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;
 };
 await send('Page.enable');const images=[],checks=[];
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url});
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Review critical boundaries' && !document.querySelector('table')"));
  for(const state of ['initial','result','columns']){
   if(state==='result'){
    await evaluate("document.querySelector('form').requestSubmit()");
    await until(()=>evaluate("document.readyState==='complete' && !!document.querySelector('table')"));
   }
   if(state==='columns'){
    const fill=Object.entries(sample).map(([key,value])=>'document.getElementById('+JSON.stringify(key)+').value='+JSON.stringify(value)).join(';');
    await evaluate(fill+";document.querySelector('form').requestSubmit()");
    await until(()=>evaluate("document.readyState==='complete' && document.body.textContent.includes('Column and predicate leads')"));
    await evaluate("[...document.querySelectorAll('h2')].find(e=>e.textContent==='Column and predicate leads').closest('section').scrollIntoView()");
   }
   const check=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,table:!!document.querySelector('table'),form:!!document.querySelector('form')})");
   if(check.overflow||!check.form||check.table!==(state!=='initial'))throw Error('Unexpected layout');
   const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   const bytes=Buffer.from(shot.data,'base64'),name='contract-review-'+state+'-'+width+'.png';
   await writeFile(new URL(name,root),bytes);images.push({name,width,height:900,sha256:hash(bytes)});
   checks.push({width,state,...check});
  }
 }
 const sourceHashes={};
 for(const name of ['contract-review-server.mjs','contract-coverage-planner.mjs','capture-contract-review.mjs',
  'dbt-column-review.mjs','examples/column-context/manifest.json','examples/column-context/results.json',
  'examples/column-context/context.json'])
  sourceHashes[name]=hash(await readFile(new URL(name,root)));
 await writeFile(new URL('CONTRACT-REVIEW-VISUAL.json',root),JSON.stringify({
  scope:'Headless local Chromium rendering and form submission. No human usability evaluation.',images,checks,sourceHashes},null,2)+'\n');
 console.log(JSON.stringify(checks));
}finally{socket?.close();browser?.kill();server.close();}
