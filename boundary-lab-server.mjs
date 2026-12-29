import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {cases,createBoundaryLab} from './boundary-investigation-lab.mjs';
import {investigateBoundaries} from './boundary-investigator.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export async function renderBoundaryLab(params=new URLSearchParams(),{showcase=false}={}){
 const scenario=params.get('scenario')??'compensating',budget=Number(params.get('budget')??4);
 if([...params.keys()].some(k=>!['scenario','budget'].includes(k))||new Set(params.keys()).size!==[...params.keys()].length||
  !cases.includes(scenario)||!Number.isInteger(budget)||budget<0||budget>4)throw Error('Invalid lab options');
 const lab=createBoundaryLab(scenario);
 try{
  const result=await investigateBoundaries(lab.manifest,lab.results,lab.contract,lab.observe,
   {maxChecks:budget,costBudget:6,stopAfterFirst:true,preconditions:['test.lab.valid']});
  const options=cases.map(c=>`<option ${c===scenario?'selected':''} value="${esc(c)}">${esc(c)}</option>`).join('');
  const initial=lab.results.results.map(r=>`<li><strong>${esc(r.unique_id)}</strong><span>${esc(r.status)}</span></li>`).join('');
  const trace=result.trace.map(t=>`<li><strong>${esc(t.stage)}</strong><span>${esc(t.test)}</span><small>${esc(t.status??('Declared cost '+t.cost))}</small></li>`).join('');
  const discrepancies=result.discrepancies.map(d=>`<li><strong>${esc(d.test)}</strong><small>${d.upstreamUnverified.length?'Upstream checks without a passing result: '+esc(d.upstreamUnverified.join(', ')):'Declared upstream checks passed'}</small></li>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Countertrace boundary lab</title><style>
   *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#edf5fb;font:16px/1.55 system-ui,sans-serif}main{max-width:1000px;margin:auto;padding:24px 20px 64px}
   header{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #354b5e;padding-bottom:14px}a,.brand,.tag{color:#a0ebd6;font-weight:750}.tag{text-transform:uppercase;font-size:.75rem;letter-spacing:.1em}
   h1{font-size:clamp(2.3rem,5vw,4rem);line-height:1.05;letter-spacing:-.055em;margin:12px 0}h2,h3{line-height:1.2}p,small{color:#b8cbdb}small{display:block;overflow-wrap:anywhere}
   section{background:#142334;border:1px solid #354b5e;border-radius:16px;padding:18px;margin:14px 0}.hero{padding:28px 0 8px;max-width:780px}.result{border-color:#4b8d7d;background:linear-gradient(115deg,#17352f,#142334 75%)}
   .review{border-color:#c28a55;background:linear-gradient(115deg,#392b21,#142334 75%)}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}label{font-weight:700}select,input{display:block;width:100%;margin-top:6px;background:#0a1724;color:#edf5fb;border:1px solid #49677d;border-radius:8px;padding:10px;font:inherit}
   button{background:#a0ebd6;color:#10241f;border:0;border-radius:24px;padding:11px 20px;font:750 1rem system-ui;cursor:pointer;margin-top:12px}ul,ol{padding-left:22px}li{padding:7px 0;overflow-wrap:anywhere}li span{margin-left:8px;color:#a0ebd6}summary{cursor:pointer;color:#a0ebd6;font-weight:700}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#0a1724;padding:12px;border-radius:8px}
   :focus-visible{outline:3px solid #ffd199;outline-offset:3px}@media(max-width:640px){main{padding:16px 12px 40px}.grid{grid-template-columns:1fr}header{flex-wrap:wrap}section{padding:12px}}
   </style></head><body><main><header><span class="brand">Countertrace</span>${showcase?'<nav><a href="/">Showcase</a> · <a href="/boundary-evidence">Recorded dbt receipts</a></nav>':'<span class="tag">Local investigation lab</span>'}</header>
   <div class="hero"><div class="tag">Branching dbt evidence</div><h1>Trace a boundary discrepancy</h1><p>Run bounded, read-only checks on a synthetic SQLite pipeline. The investigator follows declared dependencies and records what remains unverified.</p></div>
   <section><form method="get"><div class="grid"><label>Scenario<select name="scenario">${options}</select></label><label>Maximum follow-up checks<input name="budget" type="number" min="0" max="4" value="${budget}" required></label></div><button>Run investigation</button></form></section>
   <section class="result ${result.state==='review'?'review':''}"><div class="tag">Investigation result</div><h2>${esc(result.state==='review'?'Review required':result.state==='observed'?'Declared boundaries observed':'Insufficient evidence')}</h2>
   <p>${esc(result.termination)} · Declared cost ${result.spent} / 6</p><h3>Supported discrepancies</h3>${result.localized.length?'<ul>'+result.localized.map(id=>'<li>'+esc(id)+'</li>').join('')+'</ul>':'<p>None localized.</p>'}
   ${discrepancies?'<details><summary>All observed discrepancies</summary><ul>'+discrepancies+'</ul></details>':''}
   <p>${result.unobserved.length} boundaries remain unobserved. A discrepancy does not prove root cause.</p><pre>${esc(result.unobserved.join('\n')||'No unobserved declared boundaries')}</pre></section>
   <div class="grid"><section><h2>Initial evidence</h2><ul>${initial}</ul></section><section><h2>Follow-up trace</h2>${trace?'<ol>'+trace+'</ol>':'<p>No follow-up checks ran.</p>'}</section></div>
   <p>Fixed synthetic scenarios only. Costs are declared units. The lab stops after the first supported discrepancy, so other faults may remain undiscovered.</p></main></body></html>`;
 }finally{lab.close();}
}

export function createBoundaryLabServer(){
 return createServer(async(req,res)=>{
  const port=req.socket.localPort,host=req.headers.host;
  const send=(code,body)=>{res.writeHead(code,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
   'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);};
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)||req.headers['sec-fetch-site']==='cross-site')return send(403,'Forbidden');
  if(req.method!=='GET'||!req.url.startsWith('/?')&&req.url!=='/')return send(404,'Not found');
  try{return send(200,await renderBoundaryLab(new URL(req.url,'http://localhost').searchParams));}
  catch{return send(400,'Invalid lab options');}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=process.argv[2]===undefined?4288:Number(process.argv[2]);
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 const server=createBoundaryLabServer();server.listen(port,'127.0.0.1',()=>console.log('Local boundary lab http://127.0.0.1:'+server.address().port));
}
