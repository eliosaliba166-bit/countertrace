import {createRequire} from 'node:module';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {once} from 'node:events';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
const [playwrightPath,chrome,ffmpeg,scratch,output]=process.argv.slice(2);
if(!output)throw Error('Pass Playwright, Chromium, FFmpeg, scratch directory and a new output path');
const {chromium}=createRequire(import.meta.url)(playwrightPath);
const dir=await mkdtemp(join(resolve(scratch),'live-capture-'));
const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),'0'],
 {stdio:['ignore','pipe','pipe']});
let browser,cdp;
const frames=[];
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server exited')}),
  new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),8000);t.unref()})]);
 const url=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(!url)throw Error('Missing URL');
 browser=await chromium.launch({executablePath:chrome,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
 cdp=await page.context().newCDPSession(page);
 cdp.on('Page.screencastFrame',event=>{
  if(frames.length<1200){
   const name='frame-'+String(frames.length).padStart(5,'0')+'.jpg';
   writeFileSync(join(dir,name),Buffer.from(event.data,'base64'));
   frames.push({name,at:performance.now()});
  }
  cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:85,maxWidth:1440,maxHeight:900,everyNthFrame:1});
 await page.goto(url+'/');await page.locator('#report .status').waitFor();
 const pause=()=>page.waitForTimeout(4000);
 const caption=async text=>page.evaluate(text=>{
  let bar=document.getElementById('recording-caption');
  if(!bar){
   bar=document.createElement('div');bar.id='recording-caption';bar.setAttribute('aria-hidden','true');
   Object.assign(bar.style,{position:'fixed',bottom:'18px',left:'50%',transform:'translateX(-50%)',
    zIndex:'9999',background:'#102522',color:'#eafbf6',border:'1px solid #67d9c0',borderRadius:'12px',
    padding:'12px 20px',font:'600 16px system-ui',boxShadow:'0 6px 24px #0008',pointerEvents:'none'});
   document.body.append(bar);
  }
  bar.textContent=text;
 },text);
 await page.evaluate(()=>window.scrollTo(0,0));
 await caption('01 · Countertrace investigates silent numeric drift');await pause();
 await page.locator('#heroRun').click();
 await page.locator('#judgeResult').getByText('One incident · payment scale drift').waitFor();
 const incident=page.locator('#judgeResult .causal-trace').first();
 await incident.locator('.causal-node').nth(0).evaluate(e=>e.scrollIntoView({block:'center'}));
 await caption('02 · A local SQL scale fault affects 98 order totals');await pause();
 await incident.locator('.causal-node').nth(1).evaluate(e=>e.scrollIntoView({block:'center'}));
 await caption('03 · The candidate factor is checked on 37 held-out payments');await pause();
 await incident.locator('.causal-node').nth(2).evaluate(e=>e.scrollIntoView({block:'center'}));
 await caption('04 · Replay the candidate SQL in an in-memory sandbox');await pause();
 await incident.locator('.causal-outcome').evaluate(e=>e.scrollIntoView({block:'center'}));
 await caption('05 · Rollback restores the fault. Human approval remains required');await pause();
 await page.locator('#judgeResult').getByText('How the errors cancel').evaluate(e=>e.scrollIntoView({block:'start'}));
 await caption('06 · Separate synthetic trace shows errors cancelling at the output');await pause();
 const end=performance.now();await cdp.send('Page.stopScreencast');
 if(frames.length<2||frames.length>=1200)throw Error('Insufficient or excessive capture frames');
 const list=frames.map((f,i)=>"file '"+f.name+"'\nduration "+
  Math.max(1/30,((frames[i+1]?.at??end)-f.at)/1000).toFixed(4)).join('\n')+
  "\nfile '"+frames.at(-1).name+"'\n";
 await writeFile(join(dir,'frames.txt'),list);
 await promisify(execFile)(ffmpeg,['-n','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','frames.txt',
  '-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','fast','-crf','20','-movflags','+faststart',resolve(output)],
  {cwd:dir,timeout:120000,maxBuffer:1024*1024,windowsHide:true});
 console.log(JSON.stringify({frames:frames.length,seconds:(end-frames[0].at)/1000,
  scope:'Continuous Chromium screencast of local automated interactions. Silent, with no external deployment.'},null,2));
}finally{
 if(browser)await browser.close();
 child.kill();
}
