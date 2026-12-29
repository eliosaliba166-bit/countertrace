import {createCountertraceWorkspace} from './countertrace-workspace.mjs';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const [chrome,ffmpeg,scratch]=process.argv.slice(2);
if(!scratch)throw Error('Pass Chromium, FFmpeg and an existing scratch directory');
const root=new URL('./',import.meta.url),hash=b=>createHash('sha256').update(b).digest('hex');
const work=await mkdtemp(join(resolve(scratch),'guided-video-')),profile=await mkdtemp(join(resolve(scratch),'workspace-browser-'));
const frames=new URL('guided-video-frames/',root);await mkdir(frames,{recursive:true});
const server=await createCountertraceWorkspace();server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
async function until(fn){for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('Capture timed out');}
let browser,socket,browserErrors='';
try{
 browser=spawn(chrome,['--headless=new',...(process.env.COUNTERTRACE_DISABLE_GPU==='1'?['--disable-gpu']:[]),'--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
  {windowsHide:true,stdio:['ignore','ignore','pipe']});
 browser.stderr.on('data',b=>{browserErrors=(browserErrors+b.toString()).slice(-1500);});
 const port=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
 socket=new WebSocket(target.webSocketDebuggerUrl);await once(socket,'open');
 let id=0;const pending=new Map();
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;
  pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},10000);
  pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 const scenes=[
  ['/','Find the silent SQL fault.','Start the guided local incident.'],
  ['/two-column-export','Audit pricing outputs.','Paste recorded amount, discount and net cents.'],
  ['/two-column-export','Audit pricing outputs.','Run a full scan to check every supplied row.',true],
  ['/two-column?case=rare-pair&budget=8','Investigate two inputs.','A bounded sample can miss a rare input pair.'],
  ['/sql-aware-lab?case=rare-pair&budget=8','Probe SQL decision boundaries.','SQL-aware probes find the hidden pair.'],
  ['/dbt-replay?case=compensating&step=1','Follow the investigation.','Review recorded dbt decisions and run receipts.']
 ];
 const images=[];
 for(const [i,[path,heading,caption,submit]] of scenes.entries()){
  console.log('Capturing scene '+(i+1)+' '+path);
  await send('Page.navigate',{url:origin+path});
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==="+JSON.stringify(heading)+
   " && location.pathname+location.search==="+JSON.stringify(path)));
  if(submit){
   await evaluate("(()=>{document.querySelector('[name=full]').checked=true;document.querySelector('form').requestSubmit();})()");
   await until(()=>evaluate("document.readyState==='complete' && !!document.querySelector('section.result')"));
  }
  await evaluate("(()=>{const c=document.createElement('div');c.textContent="+JSON.stringify(caption)+
   ";Object.assign(c.style,{position:'fixed',bottom:'16px',left:'50%',transform:'translateX(-50%)',zIndex:'9999',background:'#102522',color:'#eafbf6',border:'1px solid #67d9c0',borderRadius:'12px',padding:'12px 20px',font:'600 17px system-ui',maxWidth:'85%'});document.body.append(c);})()");
  const shot=await send('Page.captureScreenshot',{format:'png'}),bytes=Buffer.from(shot.data,'base64');
  const name='frame-'+String(i+1).padStart(2,'0')+'.png';
  await writeFile(new URL(name,frames),bytes);await writeFile(join(work,name),bytes);
  images.push({name,path,caption,sha256:hash(bytes)});
 }
 await writeFile(join(work,'frames.txt'),images.map(f=>"file '"+f.name+"'\nduration 5").join('\n')+"\nfile '"+images.at(-1).name+"'\n");
 const video=fileURLToPath(new URL('guided-walkthrough.mp4',root));
 await promisify(execFile)(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','frames.txt',
  '-t','30','-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','fast','-crf','20','-movflags','+faststart',video],
  {cwd:work,timeout:120000,windowsHide:true});
 const sourceHashes={};for(const n of ['countertrace-workspace.mjs','workspace-hero.html','workspace-csv-audit.mjs','jaffle-declared-workflow.mjs',
  'jaffle-active-sql.mjs','declared-probe-planner.mjs','capture-guided-walkthrough.mjs','vendor/jaffle-shop/models-staging-stg_payments.sql',
  'two-column-export-audit.mjs','two-column-export-page.mjs','auditable-probe-agent.mjs','two-column-page.mjs','two-column-sql.mjs','two-column-investigator.mjs','dbt-evidence-replay.mjs','DBT-BRANCH-INVESTIGATION-EVIDENCE.json',
  'sql-aware-page.mjs','sql-aware-scenario.mjs','SQL-AWARE-PLANS.json'])
  sourceHashes[n]=hash(await readFile(new URL(n,root)));
 const bytes=await readFile(video);
 await writeFile(new URL('GUIDED-WALKTHROUGH-EVIDENCE.json',root),JSON.stringify({
  scope:'Silent captioned holds of local browser states. Captions are recording-only. No hosted deployment.',
  sourceHashes,images,video:{file:'guided-walkthrough.mp4',sha256:hash(bytes),bytes:bytes.length,seconds:30}
 },null,2)+'\n');
 console.log('Captured '+images.length+' guided scenes');
}catch(error){console.error('Browser exit:',browser?.exitCode,'Diagnostic:',browserErrors);throw error;}
finally{socket?.close();browser?.kill();server.close();}


