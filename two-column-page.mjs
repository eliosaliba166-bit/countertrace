import {runTwoColumnScenario,sqlCases} from './two-column-sql.mjs';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function twoColumnPage(params=new URLSearchParams()){
 if([...params.keys()].some(k=>!['case','budget'].includes(k))||new Set(params.keys()).size!==[...params.keys()].length)
  throw Error('Invalid parameters');
 const id=params.get('case')??'only-large',raw=params.get('budget')??'8';
 if(!['4','8','16'].includes(raw))throw Error('Invalid budget');
 const r=runTwoColumnScenario(id,Number(raw));
 const link=(name,b)=>'/two-column?case='+encodeURIComponent(name)+'&amp;budget='+b;
 const cases=sqlCases.map(([name])=>'<a '+(name===id?'aria-current="page"':'')+' href="'+link(name,raw)+'">'+escape(name)+'</a>').join('');
 const budgets=[4,8,16].map(b=>'<a '+(b===r.budget?'aria-current="page"':'')+' href="'+link(id,b)+'">'+b+' probes</a>').join('');
 const trace=r.observations.map(o=>'<li>'+o.amount+' cents · '+o.discount+' bps → <b>'+o.output+'</b></li>').join('');
 const witness=r.violations[0];
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Countertrace · Two-column investigation</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}main,header,footer{max-width:960px;margin:auto;padding:20px}header{display:flex;justify-content:space-between;border-bottom:1px solid #304858;font-weight:750}a,.tag{color:#85dec9}nav{display:flex;gap:10px;flex-wrap:wrap}a[aria-current]{font-weight:800;text-decoration-thickness:3px}.tag{font-size:.75rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase}h1,h2,h3{line-height:1.15;letter-spacing:-.04em}h1{font-size:clamp(2.3rem,5vw,4rem);margin:10px 0}p,footer{color:#b7c9da}section,details{border:1px solid #304858;border-radius:14px;padding:18px;margin:14px 0;background:#15232e}.result{background:linear-gradient(145deg,#193b3a,#15232e)}:focus-visible{outline:3px solid #ffbd80;outline-offset:3px}summary{cursor:pointer;color:#85dec9}</style></head>
 <body><header><span>Countertrace</span><a href="/">Workspace</a></header><main><div class="tag">Live local SQLite / controlled scenarios</div>
 <h1>Investigate two inputs.</h1><p>Probe integer order cents and discount basis points against a declared net-price contract. Queries run against fixed local SQL mutations.</p>
 <section><h2>Scenario</h2><nav aria-label="Scenario">${cases}</nav><h3>Probe budget</h3><nav aria-label="Budget">${budgets}</nav></section>
 <section class="result"><div class="tag">Observed result</div><h2>${witness?'Contract violation found':'No violation in sampled inputs'}</h2>
 <p>${r.observations.length} observations · ${escape(r.state)} · candidate ${escape(r.candidate??'none')}</p>
 ${witness?'<p>Witness: '+witness.amount+' cents and '+witness.discount+' bps. Expected '+witness.expected+', observed '+witness.output+'.</p>':
 '<p>Other input pairs may still violate the contract. The sample is not exhaustive.</p>'}</section>
 <details><summary>Inspect sampled SQL outputs</summary><ol>${trace}</ol></details>
 <p><a href="/sql-aware-lab?case=${encodeURIComponent(id)}&amp;budget=${raw}">Compare SQL-aware probes →</a></p></main>
 <footer>Controlled mutations · No production database or causal guarantee.</footer></body></html>`;
}
