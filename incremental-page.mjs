import {readFileSync} from 'node:fs';
import {reviewIncremental,reviewIncrementalEvidence} from './incremental-review.mjs';
import {sqlIncremental} from './incremental-study.mjs';
const example=JSON.parse(readFileSync(new URL('./example-incremental-issue.json',import.meta.url),'utf8'));
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rows=rs=>rs.map(r=>`<li>${esc(r.kind??'NULL')} / ${esc(r.name??'NULL')} · ${r.count}</li>`).join('');
export function incrementalPage(model=null){
 const review=reviewIncremental(example);
 if(model!==null&&!review.compatible.includes(model))throw Error('Unknown canary behavior');
 const canary=review.canary;
 const links=review.compatible.map(m=>`<a href="/incremental-review?model=${m}" ${m===model?'aria-current="page"':''}>${m}</a>`).join('');
 const actual=model?sqlIncremental(model,canary.initial,canary.incoming):null;
 const followup=actual?reviewIncrementalEvidence([example,{initial:canary.initial,
  incoming:canary.incoming,observed:actual}]):null;
 const cards=review.compatible.map(m=>`<section><div class="eyebrow">Listed behavior</div><h3>${m}</h3>
  <ul>${rows(canary.outputs[m])}</ul></section>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Incremental review</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#eaf2fc;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1050px;margin:auto;padding:30px 18px 55px}a{color:#87dfd1}header{border-bottom:1px solid #34495d;padding-bottom:20px}
 .eyebrow{letter-spacing:.12em;text-transform:uppercase;color:#75dcc7;font-size:.75rem;font-weight:750}
 h1,h2,h3{line-height:1.2;letter-spacing:-.035em}h1{font-size:clamp(2rem,5vw,3.5rem);margin:10px 0}
 p{color:#b8c9db}section,.card{background:#142334;border:1px solid #34495d;border-radius:15px;padding:18px;margin-top:14px}
 .grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}nav{display:flex;gap:8px;flex-wrap:wrap}
 nav a{border:1px solid #426276;border-radius:22px;padding:7px 10px;text-decoration:none}nav a[aria-current]{background:#21433f}
 ul{padding-left:20px}li{overflow-wrap:anywhere}:focus-visible{outline:3px solid #ffd29b;outline-offset:3px}
 @media(max-width:700px){.grid{grid-template-columns:1fr}}</style></head><body><main><header>
 <div class="eyebrow">Countertrace / Incremental investigation</div><h1>Null-key ambiguity</h1>
 <p>A public dbt issue reports a repeated null-key row across two runs. The example reconstructs the reported rows and infers the incoming count.</p>
 <a href="https://github.com/dbt-labs/dbt-core/issues/5691">Read the public report ↗</a> · <a href="/payment-review">Payment review</a></header>
 <section><div class="eyebrow">Observed example</div><h2>Three behaviors fit the rows</h2>
 <p>Append, SQL equality with replacement, and SQL equality with addition remain compatible. The intended aggregation needs confirmation.</p></section>
 <section><div class="eyebrow">Proposed local canary</div><h2>Repeat a non-null key</h2>
 <p>Initial · fruit / apple / 5. Incoming · fruit / apple / 7.</p></section>
 <div class="grid">${cards}</div>
 <section><h2>Run a simulated behavior</h2><p>Choose a fixed SQLite implementation to inspect its canary output.</p>
 <nav aria-label="Simulated behaviors">${links}</nav>
 ${actual?`<h3>Observed in SQLite · ${esc(model)}</h3><ul>${rows(actual)}</ul>
 <div class="card"><div class="eyebrow">After the canary</div><h3>Remaining compatible behaviors</h3>
 <p>${esc(followup.compatible.join(', ')||'None')}</p><p>${esc(followup.reason)}</p>
 <details><summary>Observation fingerprint</summary><code>${followup.history.at(-1).sha256}</code></details></div>`:''}</section>
 <p>Local simulation only. No dbt or Redshift execution occurred. Actual adapter behavior and the reported cause remain unverified.</p></main></body></html>`;
}
