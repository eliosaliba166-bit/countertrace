import {gateCapture} from './capture-gate.mjs';
import {iterateCsv} from './csv-records.mjs';
import {planJoinCanary} from './join-canary.mjs';
import {guardedLearnedDbtProbe} from './dbt-open-set-guard.mjs';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
function snapshot(texts){
 function rows(text,keys){
  const it=iterateCsv(text,{maxRows:100001,maxColumns:256,maxFieldLength:1024*1024});
  const header=it.next().value;
  return Array.from(it,r=>Object.fromEntries(keys.map(k=>[k,r[header.indexOf(k)]])));
 }
 return {orders:rows(texts.orders,['rid','order_id','customer_id']).map(r=>({
  rid:r.rid,orderId:r.order_id,customerId:r.customer_id||null})),
  customers:rows(texts.customers,['id']),joined:rows(texts.joined,['rid'])};
}
function assessDbt(db, captureId){
 if(!db)return {state:'not supplied'};
 if(db.declaredCaptureId!==captureId)return {state:'abstain',reason:'Declared capture ID differs'};
 try{
  const result=guardedLearnedDbtProbe(db.manifest,db.results);
  return {state:result.state,reason:result.reason??result.guard?.reason??null,
   recommendation:result.recommendation?.test??null,
   invocationId:db.manifest.metadata.invocation_id,
   artifactObjectSha256:hash(JSON.stringify([db.manifest,db.results])),
   limitation:'Experimental learned ordering. Scores are uncalibrated. The declared capture link is unverified. No test was executed.'};
 }catch(e){return {state:'abstain',reason:'Invalid or incompatible dbt artifacts',limitation:'No test was executed.'};}
}
export function buildCaseReport(manifest,texts,{dbt}={}){
 const gate=gateCapture(manifest,texts);
 const base={version:1,captureId:gate.captureId,capture:{state:gate.state,issues:gate.issues,
  issueCount:gate.issueCount,assurance:gate.assurance,observations:gate.observations}};
 if(gate.state==='abstain')return seal({...base,dbt:{state:'not assessed'},state:'abstain',findings:[],payload:null,
  next:{kind:'capture review',instruction:'Obtain a consistent export and independently verify the capture manifest.'}});
 const {structure,payload,state}=gate.audit.report;
 const findings=structure.findings.map(({kind,count,witnesses})=>({kind,count,witnesses}));
 let next;
 if(payload.mismatchedRows)next={kind:'boundary comparison',
  instruction:'Compare the source and joined field values with an authorized intermediate snapshot for the witness IDs.',
  limitation:'The changed fields do not identify the transformation that caused them.'};
 else if(findings.length){
  const canary=planJoinCanary(snapshot(texts));
  next=canary.state==='propose'?{kind:'isolated canary',instruction:canary.instruction,
   compatible:canary.compatible,canary:canary.canary,limitation:canary.scope}:
   {kind:'structural review',instruction:'Inspect the listed source and output witnesses before selecting a repair.',
    limitation:canary.reason};
 }else next={kind:'no follow-up',instruction:'No violation was observed under the declared contract. Verify capture provenance separately.'};
 return seal({...base,dbt:assessDbt(dbt,gate.captureId),state,findings,payload,next,scope:gate.audit.report.scope});
}
function seal(report){return {...report,reportSha256:hash(JSON.stringify(report))};}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderCaseReport(r){
 const details=x=>'<pre>'+esc(JSON.stringify(x,null,2))+'</pre>';
 const fieldName=f=>({amountCents:'Amount (cents)',customerId:'Customer ID'}[f]??f);
 const actionName=k=>({'boundary comparison':'Compare transformation boundaries','isolated canary':'Review an isolated canary',
  'structural review':'Inspect structural findings','capture review':'Verify the capture','no follow-up':'No follow-up observed'}[k]??k);
 const findings=r.findings.map(f=>`<li><strong>${esc(f.kind)}</strong><span class="count">${f.count}</span><div class="muted">Witnesses · ${esc(f.witnesses.join(', '))}</div></li>`).join('');
 const payload=r.payload?.witnesses.map(w=>`<article class="witness"><div class="label">Record ${esc(w.rid)}</div>${Object.entries(w.differences).map(([field,d])=>
  `<div class="difference"><div><span>Expected · ${esc(fieldName(field))}</span><b>${esc(d.expected??'NULL')}</b></div><div><span>Observed</span><b>${esc(d.observed??'NULL')}</b></div></div>`).join('')}</article>`).join('');
 const blocked=r.state==='abstain',review=r.state==='review';
 const status=blocked?'Capture review required':review?'Review required':'No observed violation';
 const metric=(label,value)=>`<div class="metric"><span>${label}</span><b>${value??'—'}</b></div>`;
 const dbt=r.dbt?.state==='recommend'?`<p class="probe">Proposed test · <strong>${esc(r.dbt.recommendation)}</strong></p>`:
  `<p class="muted">${esc(r.dbt?.state??'not supplied')}</p>`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
 <title>Countertrace · Investigation</title><style>
 *{box-sizing:border-box}body{margin:0;background:#f0f4f8;color:#18283e;font:15px/1.55 system-ui,sans-serif}
 header{background:#13243b;color:white;padding:16px max(20px,calc((100vw - 1080px)/2));display:flex;justify-content:space-between;align-items:center;gap:12px}
 .brand{font-weight:760;font-size:1.08rem;letter-spacing:.02em}.brand i{font-style:normal;color:#8cb6ff;margin-right:8px}
 .local{color:#c1d4ed;font-size:.78rem;letter-spacing:.08em;text-transform:uppercase}
 main{max-width:1120px;margin:auto;padding:30px 20px 40px}h1{font-size:clamp(2.1rem,5vw,3.4rem);letter-spacing:-.055em;margin:7px 0;line-height:1.1}
 h2{font-size:1.22rem;margin:0 0 10px;letter-spacing:-.02em}p{margin:8px 0}.eyebrow,.muted,footer{color:#465d78}
 .eyebrow,.label,.step,.metric span{font-size:.73rem;text-transform:uppercase;letter-spacing:.1em;font-weight:700}
 .hero{background:#fff;border:1px solid #d0dce9;border-radius:18px;padding:24px;box-shadow:0 4px 18px #172b4610}
 .status{display:inline-block;border-radius:24px;padding:5px 12px;font-weight:700;font-size:.85rem;background:${review||blocked?'#fff0d7':'#d8f3e5'};color:${review||blocked?'#754600':'#145538'}}
 .metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:20px}
 .metric{background:#f1f5fa;border:1px solid #e0e7ef;padding:12px;border-radius:10px;overflow-wrap:anywhere}
 .metric span,.label,.step{color:#465d78}.metric b{display:block;font-size:1.55rem;line-height:1.25}
 .layout{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px;align-items:start;margin-top:16px}
 section{background:white;border:1px solid #d0dce9;border-radius:15px;padding:20px;margin-bottom:16px;min-width:0;overflow-wrap:anywhere}
 .step{color:#315b96;display:block;margin-bottom:4px}.action{border-top:4px solid #386bb1}
 ul{padding-left:20px}li{margin:10px 0}.count{background:#e8effa;color:#244b83;border-radius:20px;padding:2px 9px;margin-left:8px;font-size:.85rem;font-weight:700}
 .witness{border:1px solid #dbe4ef;border-radius:10px;padding:12px;margin:10px 0}
 .difference{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px}
 .difference div{background:#f0f5fb;border-radius:8px;padding:9px;overflow-wrap:anywhere}
 .difference div+div{background:#fff2dc;color:#714300}.difference span{display:block;font-size:.76rem}.difference b{font-size:1.1rem}
 .probe{background:#e9f1ff;padding:10px;border-radius:8px;color:#244b83}
 pre{background:#f2f5fa;border-radius:8px;padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.85rem}
 footer{overflow-wrap:anywhere;font-size:.78rem;padding:8px 0}
 @media(max-width:720px){.layout{grid-template-columns:1fr;gap:0}.hero,section{padding:16px}.metrics{gap:6px}.metric{padding:8px}.metric span{font-size:.64rem}main{padding:18px 12px}}
 @media print{body{background:white}.hero,section{box-shadow:none;break-inside:avoid}header{background:white;color:#18283e}}
 </style></head><body><header><div class="brand"><i>◈</i>Countertrace</div><div class="local">Local evidence report</div></header><main>
 <div class="hero"><div class="eyebrow">Investigation · ${esc(r.captureId)}</div><h1>Join evidence review</h1>
 <span class="status">${status}</span><p class="muted">Read-only assessment of the supplied capture.</p>
 <div class="metrics">${metric('Capture issues',r.capture.issueCount)}${metric('Structural findings',blocked?null:r.findings.length)}
 ${metric('Changed rows',r.payload?.mismatchedRows)}</div></div>
 <div class="layout"><div><section><span class="step">Evidence 01</span><h2>Field differences</h2>
 ${payload||'<p class="muted">No field witnesses available.</p>'}${r.payload?.truncated?'<p>Witness list truncated.</p>':''}</section>
 <section><span class="step">Evidence 02</span><h2>Structural findings</h2>${findings?'<ul>'+findings+'</ul>':'<p class="muted">No structural findings available.</p>'}</section></div>
 <div><section class="action"><span class="step">Next action</span><h2>${esc(actionName(r.next.kind))}</h2><p>${esc(r.next.instruction)}</p>
 <p class="muted">${esc(r.next.limitation)}</p>${r.next.canary?details(r.next.canary):''}</section>
 <section><span class="step">Optional model assistance</span><h2>dbt probe review</h2>${dbt}
 <p class="muted">${esc(r.dbt?.limitation??r.dbt?.reason??'')}</p></section>
 <section><span class="step">Capture</span><h2>Consistency</h2><strong>${esc(r.capture.state)}</strong>
 <p class="muted">${esc(r.capture.assurance)}</p>${r.capture.issueCount?details(r.capture.issues):''}</section></div></div>
 <footer>Report SHA-256 · ${esc(r.reportSha256)}<br>Hashes do not authenticate the source.</footer>
 </main></body></html>`;
}
