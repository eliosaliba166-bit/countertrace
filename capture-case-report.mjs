// Optional headless Chromium capture of the bundled local report.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [chrome,scratch]=process.argv.slice(2);
if(!chrome||!scratch)throw Error('Pass Chromium executable and existing workspace scratch directory');
const profile=await mkdtemp(join(resolve(scratch),'countertrace-case-browser-'));
const root=new URL('./',import.meta.url),url=pathToFileURL(fileURLToPath(new URL('example-case-report/report.html',root))).href;
const hash=b=>createHash('sha256').update(b).digest('hex');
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
  try{await send('Page.navigate',{url});}catch(e){if(!e.message.includes('timed out'))throw e;}
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Join evidence review'"));
  const check=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,witnesses:document.querySelectorAll('.witness').length,metrics:document.querySelectorAll('.metric').length,columns:getComputedStyle(document.querySelector('.layout')).gridTemplateColumns})");
  assert.equal(check.overflow,false);assert.equal(check.witnesses,2);assert.equal(check.metrics,3);
  const image=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const bytes=Buffer.from(image.data,'base64'),name='case-report-'+width+'.png';
  await writeFile(new URL(name,root),bytes);images.push({name,width,height:900,sha256:hash(bytes)});
  checks.push({width,...check});
 }
 const sourceHashes={};
 for(const n of ['case-report.mjs','capture-case-report.mjs','example-case-report/report.html'])
  sourceHashes[n]=hash(await readFile(new URL(n,root)));
 const evidence={scope:'Headless Chromium screenshots of the local synthetic report. No human usability evaluation.',
  images,checks,sourceHashes};
 await writeFile(new URL('CASE-REPORT-VISUAL.json',root),JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({images:images.length,checks}));
}finally{socket?.close();browser?.kill();}
