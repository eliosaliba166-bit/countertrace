import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {planContractCoverage} from './contract-coverage-planner.mjs';
import {reviewDbtColumns} from './dbt-column-review.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=n=>JSON.parse(readFileSync(new URL(n,import.meta.url),'utf8'));
const sample=(()=>{
 const b=read('./DBT-BOUNDARY-COVERAGE.json').cases.find(c=>c.scenario==='compensating').initial;
 return {manifest:JSON.stringify(b.manifest,null,2),results:JSON.stringify(b.results,null,2),
  contract:JSON.stringify(read('./example-boundary-contract.json'),null,2),feedback:'',maxChecks:'2',costBudget:'1000'};
})();
const limit=8*1024*1024;
function page(values=sample,plan=null,error='',columnReview=null){
 const fields=[['manifest','Manifest JSON'],['results','Run results JSON'],['contract','Boundary contract JSON'],
  ['feedback','Follow-up feedback JSON'],['columnContext','Column context JSON']];
 const rows=plan?.boundaries.map(b=>'<tr><td><strong>'+esc(b.test)+'</strong><small>'+esc(b.upstream)+' → '+esc(b.downstream)+
  '</small></td><td data-label="Observed state">'+esc(b.status)+'</td><td data-label="Priority / cost">'+b.priority+' / '+b.cost+'</td></tr>').join('')??'';
 const template=plan?JSON.stringify({manifestSha256:plan.fingerprints.manifest,
  incidentResultsSha256:plan.fingerprints.results,observations:[]},null,2):'';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Boundary review</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#edf5fb;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1050px;margin:auto;padding:24px 20px 64px}header{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #354b5e;padding-bottom:14px}
 .brand,a{color:#a0ebd6;font-weight:750}.tag{color:#8ee2cb;text-transform:uppercase;font-size:.75rem;letter-spacing:.1em;font-weight:750}
 h1{font-size:clamp(2.3rem,5vw,4rem);line-height:1.05;letter-spacing:-.055em;margin:12px 0}h2,h3{line-height:1.2}
 p,small{color:#b8cbdb}small{display:block;overflow-wrap:anywhere}section{background:#142334;border:1px solid #354b5e;border-radius:16px;padding:18px;margin:14px 0}
 .hero{padding:28px 0 8px;max-width:760px}.decision{border-color:#4b8d7d;background:linear-gradient(115deg,#17352f,#142334 70%)}
 .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}label,summary{font-weight:700}
 .lead{border:1px solid #354b5e;border-radius:12px;padding:12px;margin:8px 0;background:#0e1b29}
 .lead ul{padding-left:20px;overflow-wrap:anywhere}.lead summary{color:#a0ebd6;cursor:pointer}
 textarea,input,select{background:#0a1724;color:#edf5fb;border:1px solid #49677d;border-radius:8px;padding:10px;font:14px/1.5 monospace}
 textarea{width:100%;min-height:130px;resize:vertical}input,select{width:100%;margin-top:5px}button{background:#a0ebd6;color:#10241f;border:0;border-radius:24px;padding:11px 20px;font:750 1rem system-ui;cursor:pointer;margin:8px 8px 0 0}
 table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{text-align:left;border-bottom:1px solid #354b5e;padding:9px;overflow-wrap:anywhere}
 pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#0a1724;padding:12px;border-radius:8px}summary{cursor:pointer;color:#a0ebd6}
 :focus-visible{outline:3px solid #ffd199;outline-offset:3px}@media(max-width:640px){main{padding:16px 12px 40px}.grid{grid-template-columns:1fr}header{flex-wrap:wrap}section{padding:12px}
 table,tbody,tr,td{display:block;width:100%}thead{display:none}tr{border-bottom:1px solid #354b5e;padding:8px 0}
 td{border:0;padding:3px 0}td[data-label]::before{content:attr(data-label) " · ";color:#b8cbdb}}
 </style></head><body><main><header><span class="brand">Countertrace</span><span class="tag">Local boundary review</span></header>
 <div class="hero"><span class="tag">dbt evidence planning</span><h1>Review critical boundaries</h1>
 <p>Provide matching dbt artifacts and a declared boundary contract. Countertrace checks lineage and proposes bounded follow-up tests. The service never executes SQL.</p></div>
 ${error?'<section role="alert"><strong>Plan could not be created</strong><p>'+esc(error)+'</p></section>':''}
 ${plan?`<section class="decision"><span class="tag">Plan result</span><h2>${esc(({review:'Review required',proposed:'Checks proposed',abstain:'No checks proposed'})[plan.state])}</h2>
 <p>${plan.proposed.length} proposed · ${plan.deferred.length} deferred · estimated cost ${plan.plannedCost}</p>
 <table><thead><tr><th>Boundary</th><th>Observed state</th><th>Priority / cost</th></tr></thead><tbody>${rows}</tbody></table>
 <h3>Proposed checks</h3><pre>${esc(plan.proposed.join(String.fromCharCode(10))||'None')}</pre>
 <h3>Deferred checks</h3><pre>${esc(plan.deferred.join(String.fromCharCode(10))||'None')}</pre>
 <p>${esc(plan.scope)}</p><details><summary>Feedback template</summary><pre>${esc(template)}</pre></details></section>`:''}
 ${columnReview?`<section><span class="tag">SQL evidence</span><h2>Column and predicate leads</h2>
 <p>${esc(columnReview.scope??columnReview.reason)}</p>
 ${columnReview.ranking.map((c,i)=>'<details class="lead" '+(i===0?'open':'')+'><summary>'+esc(c.node)+'</summary>'+
  '<p>'+c.projectionEvidence.length+' projection references · '+c.predicateEvidence.length+' predicate leads</p>'+
  (c.suggestedChecks.length?'<strong>Suggested checks</strong><ul>'+c.suggestedChecks.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'')+
  '<strong>Projection evidence</strong><ul>'+c.projectionEvidence.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>'+
  (c.predicateEvidence.length?'<details><summary>Predicate evidence</summary><pre>'+esc(JSON.stringify(c.predicateEvidence,null,2))+'</pre></details>':'')+
  '</details>').join('')}</section>`:''}
 <form method="post" action="/plan"><section><h2>Planning budget</h2><div class="grid">
 <label>Maximum checks<input name="maxChecks" type="number" min="0" max="12" required value="${esc(values.maxChecks)}"></label>
 <label>Cost budget<input name="costBudget" type="number" min="0" max="12000" required value="${esc(values.costBudget)}"></label></div></section>
 <section><h2>Evidence inputs</h2><p>The initial values are a synthetic example. Replace them with matching local artifacts. Inputs may contain sensitive identifiers.</p>
 ${fields.map(([k,label])=>'<details '+(k==='contract'?'open':'')+'><summary>'+label+'</summary><label for="'+k+'">'+label+'</label><textarea id="'+k+'" name="'+k+'" spellcheck="false" '+(['feedback','columnContext'].includes(k)?'':'required')+'>'+esc(values[k])+'</textarea></details>').join('')}
 <label for="predicateRanking">Column ordering</label><select id="predicateRanking" name="predicateRanking">
 <option value="false">Projection relevance</option><option value="true" ${values.predicateRanking==='true'?'selected':''}>Experimental predicate relevance</option></select></section>
 <button type="submit">Create review plan</button><button type="submit" formaction="/export">Export plan JSON</button></form>
 <p>Lineage checks cannot establish test semantics or authenticate supplied observations.</p></main></body></html>`;
}
export function createContractReviewServer(){
 const server=createServer(async(req,res)=>{
  const send=(status,body,type='text/html; charset=utf-8',extra={})=>{
   res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",...extra});res.end(body);
  };
  const port=req.socket.localPort,host=req.headers.host;
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)||req.headers['sec-fetch-site']==='cross-site')return send(403,'Forbidden');
  if(req.method==='GET'&&req.url==='/')return send(200,page());
  if(req.method!=='POST'||!['/plan','/export'].includes(req.url))return send(404,'Not found');
  if(req.headers.origin!=='http://'+host||!/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''))return send(403,'Forbidden');
  if(Number(req.headers['content-length']||0)>limit)return send(413,'Input too large');
  let values=sample;
  try{
   const chunks=[];let n=0;
   for await(const chunk of req){n+=chunk.length;if(n>limit)return send(413,'Input too large');chunks.push(chunk);}
   const p=new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
   const keys=[...p.keys()],required=['manifest','results','contract','feedback','maxChecks','costBudget'],
    allowed=[...required,'columnContext','predicateRanking'];
   if(required.some(k=>!p.has(k))||new Set(keys).size!==keys.length||keys.some(k=>!allowed.includes(k)))throw Error('Invalid form fields');
   values=Object.fromEntries(p);
   if(!/^\d+$/.test(values.maxChecks)||!/^\d+$/.test(values.costBudget))throw Error('Invalid budget');
   const plan=planContractCoverage(JSON.parse(values.manifest),JSON.parse(values.results),JSON.parse(values.contract),
    values.feedback.trim()?JSON.parse(values.feedback):null,{maxChecks:Number(values.maxChecks),costBudget:Number(values.costBudget)});
   if(values.predicateRanking!==undefined&&!['true','false'].includes(values.predicateRanking))throw Error('Invalid column ordering');
   const columnReview=values.columnContext?.trim()?reviewDbtColumns(Buffer.from(values.manifest),JSON.parse(values.results),
    JSON.parse(values.columnContext),{predicateRanking:values.predicateRanking==='true'}):null;
   if(req.url==='/export')return send(200,JSON.stringify(columnReview?{...plan,columnReview}:plan,null,2)+'\n','application/json; charset=utf-8',
    {'Content-Disposition':'attachment; filename="countertrace-boundary-plan.json"'});
   return send(200,page(values,plan,'',columnReview));
  }catch(e){return send(400,page(values,null,String(e.message).slice(0,200)));}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=process.argv[2]===undefined?4286:Number(process.argv[2]);
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 const server=createContractReviewServer();server.listen(port,'127.0.0.1',()=>console.log('Local boundary review http://127.0.0.1:'+server.address().port));
}
