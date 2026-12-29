// Headless browser check using only Node and an installed Chromium executable.
import {spawn,execFile} from 'node:child_process';
import {once} from 'node:events';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const [chrome,scratch,screenshot,evidenceFile,ffmpeg,video,mode]=process.argv.slice(2);
if(!chrome||!scratch)throw Error('Pass Chromium executable and an existing scratch directory');
const profile=await mkdtemp(join(resolve(scratch),'countertrace-cdp-'));
const server=spawn(process.execPath,[fileURLToPath(new URL('./showcase-server.mjs',import.meta.url))],
 {env:{PORT:'0'},stdio:['ignore','pipe','pipe']});
let browser,socket;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const deadline=(promise,label)=>Promise.race([promise,new Promise((_,reject)=>{
 const timer=setTimeout(()=>reject(Error(label+' timed out')),20000);timer.unref();
})]);
async function until(fn){
 for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await delay(100);}
 throw Error('Timed out waiting for browser state');
}
try{
 const [chunk]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server exited');})]);
 const port=Number(String(chunk).match(/port (\d+)/)?.[1]);assert.ok(port);
 browser=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions','--remote-debugging-port=0',
  '--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
 const debug=await until(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const pages=await (await fetch('http://127.0.0.1:'+debug+'/json/list',{signal:AbortSignal.timeout(8000)})).json();
 const page=pages.find(p=>p.type==='page');assert.ok(page?.webSocketDebuggerUrl);
 socket=new WebSocket(page.webSocketDebuggerUrl);await deadline(once(socket,'open'),'WebSocket open');
 let id=0,recording=null;const pending=new Map();
 socket.addEventListener('message',event=>{
  const m=JSON.parse(event.data);
  if(m.method==='Page.screencastFrame'){
   if(recording&&recording.frames.length<1500){
    const name='frame-'+String(recording.frames.length).padStart(5,'0')+'.jpg';
    writeFileSync(join(recording.dir,name),Buffer.from(m.params.data,'base64'));
    recording.frames.push({name,at:performance.now()});
   }
   socket.send(JSON.stringify({id:++id,method:'Page.screencastFrameAck',params:{sessionId:m.params.sessionId}}));return;
  }
  if(!m.id)return;
  const p=pending.get(m.id);if(!p)return;pending.delete(m.id);
  m.error?p.reject(Error(m.error.message)):p.resolve(m.result);
 });
 const send=(method,params={})=>deadline(new Promise((resolve,reject)=>{
  const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));
 }),method);
 const evaluate=async expression=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;
 };
 await send('Page.enable');await send('Runtime.enable');const checks=[];
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/'});
  await until(()=>evaluate("document.readyState==='complete' && !!document.getElementById('run')?.onclick"));
  await evaluate("document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('Rollback restored 98')"));
  await evaluate("document.querySelector('#evidence summary').click()");
  assert.equal(await evaluate("document.querySelectorAll('#evidence-body tbody tr').length"),3);
  assert.equal(await evaluate("document.querySelectorAll('#evidence-body .trace li').length"),7);
  assert.match(await evaluate("document.getElementById('evidence-body').textContent"),/Upstream schema subset · 0 violations across 99 orders/);
  assert.equal(await evaluate("document.querySelector('#comparison .schema-count').textContent"),'0');
  assert.equal(await evaluate("document.querySelector('#comparison .contract-count').textContent"),'98');
  assert.equal(await evaluate("document.getElementById('evidence').open"),true);
  const packet=await evaluate(`(async()=>{
   const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;let blob,name;
   try{URL.createObjectURL=b=>{blob=b;return 'blob:local-test';};
    HTMLAnchorElement.prototype.click=function(){name=this.download;};
    document.getElementById('download-packet').click();
    return {name,body:JSON.parse(await blob.text())};
   }finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;}
  })()`);
  assert.equal(packet.name,'countertrace-scale-review.json');
  assert.equal(packet.body.schemaVersion,1);assert.equal(packet.body.incident.state,'review');
  assert.equal(packet.body.incident.trace.at(-1).status,'restored');
  const downloads=join(profile,'downloads-'+width);await mkdir(downloads);
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  await evaluate("document.getElementById('download-packet').click()");
  const saved=await until(async()=>JSON.parse(await readFile(join(downloads,'countertrace-scale-review.json'),'utf8')));
  assert.equal(saved.incident.state,'review');assert.equal(saved.incident.trace.at(-1).status,'restored');
  const dimensions=await evaluate('({viewport:innerWidth,document:document.documentElement.scrollWidth})');
  assert.ok(dimensions.document<=dimensions.viewport+1);
  if(screenshot&&width===1440){
   const image=await send('Page.captureScreenshot',{format:'png'});await writeFile(resolve(screenshot),Buffer.from(image.data,'base64'));
  }
  await evaluate("document.getElementById('scenario').value='conditional';document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('unsupported SQL')"));
  assert.equal(await evaluate("document.querySelectorAll('#evidence-body table').length"),0);
  assert.equal(await evaluate("document.querySelectorAll('#evidence-body .trace li').length"),4);
  await evaluate("document.getElementById('scenario').value='downstream';document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('downstream aggregation')"));
  assert.equal(await evaluate("document.querySelectorAll('#evidence-body .trace li').length"),3);
  assert.match(await evaluate("document.getElementById('evidence-body').textContent"),/Order 1 · total · observed .* vs expected/);
  await evaluate("document.getElementById('scenario').value='healthy';document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('Sampled contracts match')"));
  await evaluate("document.getElementById('sum-run').click()");
  await until(()=>evaluate("document.getElementById('sum-status')?.textContent.includes('Matching totals conceal')"));
  assert.equal(await evaluate("document.querySelectorAll('#sum-witnesses tr').length"),2);
  assert.equal(await evaluate("document.getElementById('sum-evidence').hidden"),false);
    await evaluate("document.getElementById('stripe-run').click()");
    await until(()=>evaluate("document.getElementById('stripe-status')?.textContent.includes('8 of 9 synthetic rows differ')"));
    assert.equal(await evaluate("document.querySelectorAll('#stripe-witnesses tr').length"),3);
  await evaluate("document.getElementById('dbt-run').click()");
  await until(()=>evaluate("document.getElementById('dbt-status')?.textContent.includes('2 observed failures')"));
  assert.equal(await evaluate("document.querySelectorAll('#dbt-witnesses tr').length"),2);
  assert.match(await evaluate("document.getElementById('econ-result').textContent"),/net \$150.*break-even at 10 incidents/);
  await evaluate("document.getElementById('econ-minutes').value='-15';document.getElementById('econ-minutes').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.match(await evaluate("document.getElementById('econ-result').textContent"),/net -\$450.*no positive time-based break-even/);
  await evaluate("document.getElementById('econ-minutes').value='';document.getElementById('econ-minutes').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.match(await evaluate("document.getElementById('econ-result').textContent"),/Enter valid assumptions/);
  await evaluate("document.getElementById('econ-minutes').value='15';document.getElementById('econ-minutes').dispatchEvent(new Event('input',{bubbles:true}))");
  await evaluate("document.querySelector('a[href=\"/boundary-lab\"]').click()");
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Trace a boundary discrepancy'"));
  assert.equal(await evaluate("!!document.querySelector('a[href=\"/boundary-evidence\"]')"),true);
  await evaluate("document.querySelector('[name=scenario]').value='two-faults';document.querySelector('form').requestSubmit()");
  await until(()=>evaluate("document.readyState==='complete' && location.search.includes('two-faults') && document.body.textContent.includes('test.lab.raw_a')"));
  assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),true);
   checks.push({width,dimensions,scenarios:4,evidenceTable:true,economics:true,packet:true,contributions:true,stripe:true,dbt:true,boundaryLab:true});
 }
 const version=await send('Browser.getVersion');
 const report={scope:'Local headless Chromium interaction checks. No public deployment tested.',
  browser:version.product,checks};
 if(ffmpeg&&video&&mode==='continuous'){
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/'});
  await until(()=>evaluate("document.readyState==='complete' && !!document.getElementById('run')?.onclick"));
  const dir=join(profile,'continuous');await mkdir(dir);recording={dir,frames:[]};
  const caption=async(text,focus=null)=>evaluate(`(()=>{let c=document.getElementById('record-caption');
   if(!c){c=document.createElement('div');c.id='record-caption';Object.assign(c.style,{position:'fixed',bottom:'18px',
    left:'50%',transform:'translateX(-50%)',zIndex:'9999',background:'#102522',color:'#eafbf6',
    border:'1px solid #67d9c0',borderRadius:'12px',padding:'12px 20px',font:'600 17px system-ui',maxWidth:'85%',pointerEvents:'none'});
    document.body.append(c);}c.textContent=${JSON.stringify(text)};
    ${focus?`document.querySelector(${JSON.stringify(focus)}).scrollIntoView({block:'center'});`:'window.scrollTo(0,0);'}})()`);
  await send('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:1440,maxHeight:900,everyNthFrame:1});
  await caption('01 · Countertrace investigates plausible numbers with incorrect units.');await delay(3500);
  await evaluate("document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('Rollback restored 98')"));
  await caption('02 · An injected scale fault affects 98 of 99 orders.','#result');await delay(3500);
  await evaluate("document.getElementById('evidence').open=true");
  await caption('03 · The schema subset passes while monetary totals fail.','#comparison');await delay(4000);
  await evaluate("document.getElementById('evidence').open=true");
  await caption('04 · Training rows rank bounded divisor candidates.','#evidence-body .table-wrap');await delay(4000);
  await caption('05 · The execution trace records each decision and elapsed time.','#evidence-body .trace');await delay(4000);
  await caption('06 · Separate holdouts pass. The SQL replay rolls back for human review.','#flow');await delay(4000);
  await evaluate("document.getElementById('scenario').value='conditional';document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('unsupported SQL')"));
  await caption('07 · An unapproved conditional change triggers abstention.','#result');await delay(3500);
  await evaluate("document.getElementById('scenario').value='healthy';document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('Sampled contracts match')"));
  await caption('08 · The healthy control requires no correction.','#result');await delay(3500);
  await evaluate("document.getElementById('sum-run').click()");
  await until(()=>evaluate("document.getElementById('sum-status')?.textContent.includes('Matching totals conceal')"));
  await caption('09 · Matching group totals can conceal incorrect source contributions.','#sum-evidence');await delay(4500);
  await send('Page.stopScreencast');const end=performance.now(),frames=recording.frames;recording=null;
  if(frames.length<3||frames.length>=1500)throw Error('Invalid screencast frame count');
  const list=frames.map((f,i)=>`file '${f.name}'\nduration ${Math.max(1/30,((frames[i+1]?.at??end)-f.at)/1000).toFixed(4)}`).join('\n')+
   `\nfile '${frames.at(-1).name}'\n`;
  await writeFile(join(dir,'frames.txt'),list);
  await promisify(execFile)(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','frames.txt',
   '-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','fast','-crf','20','-movflags','+faststart',resolve(video)],
   {cwd:dir,timeout:120000,windowsHide:true});
  const encoded=await readFile(resolve(video));
  report.walkthrough={scope:'Continuous headless browser screencast of local interactions. Captions are recording-only. Silent.',
   frames:frames.length,captureSeconds:(end-frames[0].at)/1000,sha256:createHash('sha256').update(encoded).digest('hex'),bytes:encoded.length};
 }else if(ffmpeg&&video){
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/'});
  await until(()=>evaluate("document.readyState==='complete' && !!document.getElementById('run')?.onclick"));
  const frames=join(profile,'frames');await mkdir(frames);
  const captions=[];
  const capture=async(text,focus)=>{
   await evaluate(`(()=>{let c=document.getElementById('record-caption');if(!c){c=document.createElement('div');c.id='record-caption';
    Object.assign(c.style,{position:'fixed',bottom:'18px',left:'50%',transform:'translateX(-50%)',zIndex:'9999',
     background:'#102522',color:'#eafbf6',border:'1px solid #67d9c0',borderRadius:'12px',padding:'12px 20px',
     font:'600 17px system-ui',boxShadow:'0 6px 24px #0008',maxWidth:'85%',pointerEvents:'none'});document.body.append(c);}
    c.textContent=${JSON.stringify(text)};${focus?`document.querySelector(${JSON.stringify(focus)}).scrollIntoView({block:'center'});`:'window.scrollTo(0,0);'}})()`);
   const shot=await send('Page.captureScreenshot',{format:'png'});
   const name='frame-'+String(captions.length).padStart(2,'0')+'.png';
   await writeFile(join(frames,name),Buffer.from(shot.data,'base64'));captions.push({name,text,seconds:5});
  };
  await capture('01 · Countertrace investigates plausible numbers with incorrect units.');
  await evaluate("document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('Rollback restored 98')"));
  await capture('02 · An injected scale fault affects 98 of 99 orders.','#result');
  await evaluate("document.getElementById('evidence').open=true");
  await capture('03 · Training rows rank bounded divisor candidates.','#evidence');
  await capture('04 · Separate holdouts pass. The SQL replay rolls back for human review.','#flow');
  await evaluate("document.getElementById('scenario').value='conditional';document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('unsupported SQL')"));
  await capture('05 · An unapproved conditional change triggers abstention.','#result');
  await evaluate("document.getElementById('scenario').value='healthy';document.getElementById('run').click()");
  await until(()=>evaluate("document.getElementById('rollback')?.textContent.includes('Sampled contracts match')"));
  await capture('06 · The healthy control requires no correction.','#result');
  const list=captions.map(c=>`file '${c.name}'\nduration ${c.seconds}`).join('\n')+`\nfile '${captions.at(-1).name}'\n`;
  await writeFile(join(frames,'frames.txt'),list);
  await promisify(execFile)(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','frames.txt',
   '-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','fast','-crf','20','-movflags','+faststart',resolve(video)],
   {cwd:frames,timeout:120000,windowsHide:true});
  const encoded=await readFile(resolve(video));
  report.walkthrough={scope:'Captioned holds of captured live browser states. Silent, locally executed, no public deployment.',
   sha256:createHash('sha256').update(encoded).digest('hex'),bytes:encoded.length,captions};
 }
 if(evidenceFile)await writeFile(resolve(evidenceFile),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}finally{socket?.close();browser?.kill();server.kill();}
