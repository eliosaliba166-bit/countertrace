import {createCountertraceWorkspace} from './countertrace-workspace.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [chrome,scratch]=process.argv.slice(2);
if(!scratch)throw Error('Pass Chromium and an existing scratch directory');
const profile=await mkdtemp(join(resolve(scratch),'workspace-browser-'));
const server=await createCountertraceWorkspace();server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port;
const root=new URL('./',import.meta.url),hash=b=>createHash('sha256').update(b).digest('hex');
async function until(fn){
 for(let i=0;i<150;i++){try{const v=await fn();if(v)return v;}catch{}await new Promise(r=>setTimeout(r,100));}
 throw Error('Capture timed out');
}
let browser,socket;
try{
 browser=spawn(chrome,['--headless=new',...(process.env.COUNTERTRACE_DISABLE_GPU==='1'?['--disable-gpu']:[]),'--no-first-run','--no-default-browser-check',
  '--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
  {windowsHide:true,stdio:['ignore','ignore','pipe']});browser.stderr.resume();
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
 const shot=async name=>{
  const data=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const bytes=Buffer.from(data.data,'base64');await writeFile(new URL(name,root),bytes);return hash(bytes);
 };
 await send('Page.enable');const images=[],checks=[];
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url});
  await until(()=>evaluate("document.readyState==='complete' && !!document.querySelector('a[href=\"/declared-probes\"]')"));
  const home=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,link:!!document.querySelector('a[href=\"/declared-probes\"]')})");
  if(home.overflow||!home.link)throw Error('Unexpected showcase layout');
  const name='workspace-home-'+width+'.png';images.push({name,width,height:900,sha256:await shot(name)});
  await evaluate("document.querySelector('a[href=\"/declared-probes\"]').click()");
  await until(()=>evaluate("document.readyState==='complete' && !!document.querySelector('form[action=\"/declared-probes/plan\"]')"));
  await evaluate("document.querySelector('form').requestSubmit()");
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('.result h2')?.textContent==='Probe recommended'"));
  const result=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,back:!!document.querySelector('header a[href=\"/\"]'),probe:!!document.querySelector('.probe')})");
  if(result.overflow||!result.back||!result.probe)throw Error('Unexpected planner layout');
  const resultName='workspace-planner-'+width+'.png';images.push({name:resultName,width,height:900,sha256:await shot(resultName)});
  await send('Page.navigate',{url});
  await until(()=>evaluate("document.readyState==='complete' && !!document.querySelector('a[href=\"/jaffle-canary\"]')"));
  await evaluate("document.querySelector('a[href=\"/jaffle-canary\"]').click()");
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Test a transformation'"));
  await evaluate("document.querySelector('.action').click()");
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('ol')?.children.length>=2"));
  const canary=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,trace:document.querySelectorAll('ol li').length>=2,source:!!document.querySelector('details')})");
  if(canary.overflow||!canary.trace||!canary.source)throw Error('Unexpected canary layout');
  const canaryName='workspace-canary-'+width+'.png';images.push({name:canaryName,width,height:900,sha256:await shot(canaryName)});
  await send('Page.navigate',{url:url+'/jaffle-canary?case=unknown_validation&step=6&audit=1'});
  await until(()=>evaluate("document.readyState==='complete' && document.body.textContent.includes('Exhaustive local audit found a counterexample')"));
  const audit=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,witness:document.body.textContent.includes('1777')})");
  if(audit.overflow||!audit.witness)throw Error('Unexpected audit layout');
  const auditName='workspace-audit-'+width+'.png';images.push({name:auditName,width,height:900,sha256:await shot(auditName)});
  await send('Page.navigate',{url:url+'/dbt-replay?case=compensating&step=1'});
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Follow the investigation.'"));
  const replay=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,receipt:document.body.textContent.includes('test.shop.staging_matches_raw'),recorded:document.body.textContent.includes('they do not execute a new dbt run')})");
  if(replay.overflow||!replay.receipt||!replay.recorded)throw Error('Unexpected dbt replay layout');
  const replayName='workspace-replay-'+width+'.png';images.push({name:replayName,width,height:900,sha256:await shot(replayName)});
  await send('Page.navigate',{url:url+'/two-column?case=only-large&budget=8'});
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Investigate two inputs.'"));
  const twoColumn=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,witness:document.body.textContent.includes('Contract violation found')})");
  if(twoColumn.overflow||!twoColumn.witness)throw Error('Unexpected two-column layout');
  const twoName='workspace-two-column-'+width+'.png';images.push({name:twoName,width,height:900,sha256:await shot(twoName)});
  await send('Page.navigate',{url:url+'/two-column-export'});
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Audit pricing outputs.'"));
  const exportForm=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,form:!!document.querySelector('form[action=\"/two-column-export\"]')})");
  if(exportForm.overflow||!exportForm.form)throw Error('Unexpected export form layout');
  const exportName='workspace-export-'+width+'.png';images.push({name:exportName,width,height:900,sha256:await shot(exportName)});
  await send('Page.navigate',{url:url+'/sql-aware-lab?case=rare-pair&budget=8'});
  await until(()=>evaluate("document.readyState==='complete' && document.querySelector('h1')?.textContent==='Probe SQL decision boundaries.'"));
  const sqlAware=await evaluate("({overflow:document.documentElement.scrollWidth>innerWidth,witness:document.body.textContent.includes('Contract violation found')})");
  if(sqlAware.overflow||!sqlAware.witness)throw Error('Unexpected SQL-aware layout');
  const sqlName='workspace-sql-aware-'+width+'.png';images.push({name:sqlName,width,height:900,sha256:await shot(sqlName)});
  checks.push({width,home,result,canary,audit,replay,twoColumn,exportForm,sqlAware});
 }
 const sourceHashes={};
 for(const n of ['countertrace-workspace.mjs','declared-probe-server.mjs','declared-probe-planner.mjs','example-declared-probes.json',
  'showcase-server.mjs','showcase.html','local-security.mjs','capture-workspace.mjs',
  'jaffle-declared-workflow.mjs','jaffle-active-sql.mjs','vendor/jaffle-shop/models-staging-stg_payments.sql','workspace-hero.html','workspace-csv-audit.mjs','dbt-evidence-replay.mjs','DBT-BRANCH-INVESTIGATION-EVIDENCE.json','two-column-page.mjs','two-column-sql.mjs','two-column-investigator.mjs','two-column-export-audit.mjs','two-column-export-page.mjs',
  'sql-aware-page.mjs','sql-aware-scenario.mjs','SQL-AWARE-PLANS.json'])
  sourceHashes[n]=hash(await readFile(new URL(n,root)));
 await writeFile(new URL('WORKSPACE-VISUAL.json',root),JSON.stringify({scope:'Headless loopback navigation and form submission only. No usability study.',images,checks,sourceHashes},null,2)+'\n');
 console.log(JSON.stringify(checks));
}finally{socket?.close();browser?.kill();server.close();}

