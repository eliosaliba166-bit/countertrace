import {readFileSync} from 'node:fs';
const report=JSON.parse(readFileSync(new URL('./ACTIVE-SQL-STUDY.json',import.meta.url),'utf8'));
const transfer=JSON.parse(readFileSync(new URL('./JAFFLE-ACTIVE-STUDY.json',import.meta.url),'utf8'));
const domain=JSON.parse(readFileSync(new URL('./JAFFLE-ACTIVE-DOMAIN.json',import.meta.url),'utf8'));
const cases={gate_1500_2:'Threshold multiplier',round_dollar:'Rounding',
 unknown_validation:'Validation rejection',unknown_holdout:'Unseen fault that passes'};
export function activeSqlPage(name='gate_1500_2'){
 if(!Object.hasOwn(cases,name))throw Error('Unknown example');
 const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const nav=Object.entries(cases).map(([id,label])=>`<a href="/active-sql-review?case=${id}" ${id===name?'aria-current="page"':''}>${label}</a>`).join('');
 const cards=['adaptive','fixed'].map(policy=>{
  const row=report.rows.find(r=>r.id===name&&r.policy===policy&&r.budget===3);
  const trace=row.trace.map(t=>`<li><strong>${esc(t.phase)}</strong> · input ${t.input} → ${t.observed}
   <small>${t.before} → ${t.after} compatible</small></li>`).join('');
  return `<section><div class="eyebrow">${policy}</div><h2>${esc(row.state)}</h2>
   <p>Candidate · ${esc(row.candidate??'None')}</p><ol>${trace}</ol></section>`;
 }).join('');
 const summary=report.summary.filter(s=>s.budget===3).map(s=>`<tr><th>${esc(s.policy)}</th>
  <td>${s.knownCorrect}/${s.knownTotal}</td><td>${s.knownMeanCalls.toFixed(2)}</td>
  <td>${s.unknownAbstained}/${s.unknownTotal}</td></tr>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Active SQL review</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#eaf2fc;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1050px;margin:auto;padding:32px 20px 60px}a{color:#87dfd1}header{border-bottom:1px solid #34495d;padding-bottom:20px}
 .eyebrow{text-transform:uppercase;letter-spacing:.12em;color:#75dcc7;font-size:.75rem;font-weight:750}
 h1,h2{line-height:1.2;letter-spacing:-.035em}h1{font-size:clamp(2rem,5vw,3.5rem);margin:10px 0}
 p,small{color:#b8c9db}nav,.grid{display:flex;gap:12px;flex-wrap:wrap;margin:18px 0}
 nav a{padding:7px 12px;border:1px solid #42576b;border-radius:24px;text-decoration:none}
 nav a[aria-current]{background:#21433f;border-color:#62c9b5}
 section{background:#142334;border:1px solid #34495d;border-radius:15px;padding:20px;margin-top:14px;min-width:0}
 .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.grid section{margin:0}
 li{padding:5px 0}small{display:block}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px 5px;border-bottom:1px solid #34495d}
 :focus-visible{outline:3px solid #ffd29b;outline-offset:3px}@media(max-width:650px){main{padding:18px 13px}.grid{grid-template-columns:1fr}}
 </style></head><body><main><header><div class="eyebrow">Countertrace / Active investigation</div>
 <h1>SQL behavior review</h1><p>Recorded controlled SQLite study · integer cents · three selection probes maximum</p>
 <a href="/payment-review">← Payment evidence</a> · <a href="/active-sql-live">Run local investigation →</a></header>
 <nav aria-label="Recorded examples">${nav}</nav><div class="grid">${cards}</div>
 <section><div class="eyebrow">Study results</div><h2>Adaptive and fixed selection</h2>
 <table><thead><tr><th>Policy</th><th>Known correct</th><th>Mean calls</th><th>Unknown abstained</th></tr></thead>
 <tbody>${summary}</tbody></table><p>Calls include validation. Both policies use the same holdouts. These controlled hypotheses favor the declared model family. An unseen fault can still pass every sample.</p></section>
 <section><div class="eyebrow">Pinned SQL transfer</div><h2>Jaffle staging replay</h2>
 <p>At three selection probes, adaptive identified ${transfer.summary.find(s=>s.budget===3&&s.policy==='adaptive').knownCorrect}/${domain.hypotheses}
 declared mutations. Fixed selection identified ${transfer.summary.find(s=>s.budget===3&&s.policy==='fixed').knownCorrect}/${domain.hypotheses}.</p>
 <p>${domain.checked.toLocaleString('en-US')} exhaustive input and mutation checks yielded ${domain.mismatchCount} prediction mismatches.
 The SQLite wrapper rounds dollar output to cents. Unlisted transformations remain untested.</p></section>
 <p>Recorded results from a local SQL study. Reproduce with <code>node active-sql-study.mjs</code>. No production accuracy is established.</p></main></body></html>`;
}
