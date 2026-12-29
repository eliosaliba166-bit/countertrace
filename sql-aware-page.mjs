import {runSqlAwareScenario} from './sql-aware-scenario.mjs';
import {sqlCases} from './two-column-sql.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function sqlAwarePage(params=new URLSearchParams()){
 if([...params.keys()].some(k=>!['case','budget'].includes(k))||new Set(params.keys()).size!==[...params.keys()].length)
  throw Error('Invalid parameters');
 const id=params.get('case')??'rare-pair',raw=params.get('budget')??'8';
 if(!['4','8','16'].includes(raw))throw Error('Invalid budget');
 const r=runSqlAwareScenario(id,Number(raw)),sql=sqlCases.find(c=>c[0]===id)[1];
 const link=(name,b)=>'/sql-aware-lab?case='+encodeURIComponent(name)+'&amp;budget='+b;
 const choices=sqlCases.map(([name])=>'<a '+(name===id?'aria-current="page"':'')+' href="'+link(name,raw)+'">'+esc(name)+'</a>').join('');
 const budgets=[4,8,16].map(b=>'<a '+(b===r.budget?'aria-current="page"':'')+' href="'+link(id,b)+'">'+b+' probes</a>').join('');
 const trace=r.observations.map(o=>'<li>'+o.amount+' cents · '+o.discount+' bps → '+o.actual+' <small>expected '+o.expected+'</small></li>').join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Countertrace · SQL-aware probes</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}main,header,footer{max-width:960px;margin:auto;padding:20px}header{display:flex;justify-content:space-between;border-bottom:1px solid #304858;font-weight:750}a,.tag{color:#85dec9}nav{display:flex;gap:10px;flex-wrap:wrap}a[aria-current]{font-weight:800;text-decoration-thickness:3px}.tag{font-size:.75rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase}h1,h2{line-height:1.15;letter-spacing:-.04em}h1{font-size:clamp(2.3rem,5vw,4rem);margin:10px 0}p,small,footer{color:#b7c9da}section,details{border:1px solid #304858;border-radius:14px;padding:18px;margin:14px 0;background:#15232e}.result{background:linear-gradient(145deg,#193b3a,#15232e)}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}summary{cursor:pointer;color:#85dec9}:focus-visible{outline:3px solid #ffbd80;outline-offset:3px}</style></head>
 <body><header><span>Countertrace</span><a href="/">Workspace</a></header><main><div class="tag">SQL-aware / controlled local lab</div>
 <h1>Probe SQL decision boundaries.</h1><p>Precomputed SQLGlot suggestions target literal and simple integer predicates. Each selected pair runs against the fixed local SQL expression.</p>
 <section><div class="tag">Selected scenario</div><h2>${esc(id)}</h2><nav aria-label="Budget">${budgets}</nav>
 <details><summary>Choose scenario</summary><nav>${choices}</nav></details><details><summary>Inspect SQL expression</summary><pre>${esc(sql)}</pre></details></section>
 <section class="result"><div class="tag">Observed result</div><h2>${r.witness?'Contract violation found':'No violation in sampled inputs'}</h2>
 <p>${r.observations.length} SQL observations · ${r.recognizedPredicates} recognized predicates</p>
 <ol>${trace}</ol><p>Plan SHA-256 <code>${r.planSha256}</code></p></section>
 <p>Compare with the <a href="/two-column?case=${encodeURIComponent(id)}&amp;budget=${raw}">black-box lab</a>, <a href="/product-lab">product-predicate lab</a> or <a href="/policy-lab">learned-policy lab</a>. Sampled matches do not prove correctness.</p></main>
 <footer>Fixed scenarios · No arbitrary SQL execution · Local evidence only</footer></body></html>`;
}
