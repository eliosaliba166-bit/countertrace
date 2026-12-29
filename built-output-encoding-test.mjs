import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';

const root=path.dirname(new URL(import.meta.url).pathname).replace(/^\/[A-Z]:/i,m=>m.slice(1));
const patterns=[Buffer.from([0xc3,0x82]),Buffer.from([0xc3,0x83]),Buffer.from([0xc3,0xa2,0xe2,0x80]),Buffer.from([0xef,0xbf,0xbd])];
const textExt=/\.(?:html|mjs|js|json|md|txt|css|yml|yaml|toml)$/i;
async function filesUnder(dir){const out=[];try{for(const e of await fs.readdir(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())out.push(...await filesUnder(f));else if(textExt.test(f))out.push(f)}}catch(e){if(e.code!=='ENOENT')throw e}return out}
function badBytes(bytes){return patterns.some(p=>bytes.indexOf(p)>=0)}
function lineContext(bytes,rendered=false){const text=bytes.toString('utf8');const lines=rendered?text.split(/\r?\n/):[...text.matchAll(/<(?:h[1-3]|footer)\b[^>]*>([\s\S]*?)<\/(?:h[1-3]|footer)>/gi)].map(m=>m[1].replace(/<[^>]*>/g,' ')).concat(text.split(/\r?\n/).filter(x=>/^\s{0,3}#{1,3}\s/.test(x)));return lines.flatMap((line,i)=>[...line.matchAll(/(?:^|[^\w])(?:\d|[A-Za-z])\s*\?\s+[A-Z][A-Za-z]+/g)].map(m=>`${i+1}: ${line.slice(Math.max(0,m.index-30),Math.min(line.length,m.index+100))}`))}
const edge=process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
test('built text outputs and rendered pages contain no encoding corruption',async()=>{
 const inExport=path.basename(root)==='countertrace-repo-final';const targets=inExport?['web-deploy/site','docs','submission']:['web-deploy/site','countertrace-repo-final','docs','submission'];const all=[];for(const t of targets)all.push(...await filesUnder(path.join(root,t)));all.push(path.join(root,'README.md'));
 const failures=[];for(const f of [...new Set(all)]){const b=await fs.readFile(f);if(badBytes(b))failures.push(`${path.relative(root,f)}: forbidden UTF-8 byte sequence`);for(const c of lineContext(b))failures.push(`${path.relative(root,f)}:${c}`)}
 assert.deepEqual(failures,[],failures.slice(0,30).join('\n'));
 const site=path.join(root,'web-deploy/site');const pages=(await fs.readdir(site)).filter(x=>x.endsWith('.html'));assert.ok(pages.length,'built site has no HTML pages');
 await fs.access(edge);
 const temp=await fs.mkdtemp(path.join(root,'.encoding-test-'));const server=createServer(async(req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://local').pathname).replace(/^\/+/, '')||'index.html';const p=path.resolve(site,name);if(!p.startsWith(site+path.sep))throw Error('path');const b=await fs.readFile(p);res.writeHead(200,{'content-type':name.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream'});res.end(b)}catch{res.writeHead(404);res.end()}});server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const chrome=spawn(edge,[`--user-data-dir=${path.join(temp,'profile')}`,'--headless=new','--disable-gpu','--no-sandbox','--allow-file-access-from-files','--remote-debugging-port=0','--no-first-run','about:blank'],{stdio:'ignore',windowsHide:true});let socket;
 try{const active=path.join(temp,'profile','DevToolsActivePort');for(let i=0;i<100;i++){try{await fs.access(active);break}catch{await delay(100)}}const port=(await fs.readFile(active,'utf8')).split(/\s+/)[0];const target=await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'}).then(r=>r.json());socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});let id=0;const pending=new Map();socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};const call=(method,params={})=>new Promise(resolve=>{const n=++id;pending.set(n,resolve);socket.send(JSON.stringify({id:n,method,params}))});await call('Page.enable');await call('Runtime.enable');
  for(const page of pages){for(const mode of ['http','file']){const url=mode==='http'?`http://127.0.0.1:${server.address().port}/${page}`:`file:///${site.replaceAll('\\','/')}/${page}`;await call('Page.navigate',{url});await delay(350);const r=await call('Runtime.evaluate',{expression:"(()=>{const text=document.body?.innerText||'';const headings=[...document.querySelectorAll('h1,h2,h3,footer')].map(e=>e.innerText||'').join('\\n');return {text,headings}})()",returnByValue:true});const dom=JSON.stringify(r.result?.result?.value??{});assert.equal(badBytes(Buffer.from(dom,'utf8')),false,`${page} ${mode}: forbidden rendered DOM bytes`);assert.deepEqual(lineContext(Buffer.from(r.result?.result?.value?.headings??'','utf8'),true),[],`${page} ${mode}: suspicious question mark in heading/footer`)}}
 }finally{socket?.close();chrome.kill();server.close();await fs.rm(temp,{recursive:true,force:true})}
});
