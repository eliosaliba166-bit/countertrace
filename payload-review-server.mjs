import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {auditJoinPayload} from './join-payload-audit.mjs';
const cases={clean:'Clean join',payload:'Cancelling amounts',customer:'Customer changed',mixed:'Missing and changed rows'};
function sample(name){
 const orders=[{rid:'001',orderId:'O-1',customerId:'C-1',amountCents:'1250'},
  {rid:'002',orderId:'O-2',customerId:'C-2',amountCents:'2450'}];
 const customers=[{id:'C-1'},{id:'C-2'}];
 const joined=orders.map(({rid,customerId,amountCents})=>({rid,customerId,amountCents}));
 if(name==='payload'||name==='mixed'){joined[0].amountCents='1450';joined[1].amountCents='2250';}
 if(name==='customer')joined[0].customerId='C-2';
 if(name==='mixed'){joined.pop();joined.push({rid:'003',customerId:'C-1',amountCents:'100'});}
 return auditJoinPayload({orders,customers,joined});
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function page(name){
 const r=sample(name),p=r.payload,review=r.state==='review';
 const tabs=Object.entries(cases).map(([key,label])=>`<a href="/?case=${key}" ${key===name?'aria-current="page"':''}>${label}</a>`).join('');
 const rows=p.witnesses.map(w=>`<tr><th scope="row">${esc(w.rid)}</th><td>${Object.entries(w.differences).map(([f,d])=>
  `<div><strong>${esc(f)}</strong> · ${esc(d.expected)} → ${esc(d.observed)}</div>`).join('')}</td></tr>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Join review</title><style>
 *{box-sizing:border-box}body{margin:0;background:#f1f4f8;color:#17243a;font:16px/1.55 system-ui,sans-serif}
 header{background:#14243b;color:#fff;padding:18px max(20px,calc((100vw - 1000px)/2));white-space:nowrap}
 .brand{font-weight:750;letter-spacing:.04em}.brand span{color:#93b8ff}main{max-width:1040px;margin:auto;padding:32px 20px}
 .eyebrow{font-size:.75rem;letter-spacing:.14em;text-transform:uppercase;color:#465d78;font-weight:700}
 h1{font-size:clamp(2rem,5vw,3.2rem);letter-spacing:-.045em;line-height:1.1;margin:10px 0}
 nav{display:flex;gap:8px;flex-wrap:wrap;margin:24px 0}a{color:#244b83}nav a{border:1px solid #bac8d9;border-radius:8px;padding:8px 12px;text-decoration:none;background:white}
 nav a[aria-current]{background:#244b83;color:white;border-color:#244b83}a:focus-visible{outline:3px solid #568bea;outline-offset:3px}
 .panel{background:white;border:1px solid #d4deea;border-radius:16px;padding:22px;margin:16px 0}
 .status{display:inline-block;border-radius:20px;padding:4px 12px;font-size:.85rem;font-weight:700;background:${review?'#fff0d7':'#d8f3e5'};color:${review?'#794500':'#145538'}}
 h2{font-size:1.3rem;margin:0 0 12px}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin-top:18px}
 .metric{background:#f3f6fb;border-radius:10px;padding:14px}.metric b{display:block;font-size:1.8rem;line-height:1.2}
 table{border-collapse:collapse;width:100%;overflow-wrap:anywhere}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #d4deea;vertical-align:top}
 .muted{color:#465d78;font-size:.92rem}footer{padding:12px 0;color:#465d78}
 </style></head><body><header><div class="brand"><span>◈</span> Countertrace</div></header><main>
 <div class="eyebrow">Local investigation · Synthetic data</div><h1>Join payload review</h1>
 <p class="muted">Compare source and joined records under a declared passthrough contract.</p>
 <nav aria-label="Example scenarios">${tabs}</nav>
 <section class="panel"><span class="status">${review?'Human review required':'No observed violation'}</span>
 <h2 style="margin-top:14px">${esc(cases[name])}</h2>
 <div class="metrics"><div class="metric"><b>${r.structure.findings.length}</b>Structural findings</div>
 <div class="metric"><b>${p.mismatchedRows}</b>Changed rows</div><div class="metric"><b>${p.amountMismatch}</b>Amount changes</div>
 <div class="metric"><b>${p.customerMismatch}</b>Customer changes</div></div></section>
 <section class="panel"><h2>Field-level witnesses</h2>${rows? `<table><thead><tr><th>Record</th><th>Expected → observed</th></tr></thead><tbody>${rows}</tbody></table>`:
 '<p>No payload differences observed for matched records.</p>'}
 ${p.truncated?'<p>Witness list truncated.</p>':''}</section>
 <section class="panel"><h2>Structural evidence</h2>${r.structure.findings.length?
 `<ul>${r.structure.findings.map(f=>`<li>${esc(f.kind)} · ${f.count}</li>`).join('')}</ul>`:
 '<p>Record identity checks passed for the supplied snapshots.</p>'}</section>
 <footer>Read-only example. Findings do not establish root cause or snapshot completeness.</footer></main></body></html>`;
}
export function createPayloadReviewServer(){
 return createServer((req,res)=>{
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  let url;try{url=new URL(req.url,'http://127.0.0.1');}catch{res.writeHead(400);return res.end();}
  const name=url.searchParams.get('case')??'payload';
  if(url.pathname!=='/'||!Object.hasOwn(cases,name)){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page(name));
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 createPayloadReviewServer().listen(4286,'127.0.0.1',()=>console.log('Local review at http://127.0.0.1:4286'));
}
