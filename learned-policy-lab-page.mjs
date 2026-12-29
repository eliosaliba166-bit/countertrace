import {labCases,runLearnedPolicyLab} from './learned-policy-lab.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function learnedPolicyLabPage(params=new URLSearchParams()){
 if([...params.keys()].some(k=>!['case','budget'].includes(k))||new Set(params.keys()).size!==[...params.keys()].length)
  throw Error('Invalid parameters');
 const id=params.get('case')??'only-large',raw=params.get('budget')??'8';
 if(!['4','8','16'].includes(raw))throw Error('Invalid budget');
 const r=runLearnedPolicyLab(id,Number(raw));
 const link=(c,b)=>'/policy-lab?case='+encodeURIComponent(c)+'&amp;budget='+b;
 const choices=labCases.map(c=>'<a '+(c===id?'aria-current="page"':'')+' href="'+link(c,raw)+'">'+esc(c)+'</a>').join('');
 const budgets=[4,8,16].map(b=>'<a '+(String(b)===raw?'aria-current="page"':'')+' href="'+link(id,b)+'">'+b+' probes</a>').join('');
 const panel=(name,p)=>`<section><div class="tag">${name}</div><h2>${p.state==='violation'?'Violation found':'Sampled match'}</h2>
 <p>${p.observations.length} observations</p><ol>${p.observations.map((o,i)=>{
  const d=p.decisions[i],detail=d.score===undefined?d.phase:'ranking score '+d.score.toFixed(3);
  return '<li>'+o.amount+' cents · '+o.discount+' bps <small>Output '+o.output+' · '+esc(detail)+'</small></li>';
 }).join('')}</ol></section>`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Probe policies</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}
 main,header,footer{max-width:1040px;margin:auto;padding:20px}header{display:flex;justify-content:space-between;border-bottom:1px solid #304858;font-weight:750}
 a,.tag{color:#85dec9}nav{display:flex;flex-wrap:wrap;gap:12px}a[aria-current]{font-weight:800;text-decoration-thickness:3px}
 .tag{font-size:.75rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase}h1,h2{line-height:1.15;letter-spacing:-.04em}
 h1{font-size:clamp(2.3rem,5vw,4rem);margin:10px 0}p,small,footer{color:#b7c9da}
 section{border:1px solid #304858;border-radius:14px;padding:18px;margin:14px 0;background:#15232e;min-width:0}
 .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}small{display:block}li{padding:5px 0}
 code{overflow-wrap:anywhere}:focus-visible{outline:3px solid #ffbd80;outline-offset:2px}@media(max-width:700px){.grid{grid-template-columns:1fr}}
 </style></head><body><header><span>Countertrace</span><a href="/sql-aware-lab">SQL-aware lab</a></header><main>
 <div class="tag">Experimental policy comparison</div><h1>Inspect the probe decisions.</h1>
 <p>A trained logistic ranking policy and a deterministic policy query the same fixed SQLite expression. Ranking scores are not calibrated probabilities.</p>
 <section><nav aria-label="Scenarios">${choices}</nav><p>Probe budget</p><nav aria-label="Budget">${budgets}</nav></section>
 <div class="grid">${panel('Learned policy',r.learned)}${panel('Auditable policy',r.audited)}</div>
 <p>Model SHA-256 <code>${r.modelSha256}</code></p></main>
 <footer>Controlled cases · Sampled matches do not prove correctness · The learned policy is experimental</footer></body></html>`;
}
