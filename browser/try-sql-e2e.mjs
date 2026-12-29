import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createBrowserServer } from './serve.mjs';

const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const dir=await mkdtemp(join(tmpdir(),'countertrace-try-sql-'));
const server=createBrowserServer();server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const origin=`http://127.0.0.1:${server.address().port}`,browser=spawn(edge,[`--user-data-dir=${join(dir,'profile')}`,'--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=0','--no-first-run','about:blank'],{stdio:'ignore'});
let socket;
try{
 const active=join(dir,'profile','DevToolsActivePort');for(let i=0;i<100;i++){try{await readFile(active,'utf8');break}catch{await delay(100)}}
 const port=(await readFile(active,'utf8')).split(/\s+/)[0],target=await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'}).then(r=>r.json());
 socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 let id=0;const pending=new Map(),errors=[];socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};
 const call=(method,params={})=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);socket.send(JSON.stringify({id:n,method,params}))});
 const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.result.value;
 await call('Page.enable');await call('Runtime.enable');await call('Page.navigate',{url:origin+'/try-sql.html'});await delay(500);
 await evaluate("document.querySelector('#starter-ref').click()");await delay(100);
 let state=await evaluate("({rendered:document.querySelector('#rendered').textContent,enabled:!document.querySelector('#run').disabled,label:document.querySelector('#contract h2').innerText})");
 assert.match(state.rendered,/orders/);assert.equal(state.enabled,true);assert.match(state.label,/Inferred, review/);
 await evaluate("document.querySelector('#contract-expected').value='case when amount > 50 then amount else 0 end';document.querySelector('#run').click()");
 for(let i=0;i<50;i++){await delay(100);state=await evaluate("document.querySelector('#status').textContent+' '+document.querySelector('#details').textContent");if(state.includes('COUNTEREXAMPLE_FOUND'))break;}
 assert.match(state,/COUNTEREXAMPLE_FOUND/,String(state));
 const url=await evaluate('location.href'),shared=await evaluate("JSON.parse(decodeURIComponent(location.hash.slice(1)))");assert.equal(shared.result.verdict,'COUNTEREXAMPLE_FOUND');assert.ok(url.includes('#'));
 await call('Page.navigate',{url});await delay(350);assert.match(await evaluate("document.querySelector('#status').textContent"),/COUNTEREXAMPLE_FOUND/);
 await evaluate("document.querySelector('#starter-source').click()");state=await evaluate("document.querySelector('#rendered').textContent");assert.match(state,/source\(raw, orders\)/);
 await evaluate("document.querySelector('#sql-input').value='select row_number() over (order by amount) from {{ ref(\"orders\") }}';document.querySelector('#infer').click()");
 state=await evaluate("({text:document.querySelector('#rendered').textContent,runDisabled:document.querySelector('#run').disabled})");assert.match(state.text,/unsupported construct: window function ROW_NUMBER/);assert.match(state.text,/supported forms:/);assert.equal(state.runDisabled,true);
 const labels=await evaluate("[...document.querySelectorAll('textarea,input,button')].every(x=>x.tagName==='BUTTON'||[...document.querySelectorAll('label[for]')].some(l=>l.htmlFor===x.id))");assert.equal(labels,true);assert.deepEqual(errors,[]);
 await call('Page.navigate',{url:origin+'/contracts.html'});await delay(500);
 const templates=await evaluate("[...document.querySelectorAll('#template-choice option')].map(x=>x.value)");assert.deepEqual(templates,['currency-conversion','percentage-cap','ratio','dedupe','fan-out-join','distinct-count','date-boundary']);
 const expected={'currency-conversion':'VERIFIED_WITHIN_BOUNDS','percentage-cap':'VERIFIED_WITHIN_BOUNDS','ratio':'VERIFIED_WITHIN_BOUNDS','dedupe':'VERIFIED_WITHIN_BOUNDS','fan-out-join':'COUNTEREXAMPLE_FOUND','distinct-count':'COUNTEREXAMPLE_FOUND','date-boundary':'VERIFIED_WITHIN_BOUNDS'};
 for(const [name,verdict] of Object.entries(expected)){
  await evaluate(`document.querySelector('#template-choice').value=${JSON.stringify(name)};document.querySelector('#template-choice').dispatchEvent(new Event('change'));document.querySelector('#template-apply').click();document.querySelector(${JSON.stringify(name==='currency-conversion'||name==='percentage-cap'||name==='ratio'?'#sample':'#relational-run')}).click()`);
  let result='';for(let i=0;i<100;i++){await delay(100);result=await evaluate(name==='currency-conversion'||name==='percentage-cap'||name==='ratio'?"document.querySelector('#result').textContent":"document.querySelector('#relational-result').textContent");if(!result.includes('Running')&&result!=='Choose an audit mode.')break;}
  const passed=name==='currency-conversion'||name==='percentage-cap'||name==='ratio'?result.includes('sampled-match'):result.includes(`"verdict": "${verdict}"`);
  assert.ok(passed,`${name}: ${result}; errors=${errors.join('|')}`);
 }
 assert.deepEqual(errors,[]);
 console.log('Browser checks passed: Try-your-SQL flow plus seven runnable templates and expected verdicts.');
}finally{socket?.close();browser.kill();try{execFileSync('taskkill',['/PID',String(browser.pid),'/T','/F'],{stdio:'ignore'});}catch{}await Promise.race([new Promise(resolve=>browser.once('exit',resolve)),delay(5000)]);server.close();await rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:500});}
