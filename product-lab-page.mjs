import {runProductLab} from './product-lab.mjs';
import {productCases} from './product-lab-cases.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function productLabPage(params=new URLSearchParams()){
 if([...params.keys()].some(k=>!['case','budget'].includes(k))||new Set(params.keys()).size!==[...params.keys()].length)
  throw Error('Invalid parameters');
 const id=params.get('case')??'discount',raw=params.get('budget')??'8';
 if(!['4','8','16'].includes(raw))throw Error('Invalid budget');
 const r=runProductLab(id,Number(raw));
 const link=(c,b)=>'/product-lab?case='+encodeURIComponent(c)+'&amp;budget='+b;
 const choices=productCases.map(([c])=>'<a '+(c===id?'aria-current="page"':'')+' href="'+link(c,raw)+'">'+esc(c)+'</a>').join('');
 const budgets=[4,8,16].map(b=>'<a '+(String(b)===raw?'aria-current="page"':'')+' href="'+link(id,b)+'">'+b+' probes</a>').join('');
 const panel=(label,result)=>`<section><div class="tag">${label}</div><h2>${result.witness?'Contract violation found':'No sampled violation'}</h2>
 <p>${result.observations.length} SQL observations</p><ol>${result.observations.map(o=>
  '<li>'+o.a+' cents · '+o.d+' bps <small>actual '+o.actual+' · expected '+o.expected+'</small></li>').join('')}</ol></section>`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Product predicates</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}
 main,header,footer{max-width:1040px;margin:auto;padding:20px}header{display:flex;justify-content:space-between;border-bottom:1px solid #304858;font-weight:750}
 a,.tag{color:#85dec9}nav{display:flex;flex-wrap:wrap;gap:12px}a[aria-current]{font-weight:800;text-decoration-thickness:3px}
 .tag{font-size:.75rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase}h1,h2{line-height:1.15;letter-spacing:-.04em}
 h1{font-size:clamp(2.3rem,5vw,4rem);margin:10px 0}p,small,footer{color:#b7c9da}
 section,details{border:1px solid #304858;border-radius:14px;padding:18px;margin:14px 0;background:#15232e;min-width:0}
 .grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.grid section:last-child{background:linear-gradient(145deg,#193b3a,#15232e)}
 pre{white-space:pre-wrap;overflow-wrap:anywhere}summary{cursor:pointer;color:#85dec9}small{display:block}li{padding:6px 0}
 :focus-visible{outline:3px solid #ffbd80;outline-offset:3px}@media(max-width:700px){.grid{grid-template-columns:1fr}}
 </style></head><body><header><span>Countertrace</span><a href="/sql-aware-lab">SQL-aware lab</a></header><main>
 <div class="tag">Controlled local comparison</div><h1>Find a product boundary.</h1>
 <p>Compare two probe policies against the same fixed SQLite expression. A sampled match cannot prove correctness.</p>
 <section><div class="tag">Scenario</div><nav aria-label="Scenarios">${choices}</nav><p>Probe budget</p><nav aria-label="Budget">${budgets}</nav>
 <details><summary>Inspect SQL expression</summary><pre>${esc(r.sql)}</pre></details></section>
 <div class="grid">${panel('V2 · affine and modulo',r.v2)}${panel('V4 · product equality',r.v4)}${panel('V5 · square equality',r.v5)}</div>
 <p>Plan SHA-256 <code>${r.planSha256}</code></p><p>Square plan SHA-256 <code>${r.squarePlanSha256}</code></p></main><footer>Fixed scenarios · Cubic predicates remain unsupported · Local evidence only</footer></body></html>`;
}
