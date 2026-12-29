// Render a silent, captioned walkthrough from the local showcase only.
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const [chrome,ffmpeg,scratch]=process.argv.slice(2);if(!scratch)throw Error('Pass Chromium, FFmpeg and scratch directory');
const root=new URL('./',import.meta.url),hash=b=>createHash('sha256').update(b).digest('hex');
const work=await mkdtemp(join(resolve(scratch),'boundary-video-')),frames=new URL('boundary-video-frames/',root);
await mkdir(frames,{recursive:true});
const server=spawn(process.execPath,[fileURLToPath(new URL('showcase-server.mjs',root))],{env:{PORT:'0'},windowsHide:true,stdio:['ignore','pipe','pipe']});
let browser,socket;
async function until(fn){for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('Capture timed out');}
try{
 let output='';server.stdout.on('data',b=>output+=b);server.stderr.resume();
 const appPort=await until(()=>Number(output.match(/port (\d+)/)?.[1]));
 browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--disable-default-browser-check','--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+work,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});browser.stderr.resume();
 const port=await until(async()=>Number((await readFile(join(work,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const pages=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await once(socket,'open');
 let id=0;const pending=new Map();
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},10000);pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 const scenes=[['/','Trace a silent SQL error','Countertrace · Local data incident review'],
  ['/boundary-lab','Trace a boundary discrepancy','Open the branching investigation from the showcase.'],
  ['/boundary-lab?scenario=compensating&budget=4','Trace a boundary discrepancy','A passing final check can conceal a failed upstream boundary.'],
  ['/boundary-lab?scenario=two-faults&budget=4','Trace a boundary discrepancy','Stopping after one discrepancy leaves other branches unverified.'],
  ['/boundary-lab?scenario=compensating&budget=0','Trace a boundary discrepancy','A zero-check budget leaves the discrepancy unlocalized.'],
  ['/boundary-lab?scenario=clean&budget=4','Trace a boundary discrepancy','The declared boundaries pass on the clean fixture.']];
 const images=[];
 for(const [i,[path,heading,caption]] of scenes.entries()){
  await send('Page.navigate',{url:'http://127.0.0.1:'+appPort+path});
  await until(()=>evaluate(`document.readyState==='complete' && document.querySelector('h1')?.textContent===${JSON.stringify(heading)} && location.pathname+location.search===${JSON.stringify(path)}`));
  if(i>=2)await evaluate("document.querySelector('.result').scrollIntoView({block:'start'})");
  await evaluate(`(()=>{const c=document.createElement('div');c.textContent=${JSON.stringify(caption)};Object.assign(c.style,{position:'fixed',bottom:'16px',left:'50%',transform:'translateX(-50%)',zIndex:'9999',background:'#102522',color:'#eafbf6',border:'1px solid #67d9c0',borderRadius:'12px',padding:'12px 20px',font:'600 17px system-ui',maxWidth:'85%'});document.body.append(c);})()`);
  const shot=await send('Page.captureScreenshot',{format:'png'}),bytes=Buffer.from(shot.data,'base64'),name='frame-'+String(i+1).padStart(2,'0')+'.png';
  await writeFile(new URL(name,frames),bytes);await writeFile(join(work,name),bytes);images.push({name,caption,sha256:hash(bytes)});
 }
 await writeFile(join(work,'frames.txt'),images.map(f=>`file '${f.name}'\nduration 5`).join('\n')+`\nfile '${images.at(-1).name}'\n`);
 const video=fileURLToPath(new URL('boundary-walkthrough.mp4',root));
 await promisify(execFile)(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','frames.txt','-t','30','-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','fast','-crf','20','-movflags','+faststart',video],{cwd:work,timeout:120000,windowsHide:true});
 const sourceHashes={};for(const n of ['showcase-server.mjs','showcase.html','boundary-lab-server.mjs','boundary-investigation-lab.mjs','boundary-investigator.mjs','capture-boundary-walkthrough.mjs'])sourceHashes[n]=hash(await readFile(new URL(n,root)));
 const bytes=await readFile(video);
 await writeFile(new URL('BOUNDARY-WALKTHROUGH-EVIDENCE.json',root),JSON.stringify({scope:'Silent captioned holds of local browser states. Captions are recording-only. No public deployment.',sourceHashes,images,video:{file:'boundary-walkthrough.mp4',sha256:hash(bytes),bytes:bytes.length,seconds:30}},null,2)+'\n');
 console.log('Captured '+images.length+' local walkthrough scenes');
}finally{socket?.close();browser?.kill();server.kill();}
