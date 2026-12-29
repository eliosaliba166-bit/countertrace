import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const edge = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const root = path.resolve(process.argv[2] || 'web-deploy/site');
const basePath = process.env.COUNTERTRACE_BASE_PATH || '/';
if (!basePath.startsWith('/') || !basePath.endsWith('/')) throw Error('COUNTERTRACE_BASE_PATH must start and end with /.');
const fileMode = process.env.COUNTERTRACE_FILE_URL === '1';
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'countertrace-first-click-'));
const downloads = path.join(temp, 'downloads'); await fs.mkdir(downloads);
const errors = [], requests = [];
const server = createServer(async (req, res) => {
  try { const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname); if (!fileMode && !pathname.startsWith(basePath)) throw Error(); const name = (fileMode ? pathname : pathname.slice(basePath.length)).replace(/^\/+/, '') || 'index.html'; const target = path.resolve(root, name); if (!target.startsWith(root + path.sep)) throw Error(); const body = await fs.readFile(target); const type = name.endsWith('.html') ? 'text/html; charset=utf-8' : name.endsWith('.mjs') || name.endsWith('.js') ? 'text/javascript; charset=utf-8' : name.endsWith('.css') ? 'text/css; charset=utf-8' : name.endsWith('.wasm') ? 'application/wasm' : name.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream'; res.writeHead(200, { 'content-type': type }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
server.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const chrome = spawn(edge, [`--user-data-dir=${path.join(temp, 'profile')}`, ...(fileMode ? ['--allow-file-access-from-files'] : []), '--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=0', '--no-first-run', 'about:blank'], { stdio: 'ignore', windowsHide: true });
let socket;
try {
  const active = path.join(temp, 'profile', 'DevToolsActivePort');
  for (let i = 0; i < 150; i++) { try { await fs.access(active); break; } catch { await delay(100); } }
  const port = (await fs.readFile(active, 'utf8')).split(/\s+/)[0];
  const target = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' }).then(r => r.json());
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0; const pending = new Map();
  socket.onmessage = event => { const msg = JSON.parse(event.data); if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text || 'browser exception'); if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
  const call = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, m => m.error ? reject(Error(m.error.message)) : resolve(m)); socket.send(JSON.stringify({ id: n, method, params })); });
  const run = async expression => { const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw Error(r.result.exceptionDetails.text); return r.result?.result?.value; };
  await call('Page.enable'); await call('Runtime.enable'); await call('Network.enable'); await call('Page.addScriptToEvaluateOnNewDocument',{source:"window.__largestPaint=0;new PerformanceObserver(list=>{for(const e of list.getEntries())window.__largestPaint=Math.max(window.__largestPaint,e.startTime)}).observe({type:'largest-contentful-paint',buffered:true});"}); await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
  const startUrl = fileMode ? pathToFileURL(path.join(root, 'index.html')).href : origin + basePath;
  const loadStart = performance.now(); await call('Page.navigate', { url: startUrl });
  await run("new Promise(resolve => document.readyState === 'complete' ? resolve() : addEventListener('load', resolve, {once:true}))");
  const loadMs = Number((performance.now() - loadStart).toFixed(1));
  assert.equal(await run("localStorage.length"), 0, 'fresh profile must have no localStorage');
  const clickStart = performance.now(); await run("document.querySelector('#check-ai-change').click()");
  await run("new Promise((resolve,reject)=>{const s=document.querySelector('#hero-result');if(s.classList.contains('blocked'))return resolve();const t=setTimeout(()=>reject(Error('verdict timeout')),3000);new MutationObserver(()=>{if(s.classList.contains('blocked')){clearTimeout(t);resolve()}}).observe(s,{attributes:true,childList:true,subtree:true})})");
  const verdictMs = Number((performance.now() - clickStart).toFixed(1));
  const verdict = await run("document.querySelector('#hero-result').innerText");
  assert.match(verdict, /Change blocked/); assert.match(verdict, /\$1\.00 expected/); assert.ok(verdictMs <= 3000, `verdict took ${verdictMs}ms`);
  const replayStart = performance.now(); await run("document.querySelector('#reproduce-hero').click()");
  await run("new Promise((resolve,reject)=>{const s=document.querySelector('#cross-result');const t=setTimeout(()=>reject(Error('counterexample replay timeout')),10000);const o=new MutationObserver(()=>{if(s.textContent.includes('COUNTEREXAMPLE_FOUND')){clearTimeout(t);o.disconnect();resolve()}});o.observe(s,{childList:true,subtree:true,characterData:true})})");
  const replayMs = Number((performance.now() - replayStart).toFixed(1));
  const replayed = await run("!!window.heroEvidence && window.heroEvidence.result.verdict === 'COUNTEREXAMPLE_FOUND'"); assert.equal(replayed, true);
  await run("new Promise((resolve,reject)=>{if(window.countertraceReceipt)return resolve();const t=setTimeout(()=>reject(Error('numeric certificate was not produced')),5000);const o=new MutationObserver(()=>{if(window.countertraceReceipt){clearTimeout(t);o.disconnect();resolve()}});o.observe(document.querySelector('#certificate-status'),{childList:true,subtree:true,characterData:true})})");
  await run("document.querySelector('#download-certificate').click()");
  let certPath;
  for (let i = 0; i < 100; i++) { const names = await fs.readdir(downloads); const found = names.find(n => n.endsWith('.json')); if (found) { certPath = path.join(downloads, found); break; } await delay(100); }
  assert.ok(certPath, 'certificate download completed');
  const certificate = JSON.parse(await fs.readFile(certPath, 'utf8'));
  const check = spawn(process.execPath, [fileURLToPath(new URL('./verify-certificate.mjs', import.meta.url)), certPath], { encoding: 'utf8', windowsHide: true });
  let checked = ''; for await (const chunk of check.stdout) checked += chunk;
  let checkErr = ''; for await (const chunk of check.stderr) checkErr += chunk;
  const exit = await new Promise(resolve => check.once('close', resolve)); assert.equal(exit, 0, checkErr); assert.match(checked, /"valid":true/);
  assert.equal(errors.length, 0, `browser console exceptions: ${errors.join('; ')}`);
  const localFilePrefix = pathToFileURL(root + path.sep).href;
  const offOrigin = requests.filter(url => !(fileMode ? url.startsWith(localFilePrefix) : url.startsWith(origin + '/')) && !url.startsWith('data:') && !url.startsWith('blob:'));
  assert.deepEqual(offOrigin, [], `off-origin requests: ${offOrigin.join(', ')}`);
  const perf=await run("({transferBytes:performance.getEntriesByType('resource').reduce((n,e)=>n+e.transferSize,0),largestPaintProxyMs:window.__largestPaint})");
  const requestPaths=requests.filter(url=>fileMode ? url.startsWith(localFilePrefix) : url.startsWith(origin+'/')).map(url=>fileMode?url.slice(localFilePrefix.length):new URL(url).pathname);
  const result = { scope: 'one fresh headless Edge profile on this laptop; authored local fixture', launchMode: fileMode ? 'file://' : 'local server', basePath: fileMode ? 'file:///' : basePath, timingsMs: { load: loadMs, clickToVerdict: verdictMs, replayAction: replayMs, downloadAndIndependentCertificateCheck: null, largestPaintProxy:perf.largestPaintProxyMs }, transferBytes:perf.transferBytes, requestPaths, lazyBoundaries:{pgliteLoaded:requestPaths.some(x=>x.includes('/vendor/pglite/')),docsHtmlLoaded:requestPaths.some(x=>x.endsWith('/docs.html')),chartsLoaded:requestPaths.some(x=>/chart/i.test(x))}, verdict, certificateProbes: certificate.probes.length, certificateCheck: 'passed', consoleExceptions: errors.length, offOriginRequests: offOrigin.length };
  result.timingsMs.downloadAndIndependentCertificateCheck = Number((performance.now() - clickStart).toFixed(1));
  await fs.writeFile('FIRST-CLICK-RESULTS.json', JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
} finally {
  socket?.close(); chrome.kill(); try { execFileSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  server.close(); await fs.rm(temp, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
}
