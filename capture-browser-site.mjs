import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createBrowserServer} from './browser/serve.mjs';
const [chrome,scratch,output]=process.argv.slice(2);
if(!chrome||!scratch||!output)throw Error('Pass <chromium-executable> <scratch-dir> <new-output-dir>');
const tempProfile=await mkdtemp(join(resolve(scratch),'countertrace-headless-'));
const profile=join(tempProfile,'profile');await mkdir(profile);
const server=createBrowserServer();server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
let browser,socket,stderr='';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,limit=15000){
 const end=Date.now()+limit;
 while(Date.now()<end){
  if(browser?.exitCode!==null&&browser?.exitCode!==undefined)throw Error('Chromium exited: '+stderr);
  try{const v=await fn();if(v)return v;}catch{}
  await sleep(100);
 }
 throw Error('Headless browser timed out. '+stderr.slice(-1200));
}
const sha=b=>createHash('sha256').update(b).digest('hex');
try{
 browser=spawn(chrome,['--headless=new','--no-sandbox',
  '--disable-gpu','--disable-breakpad','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
 browser.on('error',e=>{stderr+=e.message;});
 browser.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-3000);});
 const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]),20000);
 const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
 socket=new WebSocket(target.webSocketDebuggerUrl);await once(socket,'open');
 let id=0;const pending=new Map(),requests=[],exceptions=[];
 socket.addEventListener('message',e=>{
  const m=JSON.parse(e.data);
  if(m.method==='Network.requestWillBeSent')requests.push(m.params.request.url);
  if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.text);
  const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);
  m.error?p.reject(Error(m.error.message)):p.resolve(m.result);
 });
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},10000);
  pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));
 });
 async function evaluate(expression){
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;
 }
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 await mkdir(resolve(output));const images=[],checks=[];
 async function shot(name,width){
  const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const b=Buffer.from(r.data,'base64');await writeFile(join(resolve(output),name),b);
  images.push({name,width,height:900,sha256:sha(b)});
 }
 async function navigate(path,ready){
  await evaluate('location.href='+JSON.stringify(origin+path)+'; true');
  await until(()=>evaluate("document.readyState==='complete' && location.pathname==="+JSON.stringify(path)+" && ("+ready+")"));
 }
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await navigate('/','!!document.querySelector("#run")');
  await evaluate('document.querySelector("#run").click()');
  await until(()=>evaluate("document.querySelector('#results .violation')!==null"));
  const home=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,export:!document.querySelector('#export').disabled})");
  if(home.overflow||!home.export)throw Error('Pricing layout or witness export failed');
  checks.push({width,page:'pricing',...home});await shot('pricing-'+width+'.png',width);
  await navigate('/dbt.html','!!document.querySelector("#example")');
  await evaluate('document.querySelector("#example").click()');
  await until(()=>evaluate("document.querySelector('#status').textContent.includes('advisory')"));
  const dbt=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,leads:document.querySelectorAll('#leads .result').length,export:!document.querySelector('#export').disabled})");
  if(dbt.overflow||!dbt.leads||!dbt.export)throw Error('dbt layout or report failed');
  checks.push({width,page:'dbt',...dbt});await shot('dbt-'+width+'.png',width);
  await navigate('/contracts.html','!!document.querySelector("#full")');
  await evaluate('document.querySelector("#full").click()');
  await until(()=>evaluate("document.querySelector('#result').textContent.includes('violation')"));
  const contract=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,result:document.querySelector('#result').textContent})");
  if(contract.overflow)throw Error('Contract layout overflow');
  checks.push({width,page:'contracts',overflow:contract.overflow});
  await navigate('/public-search.html','!!document.querySelector("#run")');
  await evaluate('document.querySelector("#run").click()');
  await until(()=>evaluate("document.querySelector('#result').textContent.includes('violation')"));
  const search=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth})");
  if(search.overflow)throw Error('Public search layout overflow');
  checks.push({width,page:'public-search',...search});
 }
 const external=requests.filter(url=>!url.startsWith(origin+'/')&&url!=='about:blank');
 if(external.length||exceptions.length)throw Error('Unexpected network or runtime errors '+JSON.stringify({external,exceptions}));
 await writeFile(join(resolve(output),'evidence.json'),JSON.stringify({scope:'Local headless Chromium run. Network events are CDP observations.',
  images,checks,externalRequests:external.length,runtimeExceptions:exceptions.length},null,2)+'\n');
 console.log('Verified '+checks.length+' headless page runs');
}catch(error){
 throw Error(error.message+'\nChromium diagnostics: '+stderr.slice(-1200));
}finally{
 socket?.close();server.close();
 if(browser?.pid&&browser.exitCode===null){
  if(process.platform==='win32')spawnSync('taskkill',['/PID',String(browser.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
  else browser.kill();
  await Promise.race([once(browser,'exit').catch(()=>{}),sleep(5000)]);
 }
 await rm(tempProfile,{recursive:true,force:true,maxRetries:12,retryDelay:500}).catch(error=>console.warn('Temporary profile cleanup deferred: '+error.message));
}
