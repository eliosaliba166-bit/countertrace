// Optional real-browser verification. Pass an installed Chromium executable
// and a workspace scratch directory. No browser installation is performed.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const [chrome,scratch]=process.argv.slice(2);
if(!chrome||!scratch)throw Error('Pass Chromium executable and workspace scratch directory');
const root=fileURLToPath(new URL('./',import.meta.url));
const profile=await mkdtemp(join(resolve(scratch),'countertrace-csv-cdp-'));
const server=spawn(process.execPath,[join(root,'server.mjs'),'0'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
let browser,socket;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){
 for(let i=0;i<150;i++){try{const result=await fn();if(result)return result;}catch{}await delay(100);}
 throw Error('Timed out waiting for browser state');
}
try{
 const [chunk]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server exited');})]);
 const port=Number(String(chunk).match(/127\.0\.0\.1:(\d+)/)?.[1]);assert.ok(port);
 browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
 const debug=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const pages=await (await fetch('http://127.0.0.1:'+debug+'/json/list')).json();
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 await once(socket,'open');let id=0;const pending=new Map();
 socket.addEventListener('message',event=>{
  const m=JSON.parse(event.data),p=pending.get(m.id);if(!p)return;
  pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);
 });
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},8000);
  pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));
 });
 const evaluate=async expression=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;
 };
 await send('Page.enable');await send('DOM.enable');
 await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/'});
 await until(()=>evaluate("document.readyState==='complete' && !!document.getElementById('ordersFile')?.onchange"));
 const doc=await send('DOM.getDocument');
 for(const key of ['orders','payments','outputs']){
  const node=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#'+key+'File'});
  assert.ok(node.nodeId);
  await send('DOM.setFileInputFiles',{nodeId:node.nodeId,files:[join(root,'example-'+key+'.csv')]});
  await until(()=>evaluate("document.getElementById('csvFileStatus').textContent.includes('"+key+" CSV loaded locally')"));
 }
 await evaluate("document.getElementById('aggregateCsvAudit').click()");
 await until(()=>evaluate("document.getElementById('aggregateCsvResult').textContent.includes('2 total violations')"));
 assert.match(await evaluate("document.getElementById('aggregateCsvResult').textContent"),/Global total matches/);
 console.log(JSON.stringify({scope:'Local headless Chromium file selection and HTTP audit.',files:3,violations:2,passed:true},null,2));
}finally{socket?.close();browser?.kill();server.kill();}
