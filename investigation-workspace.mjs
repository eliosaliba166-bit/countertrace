import {readFileSync} from 'node:fs';
import {reviewIncremental,reviewIncrementalEvidence} from './incremental-review.mjs';
import {sqlIncremental} from './incremental-study.mjs';
const example=JSON.parse(readFileSync(new URL('./example-incremental-issue.json',import.meta.url),'utf8'));
const source='https://github.com/dbt-labs/dbt-core/issues/5691';
export function investigationRecord(behavior=null){
 const first=reviewIncremental(example);
 if(behavior!==null&&!first.compatible.includes(behavior))throw Error('Unknown simulation');
 const record={source,scope:'Public report reconstruction. Incoming count inferred. Follow-up is a local SQLite simulation.',
  observations:[{...example,provenance:'Reconstructed public report'}],review:first};
 if(behavior!==null){
  const {initial,incoming}=first.canary;
  const observed=sqlIncremental(behavior,initial,incoming);
  record.observations.push({initial,incoming,observed,provenance:'Local SQLite simulation'});
  record.review=reviewIncrementalEvidence(record.observations);
 }
 return record;
}
export function investigationWorkspace(behavior=null){
 const r=investigationRecord(behavior),first=reviewIncremental(example);
 const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={'append':'Append rows','sql-equals-replace':'SQL equality · replace',
  'sql-equals-add':'SQL equality · add'};
 const list=rows=>rows.map(x=>`<li><span>${esc(x.kind??'NULL')} / ${esc(x.name??'NULL')}</span><strong>${x.count}</strong></li>`).join('');
 const choices=first.compatible.map(m=>`<a class="choice ${m===behavior?'selected':''}" href="/investigate?behavior=${m}">${esc(labels[m])}</a>`).join('');
 const suffix=behavior?'?behavior='+behavior:'';
 const follow=behavior?`<section class="panel result"><div class="eyebrow">03 / Evidence update</div>
  <h2>One listed behavior remains</h2><p>${esc(labels[r.review.compatible[0]]??'No listed behavior')}</p>
  <ul>${list(r.observations[1].observed)}</ul><p>Simulation output. A matching behavior is a candidate for review.</p>
  <details><summary>Observation fingerprint</summary><code>${r.review.history.at(-1).sha256}</code></details></section>`:
  `<section class="panel pending"><div class="eyebrow">03 / Evidence update</div><h2>Awaiting canary output</h2>
  <p>Choose a simulated behavior to run the local SQLite canary and update the candidate set.</p></section>`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Investigation workspace</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#e8f1fa;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1150px;margin:auto;padding:28px 22px 60px}a{color:#84e2cf}header{display:flex;justify-content:space-between;gap:14px;align-items:center;border-bottom:1px solid #34495d;padding-bottom:18px}
 .brand{font-size:1.3rem;font-weight:800;letter-spacing:-.04em}.eyebrow{font-size:.74rem;text-transform:uppercase;letter-spacing:.13em;color:#79deca;font-weight:750}
 h1,h2,h3{line-height:1.18;letter-spacing:-.035em}h1{font-size:clamp(2.3rem,5vw,4rem);margin:12px 0}h2{font-size:1.45rem;margin:8px 0}
 p{color:#b5c8db;margin:8px 0}.hero{padding:30px 0 18px;max-width:830px}.tag{display:inline-block;border:1px solid #40766c;background:#173a36;color:#a2f1dd;border-radius:30px;padding:4px 11px;font-size:.8rem}
 .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.panel{border:1px solid #34495d;background:#142334;border-radius:16px;padding:20px;min-width:0}
 .result{border-left:4px solid #70d9c2}.pending{border-style:dashed;background:#101d2a}.wide{grid-column:1/-1}
 ul{padding:0;list-style:none}li{display:flex;justify-content:space-between;gap:10px;background:#0c1926;border-radius:8px;padding:8px 10px;margin:5px 0;overflow-wrap:anywhere}
 .choices,.actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:14px}.choice,.action{display:inline-block;border:1px solid #49667c;border-radius:22px;padding:8px 13px;text-decoration:none}
 .choice.selected,.action{background:#235046;border-color:#74d6bf;color:#baf8e9}.muted,small{color:#aabed2}code{overflow-wrap:anywhere;color:#bcd9ef}
 details{margin-top:12px}summary{cursor:pointer;color:#84e2cf}:focus-visible{outline:3px solid #ffd29b;outline-offset:3px}
 @media(max-width:700px){main{padding:18px 13px 40px}.grid{grid-template-columns:1fr}.wide{grid-column:auto}.panel{padding:15px}header{align-items:flex-start;flex-direction:column}}
 </style></head><body><main><header><div class="brand">Countertrace</div>
 <div class="actions"><a href="/">Showcase</a><a href="/active-sql-live">SQL probe lab</a>
 <a href="/investigate-record${suffix}">Evidence JSON</a></div></header>
 <div class="hero"><span class="tag">Local investigation</span><h1>Investigate a null-key duplicate</h1>
 <p>A reported incremental run produced a second row for a null key. Compare compatible behaviors, then inspect what a discriminating canary would reveal.</p>
 <a href="${source}">Public dbt report ↗</a></div>
 <div class="grid"><section class="panel"><div class="eyebrow">01 / Reported evidence</div>
 <h2>Observed rows</h2><ul>${list(example.observed)}</ul>
 <p>Reconstructed from the report. The incoming count is inferred.</p></section>
 <section class="panel"><div class="eyebrow">02 / Candidate behaviors</div><h2>Three explanations remain</h2>
 <ul>${first.compatible.map(m=>`<li><span>${esc(labels[m])}</span><strong>Fits</strong></li>`).join('')}</ul>
 <p>Each produces the reported rows under the declared model.</p></section>
 <section class="panel wide"><div class="eyebrow">Proposed canary</div><h2>Repeat a non-null key</h2>
 <p>Initial · fruit / apple / 5 &nbsp; → &nbsp; Incoming · fruit / apple / 7</p>
 <p>Run one fixed local simulation to observe which prediction survives.</p>
 <nav class="choices" aria-label="Choose simulated behavior">${choices}</nav></section>
 ${follow}</div><p class="muted">This workspace uses a finite set of behavior models. SQLite simulation cannot verify the original dbt or Redshift execution. A surviving candidate requires independent confirmation.</p>
 </main></body></html>`;
}
