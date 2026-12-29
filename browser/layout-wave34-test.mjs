import {createBrowserServer} from './serve.mjs';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const dir=await mkdtemp(join(tmpdir(),'countertrace-wave34-')),server=createBrowserServer();
server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const chrome=spawn(edge,[`--user-data-dir=${join(dir,'profile')}`,'--headless=new','--disable-gpu','--no-sandbox','--remote-debugging-port=0','--no-first-run','about:blank'],{stdio:'ignore'});let ws;
try{
 const active=join(dir,'profile','DevToolsActivePort');for(let i=0;i<100;i++){try{await readFile(active,'utf8');break}catch{await delay(100)}}
 const port=(await readFile(active,'utf8')).split(/\s+/)[0],target=await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'}).then(r=>r.json());ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b});
 let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};
 const call=(method,params={})=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);ws.send(JSON.stringify({id:n,method,params}))});
 await call('Page.enable');await call('Runtime.enable');await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
 await call('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});await delay(1200);await call('Runtime.evaluate',{expression:"document.querySelector('#check-ai-change').click();document.querySelector('#try-sql-section').open=true;document.querySelector('.evidence-tools').open=true"});await delay(1200);
 const sizes=[[1024,600],[1024,720],[1024,800],[1024,900],[1100,600],[1100,720],[1100,800],[1100,900],[1180,600],[1180,720],[1180,800],[1180,900],[1280,600],[1280,720],[1280,800],[1280,900],[1366,600],[1366,720],[1366,800],[1366,900],[1440,600],[1440,720],[1440,800],[1440,900],[1920,600],[1920,720],[1920,800],[1920,900]];
 for(const [width,height] of sizes){await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});const out=await call('Runtime.evaluate',{expression:`(()=>{const q=s=>document.querySelector(s),rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}},vis=e=>e&&!e.hidden&&getComputedStyle(e).display!=='none',hit=(a,b)=>a.x<b.right-.5&&a.right>b.x+.5&&a.y<b.bottom-.5&&a.bottom>b.y+.5;const hero=q('.hero'),left=q('.hero-copy'),verdict=q('#hero-result'),actions=q('#hero-actions'),evidence=q('.evidence-cards'),buttons=[...actions.querySelectorAll('button')].filter(vis),items=[verdict,...buttons,...[...evidence.children]],boxes=items.map(rect);for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)if(hit(boxes[i],boxes[j]))throw Error('overlap '+i+'/'+j);if(rect(evidence).y-rect(hero).bottom<63.5)throw Error('hero/evidence gap '+(rect(evidence).y-rect(hero).bottom));for(const e of [hero,verdict,actions,evidence,...items])if(e.scrollHeight>e.clientHeight+1)throw Error('clipped '+(e.id||e.className));const grid=q('.tool-grid'),groups=[...grid.children];if(groups.some(g=>!vis(g)))throw Error('tool group hidden');if(${width}>=900){const w=groups.map(g=>rect(g).width);if(Math.max(...w)-Math.min(...w)>2||Math.abs(rect(groups[0]).x-rect(grid).x)>1||Math.abs(rect(groups[2]).right-rect(grid).right)>1)throw Error('unequal/unspanned groups '+JSON.stringify({w,grid:rect(grid),first:rect(groups[0]),last:rect(groups[2])}));for(const b of [...grid.querySelectorAll('button'),...grid.querySelectorAll('.file-control')]){if(rect(b).height<44)throw Error('small target '+b.innerText+' '+rect(b).height);const textTarget=b.matches('.file-control')?b.querySelector('strong'):b;const range=document.createRange();range.selectNodeContents(textTarget);if([...range.getClientRects()].length>1)throw Error('wrapped button '+b.innerText)}}else if(getComputedStyle(grid).gridTemplateColumns.split(' ').length!==1)throw Error('not stacked below 900');return {hero:rect(hero).height,verdict:rect(verdict).height,gap:Math.round(rect(evidence).y-rect(hero).bottom),groups:groups.map(g=>Math.round(rect(g).width))}})()`,returnByValue:true});if(out.result?.exceptionDetails)throw Error(`${width}x${height}: ${out.result.exceptionDetails.exception?.description||out.result.exceptionDetails.text}`);}
 console.log(`Wave 34 layout assertions passed: ${sizes.length} viewport pairs; hero/actions/evidence non-overlap, no clipped targets, >=64px gap, and equal full-width tools cards.`);
}finally{ws?.close();chrome.kill();try{execFileSync('taskkill',['/PID',String(chrome.pid),'/T','/F'],{stdio:'ignore'})}catch{}await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(3000)]);server.close();await rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:250});}





