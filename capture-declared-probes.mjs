import {createDeclaredProbeServer} from './declared-probe-server.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [chrome,scratch]=process.argv.slice(2);
if(!scratch)throw Error('Pass Chromium and an existing scratch directory');
const profile=await mkdtemp(join(resolve(scratch),'declared-browser-'));
const server=createDeclaredProbeServer();server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port;
const root=new URL('./',import.meta.url),hash=b=>createHash('sha256').update(b).digest('hex');
async function until(fn){
 for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await new Promise(r=>setTimeout(r,100));}
 throw Error('Capture timed out');
}
let browser,socket;
try{
 browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
  {windowsHide:true,stdio:['ignore','ignore','pipe']});browser.stderr.resume();
 const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await once(socket,'open');
 let id=0;const pending=new Map();
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;
  pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},10000);
  pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 await send('Page.enable');const images=[],checks=[];
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url});await until(()=>evaluate("document.readyState==='complete' && !!document.querySelector('form')"));
  await evaluate("document.querySelector('form').requestSubmit()");
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('.result h2')?.textContent==='Probe recommended'"));
  const check=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,result:!!document.querySelector('.result .probe'),form:!!document.querySelector('textarea')})");
  if(check.overflow||!check.result||!check.form)throw Error('Unexpected layout');
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const bytes=Buffer.from(shot.data,'base64'),name='declared-probes-'+width+'.png';
  await writeFile(new URL(name,root),bytes);images.push({name,width,height:900,sha256:hash(bytes)});checks.push({width,...check});
 }
 const sourceHashes={};for(const n of ['declared-probe-server.mjs','declared-probe-planner.mjs','example-declared-probes.json','capture-declared-probes.mjs'])
  sourceHashes[n]=hash(await readFile(new URL(n,root)));
 await writeFile(new URL('DECLARED-PROBE-VISUAL.json',root),JSON.stringify({scope:'Local headless form rendering only. No human usability assessment.',images,checks,sourceHashes},null,2)+'\n');
 console.log(JSON.stringify(checks));
}finally{socket?.close();browser?.kill();server.close();}
