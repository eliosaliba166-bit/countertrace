// Capture the loopback report review at desktop and mobile widths.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const [python,parser,chrome,scratch]=process.argv.slice(2);
if(!scratch)throw Error('Pass Python, SQLGlot directory, Chromium and scratch directory');
const root=new URL('./',import.meta.url),profile=await mkdtemp(join(resolve(scratch),'report-browser-'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const delay=()=>new Promise(r=>setTimeout(r,100));
async function until(fn){for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await delay();}throw Error('Capture timed out');}
let server,browser,socket;
try{
 server=spawn(python,['-I','-B',fileURLToPath(new URL('report-review-server.py',root)),parser,'--port','0'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 let output='';server.stdout.on('data',b=>output+=b);server.stderr.resume();
 const url=await until(()=>output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]);
 browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
 browser.stderr.resume();
 const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await once(socket,'open');
 let id=0;const pending=new Map();
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},10000);pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 await send('Page.enable');const images=[],checks=[];
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url});
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Review report intent'"));
  for(const state of ['control','review']){
   if(state==='review'){
    await evaluate("document.querySelector('[name=sql]').value=document.querySelector('[name=sql]').value.replace('GROUP BY','AND o.product_id = 7 GROUP BY');document.querySelector('form').requestSubmit()");
    await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h2')?.textContent==='Review required'"));
    await evaluate("document.querySelector('h2').closest('section').scrollIntoView()");
   }
   const check=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,form:!!document.querySelector('form'),result:document.querySelector('h2')?.textContent})");
   if(check.overflow||!check.form)throw Error('Unexpected layout');
   const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   const bytes=Buffer.from(shot.data,'base64'),name=`report-review-${state}-${width}.png`;
   await writeFile(new URL(name,root),bytes);images.push({name,width,height:900,sha256:hash(bytes)});checks.push({width,state,...check});
  }
  await send('Page.navigate',{url:url+'/snapshot'});
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Review SQL changes'"));
  await evaluate("document.querySelector('[name=source]').value=document.querySelector('[name=source]').value.replace('left join customer_orders','inner join customer_orders');document.querySelector('form[method=post]').requestSubmit()");
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h2')?.textContent==='Changes require review'"));
  const check=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,form:!!document.querySelector('form'),result:document.querySelector('h2')?.textContent})");
  if(check.overflow||!check.form)throw Error('Unexpected snapshot layout');
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const bytes=Buffer.from(shot.data,'base64'),name=`report-review-snapshot-${width}.png`;
  await writeFile(new URL(name,root),bytes);images.push({name,width,height:900,sha256:hash(bytes)});checks.push({width,state:'snapshot',...check});
 }
 const sourceHashes={};for(const name of ['report-review-server.py','audit-report-contract.py','example-report-contract.sql','example-report-contract.json','capture-report-review.mjs','sql-snapshot-review.py','JAFFLE-SNAPSHOT-BEHAVIOR.json'])sourceHashes[name]=hash(await readFile(new URL(name,root)));
 await writeFile(new URL('REPORT-REVIEW-VISUAL.json',root),JSON.stringify({scope:'Headless local Chromium rendering and form submission. No human usability evaluation.',images,checks,sourceHashes},null,2)+'\n');
 console.log(JSON.stringify(checks));
}finally{socket?.close();browser?.kill();server?.kill();}
