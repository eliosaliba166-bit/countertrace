import {readFileSync} from 'node:fs';
import {reviewPaymentBoundary} from './payment-boundary.mjs';
import {replayJaffleBoundary} from './jaffle-boundary-replay.mjs';
const base=JSON.parse(readFileSync(new URL('./example-payment-boundary.json',import.meta.url),'utf8'));
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function paymentScenario(name){
 if(!['both','source','transform','clean','unverified'].includes(name))throw Error('Unknown scenario');
 const p=structuredClone(base);
 if(['source','clean'].includes(name))p.output.rows=structuredClone(p.source.rows);
 if(['transform','clean','unverified'].includes(name)){
  p.source.rows=structuredClone(p.reference.rows);
  if(name==='clean')p.output.rows=structuredClone(p.source.rows);
  else p.output.rows[0].cents=p.source.rows[0].cents;
 }
 if(name==='unverified'){
  p.output.rows=structuredClone(p.source.rows);
  delete p.reference;
 }
 return {packet:p,report:reviewPaymentBoundary(p)};
}
export function paymentReviewPage(name='both'){
 const {packet,report}=paymentScenario(name);
 const scenarios=[['both','Both boundaries'],['source','Source only'],['transform','Transformation only'],
  ['clean','Clean'],['unverified','Missing reference']];
 const nav=scenarios.map(([key,label])=>`<a ${key===name?'aria-current="page"':''} href="/payment-review?case=${key}">${label}</a>`).join('');
 const money=v=>v===null||v===undefined?'Missing':(v/100).toFixed(2)+' USD';
 function evidence(title,description,rows,missing){
  const items=rows===null?'<p class="muted">Independent reference unavailable.</p>':rows.length?
   rows.map(r=>`<div class="diff"><strong>${escape(r.id)}</strong><span>${escape(r.kind)}</span>
    <div>${money(r.expected)} → ${money(r.actual)}</div></div>`).join(''):
   '<p class="muted">No differences in supplied rows.</p>';
  return `<section><div class="eyebrow">${missing}</div><h2>${title}</h2><p>${description}</p>${items}</section>`;
 }
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Payment evidence</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#eaf2fc;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1050px;margin:auto;padding:32px 20px 60px}a{color:#87dfd1}header{border-bottom:1px solid #34495d;padding-bottom:20px}
 .eyebrow{font-size:.75rem;letter-spacing:.13em;text-transform:uppercase;color:#75dcc7;font-weight:750}
 h1,h2{line-height:1.18;letter-spacing:-.035em}h1{font-size:clamp(2.1rem,5vw,3.6rem);margin:10px 0}h2{margin:8px 0}
 p,.muted{color:#b8c9db}nav{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}
 nav a{padding:7px 12px;border:1px solid #42576b;border-radius:24px;text-decoration:none}
 nav a[aria-current]{background:#21433f;color:#a7f4e2;border-color:#62c9b5}
 .summary,section{background:#142334;border:1px solid #34495d;border-radius:16px;padding:20px}
 .summary{border-left:4px solid #72ddc8}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:14px}
 .diff{border:1px solid #40566a;border-radius:10px;background:#0c1927;padding:12px;margin-top:10px;overflow-wrap:anywhere}
 .diff span{float:right;color:#ffd29b;font-size:.85rem}.flow{color:#a7c7e8;font-size:.9rem}
 :focus-visible{outline:3px solid #ffd29b;outline-offset:3px}@media(max-width:650px){main{padding:18px 13px 40px}.grid{grid-template-columns:1fr}section{padding:15px}}
 </style></head><body><main><header><div class="eyebrow">Countertrace / Evidence review</div>
 <h1>Payment boundary review</h1><p>Compare a declared one-to-one cents projection with a time-aligned reference.</p>
 <a href="/">← Showcase</a> · <a href="/jaffle-boundary">Pinned SQL replay →</a> ·
 <a href="/active-sql-review">Active SQL study →</a> ·
 <a href="/incremental-review">Incremental investigation →</a></header><nav aria-label="Example scenarios">${nav}</nav>
 <div class="summary" role="status"><div class="eyebrow">Observed finding</div><h2>${escape(report.finding)}</h2>
 <p>${escape(report.next)}</p><div class="flow">Reference → Source → Output · ${escape(packet.source.asOf)}</div></div>
 <div class="grid">${evidence('Source boundary','Reference compared with source.',report.sourceDifferences,'01 / Input')}
 ${evidence('Transformation boundary','Source compared with output.',report.transformDifferences,'02 / Projection')}</div>
 <p>${escape(report.scope)} These are fixed synthetic examples. No external system is queried.</p></main></body></html>`;
}

export function jaffleBoundaryPage(){
 const report=replayJaffleBoundary();
 const labels={clean:'Clean',source:'Source mutation',transform:'SQL mutation',both:'Both mutations',
  compensating:'Compensating mutations'};
 const rows=Object.entries(report.cases).map(([key,c])=>`<tr><th scope="row">${labels[key]}</th>
  <td>${c.sourceDifferences}</td><td>${c.transformDifferences}</td><td>${c.finalDifferences}</td></tr>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Pinned SQL replay</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#eaf2fc;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1000px;margin:auto;padding:32px 20px 60px}a{color:#87dfd1}header{border-bottom:1px solid #34495d;padding-bottom:20px}
 .eyebrow{font-size:.75rem;letter-spacing:.13em;text-transform:uppercase;color:#75dcc7;font-weight:750}
 h1,h2{line-height:1.18;letter-spacing:-.035em}h1{font-size:clamp(2.1rem,5vw,3.6rem);margin:10px 0}
 p{color:#b8c9db}.card{background:#142334;border:1px solid #34495d;border-radius:16px;padding:20px;margin-top:16px}
 .highlight{border-left:4px solid #72ddc8}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
 th,td{text-align:left;padding:10px 6px;border-bottom:1px solid #34495d}th{font-weight:650}.scroll{overflow:auto}
 :focus-visible{outline:3px solid #ffd29b;outline-offset:3px}</style></head><body><main>
 <header><div class="eyebrow">Countertrace / Reproducible replay</div><h1>Pinned SQL replay</h1>
 <p>${report.seedRows} upstream payment rows · SQLite execution · locally injected mutations</p>
 <a href="/payment-review">← Payment evidence</a></header>
 <section class="card highlight"><div class="eyebrow">Compensating mutations</div>
 <h2>Final output matches while both boundaries differ</h2>
 <p>One source discrepancy and one transformation discrepancy cancel in the final comparison. The replay checks each boundary separately.</p></section>
 <section class="card"><h2>Observed differences by scenario</h2><div class="scroll"><table>
 <thead><tr><th>Scenario</th><th>Source</th><th>Transform</th><th>Final</th></tr></thead><tbody>${rows}</tbody>
 </table></div></section><p>${report.scope}</p></main></body></html>`;
}
