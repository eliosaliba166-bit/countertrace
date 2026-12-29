const esc=s=>String(s??'NULL').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={normal:'Normal run',retry:'Tool retry',unknown:'Unknown fault',budget:'Call limit',
 source:'Source match','source-conflict':'Source conflict'};
function rows(items){
 return items.length?`<table><thead><tr><th>Kind</th><th>Name</th><th>Count</th></tr></thead>
  <tbody>${items.map(r=>`<tr><td>${esc(r.kind)}</td><td>${esc(r.name)}</td><td>${esc(r.count)}</td></tr>`).join('')}</tbody></table>`:'<p>Empty result</p>';
}
export function renderAgentTrace(result,mode,compiled,modes){
 const nav=modes.map(m=>`<a href="/?scenario=${encodeURIComponent(m)}" ${m===mode?'aria-current="page"':''}>${esc(labels[m])}</a>`).join('');
 const events=result.events.map((e,i)=>`<li><span class="index">${String(i+1).padStart(2,'0')}</span>
  <div><strong>${esc(e.stage)}</strong><p>${esc(e.detail)}</p></div><small>${e.calls} calls</small></li>`).join('');
 const evidence=result.observations.map((e,i)=>`<details><summary>Observation ${i+1} <span> · ${result.history[i].after.length} candidates</span></summary>
  <div class="snapshots">${['initial','incoming','observed'].map(k=>`<div><h4>${k}</h4>${rows(e[k])}</div>`).join('')}</div>
  <p class="hash">SHA-256 ${result.history[i].sha256}</p></details>`).join('');
 const source=result.sourceEvidence?`<section class="card"><div class="eyebrow">Source constraint</div><h2>Compiled MERGE</h2>
  <p>Hand-authored fixture. Confirm the statement belongs to the same run and configuration.</p>
  <details><summary>Inspect SQL and fingerprint</summary><pre>${esc(compiled)}</pre>
  <p class="hash">SHA-256 ${esc(result.sourceEvidence.sha256)}</p></details>
  <p>Initial comparison · ${esc(result.sourceEvidence.reason)}</p></section>`:'';
 const status=result.state==='review'?'Ready for review':'Investigation paused';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Agent trace</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#edf5fb;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1160px;margin:auto;padding:24px 24px 64px}header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #354a5e;padding-bottom:16px;gap:12px}
 .brand{font-weight:800;letter-spacing:-.04em;font-size:1.35rem;display:flex;align-items:center;gap:10px}
 .mark{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:#86e1c8;color:#102b25;font-weight:900}
 .local,.eyebrow{color:#8ee2cb;font-size:.75rem;font-weight:750;letter-spacing:.12em;text-transform:uppercase}
 h1,h2,h3,h4,p{margin:0}h1{font-size:clamp(2.25rem,5vw,4rem);line-height:1.08;letter-spacing:-.055em;margin:12px 0}
 h2{font-size:1.5rem;letter-spacing:-.035em;margin:5px 0 10px}h4{font-size:.85rem;text-transform:capitalize;color:#a9c7d9;margin:10px 0 5px}
 p,small{color:#b8cbdb}a{color:#a0ebd6}nav{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 22px}
 nav a{border:1px solid #435b70;border-radius:24px;padding:7px 13px;text-decoration:none;font-size:.9rem}
 nav a[aria-current]{background:#214a40;border-color:#82d9c0;color:#d3fff0;font-weight:700}
 a:focus-visible,summary:focus-visible{outline:3px solid #ffd199;outline-offset:3px}
 .hero{padding:28px 0 12px}.hero p{max-width:730px}.card,.outcome{background:#142334;border:1px solid #354b5e;border-radius:16px;padding:20px;min-width:0}
 .outcome{border-left:4px solid #80d9bc;display:grid;grid-template-columns:2fr 1fr 1.4fr;gap:18px;margin-bottom:22px}
 .outcome.abstain{border-left-color:#ffd199}.metric{border-left:1px solid #354b5e;padding-left:16px}
 .value{font-size:1.35rem;font-weight:750;overflow-wrap:anywhere}.layout{display:grid;grid-template-columns:1.2fr 1fr;gap:16px;align-items:start}
 .stack{display:grid;gap:16px;min-width:0}ol{padding:0;margin:12px 0 0;list-style:none}
 li{display:grid;grid-template-columns:34px 1fr auto;gap:10px;align-items:start;border-top:1px solid #354b5e;padding:12px 0}
 li p{font-size:.9rem}.index{color:#8ee2cb;font:700 .78rem/1.8 monospace}
 details{background:#0e1b29;border:1px solid #354b5e;border-radius:10px;padding:10px 12px;margin-top:9px}
 summary{cursor:pointer;color:#a0ebd6;font-weight:700}summary span{color:#b8cbdb;font-weight:400}
 pre,.hash{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 ui-monospace,monospace}
 pre{color:#d2e4ef}table{border-collapse:collapse;width:100%;font-size:.85rem;overflow-wrap:anywhere}
 th,td{text-align:left;padding:5px;border-bottom:1px solid #354b5e}th{color:#a9c7d9}
 .snapshots{display:grid;gap:8px}.foot{margin-top:24px;border-top:1px solid #354b5e;padding-top:14px}
 @media(max-width:760px){main{padding:16px 13px 40px}.layout,.outcome{grid-template-columns:1fr}.metric{border-left:0;border-top:1px solid #354b5e;padding:10px 0 0}header{flex-wrap:wrap}.card,.outcome{padding:15px}}
 </style></head><body><main><header><div class="brand"><span class="mark" aria-hidden="true">C</span>Countertrace</div>
 <span class="local">Local investigation</span></header>
 <div class="hero"><div class="eyebrow">Autonomous workflow</div><h1>Agent execution trace</h1>
 <p>Inspect how a bounded investigation selects probes, evaluates tool responses and handles uncertainty.</p></div>
 <nav aria-label="Simulation scenario">${nav}<a href="/trace.json?scenario=${encodeURIComponent(mode)}">Trace JSON ↗</a>
 <a href="/surrogate">Key preflight ↗</a></nav>
 <p>Public case context · The <a href="https://github.com/dbt-labs/dbt-core/issues/5691">dbt report</a>
 includes a maintainer explanation and a reported surrogate-key resolution. The trace uses a reconstructed scenario.
 The requested count accumulation needs its own update contract.</p>
 <section class="outcome ${esc(result.state)}" aria-label="Run summary"><div><div class="eyebrow">Outcome</div>
 <div class="value">${status}</div><p>${esc(result.reason)}</p></div>
 <div class="metric"><div class="eyebrow">Tool calls</div><div class="value">${result.calls} / ${result.maxCalls}</div></div>
 <div class="metric"><div class="eyebrow">Compatible</div><div class="value">${esc(result.compatible.join(', ')||'None')}</div></div></section>
 <div class="layout"><section class="card"><div class="eyebrow">Execution</div><h2>Recorded actions</h2><ol>${events}</ol></section>
 <div class="stack"><section class="card"><div class="eyebrow">Evidence trail</div><h2>Observed snapshots</h2>
 <p>Expand a snapshot to inspect its rows and content fingerprint.</p>${evidence}</section>${source}</div></div>
 <footer class="foot"><p>Fixed local SQLite simulations. No production changes are applied. A matching behavior requires human confirmation.</p>
 ${result.fingerprint?`<p class="hash">Run fingerprint · ${esc(result.fingerprint)}</p>`:''}</footer></main></body></html>`;
}
