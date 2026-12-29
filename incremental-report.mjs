import {planFromEvidence,validationCanaries} from './minimax-canary.mjs';
import {predictIncremental,reviewIncrementalEvidence} from './incremental-review.mjs';
import {reviewCompiledMerge} from './dbt-merge-evidence.mjs';
const esc=x=>String(x??'NULL').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table=rows=>rows.length?`<table><thead><tr><th>Kind</th><th>Name</th><th>Count</th></tr></thead><tbody>${rows.map(r=>
 `<tr><td>${esc(r.kind)}</td><td>${esc(r.name)}</td><td>${esc(r.count)}</td></tr>`).join('')}</tbody></table>`:'<p>Empty result</p>';
export function incrementalReport(input,{sourceSql=null}={}){
 const episodes=Array.isArray(input)?input:[input];
 const review=reviewIncrementalEvidence(episodes),planning=planFromEvidence(episodes);
 const source=sourceSql===null?null:reviewCompiledMerge(sourceSql,episodes);
 const compatible=source?.shape?source.compatible:review.compatible;
 const state=source?.state==='conflict'?'SQL conflicts with observations':
  compatible.length===0?'No listed behavior matches':
  compatible.length===1?'One listed behavior remains':'Multiple behaviors remain';
 const probe=source?.shape?null:planning.plan?.probe;
 const sameRows=(a,b)=>JSON.stringify(a.map(r=>[r.kind,r.name,r.count]).sort())===
  JSON.stringify(b.map(r=>[r.kind,r.name,r.count]).sort());
 const validation=source?.shape&&compatible.length===1?validationCanaries().filter(p=>
  !episodes.some(e=>sameRows(e.initial,p.initial)&&sameRows(e.incoming,p.incoming))):planning.validation;
 const sourceSection=source?`<section><h2>Compiled SQL assessment</h2>
  <p>${esc(source.reason)}</p><p>${esc(source.scope)}</p>
  <p class="hash">SHA-256 ${esc(source.sha256)}</p></section>`:'';
 const evidence=episodes.map((e,i)=>`<details ${i===episodes.length-1?'open':''}><summary>Observation ${i+1}</summary>
  <div class="grid"><section><h3>Initial</h3>${table(e.initial)}</section>
  <section><h3>Incoming</h3>${table(e.incoming)}</section><section><h3>Observed</h3>${table(e.observed)}</section></div>
  <p class="hash">SHA-256 ${review.history[i].sha256}</p>
  <p>Observed candidates after this observation · ${esc(review.history[i].after.join(', ')||'None')}</p></details>`).join('');
 const next=source?.state==='conflict'?
  '<h2>Resolve the conflict</h2><p>Check that the SQL and snapshots came from the same run. No probe is proposed.</p>':
  probe?`<h2>Next discriminating probe</h2><p>Execute in an authorized isolated environment and record the output.</p>
  <div class="grid"><section><h3>Initial</h3>${table(probe.initial)}</section><section><h3>Incoming</h3>${table(probe.incoming)}</section></div>
  <h3>Predicted outcomes</h3>${review.compatible.map(m=>`<section><h3>${esc(m)}</h3>${table(predictIncremental(m,probe.initial,probe.incoming))}</section>`).join('')}
  <p>Worst-case remaining planning probes including this one · ${planning.plan.depth}</p>`:
  validation.length?`<h2>Fresh validation</h2><p>Check the remaining behavior using these additional probes.</p>
  ${validation.map(p=>`<section><h3>Initial</h3>${table(p.initial)}<h3>Incoming</h3>${table(p.incoming)}</section>`).join('')}`:
  '<h2>Review required</h2><p>No further probe is proposed. Inspect the supplied evidence and model assumptions.</p>';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Evidence report</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0b1622;color:#e8f2fa;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1100px;margin:auto;padding:30px 20px 60px}header{border-bottom:1px solid #385065;padding-bottom:16px;color:#84e2cf;font-weight:750}
 h1{font-size:clamp(2rem,5vw,3.5rem);line-height:1.1;letter-spacing:-.04em;margin:20px 0}h2{margin-top:28px}h3{font-size:1rem}
 p{color:#b9ccdc}section,details,.hero{background:#152637;border:1px solid #385065;border-radius:14px;padding:16px;margin:10px 0;min-width:0}
 .hero{border-left:4px solid #75d8bd}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px}
 table{width:100%;border-collapse:collapse;overflow-wrap:anywhere}td,th{text-align:left;border-bottom:1px solid #385065;padding:6px}
 summary{cursor:pointer;color:#84e2cf;font-weight:700}.hash{overflow-wrap:anywhere;font:12px/1.5 monospace}
 :focus-visible{outline:3px solid #ffd29b;outline-offset:3px}@media print{body{background:white;color:black}p{color:#333}section,details,.hero{background:white;border-color:#999}}
 </style></head><body><main><header>Countertrace / Local evidence report</header>
 <h1>${state}</h1><div class="hero"><strong>Compatible behaviors · ${compatible.length}</strong>
 <p>${esc(compatible.join(' · ')||'None')}</p></div>
 <p>${esc(review.scope)}</p><p>Input rows are supplied by the caller. Fingerprints identify content and do not authenticate its origin.</p>
 ${sourceSection}<h2>Investigation history</h2>${evidence}${next}
 <p>Finite behavioral models only. A surviving model requires independent confirmation before any production change.</p>
 </main></body></html>`;
}
