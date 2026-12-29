import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderDbtBundle(bundle){
 const nav=bundle.scenarios.map((s,i)=>`<a href="#case-${i}">${esc(s.scenario)}${s.upstream?' + upstream':''}</a>`).join('');
 const sections=bundle.scenarios.map((s,i)=>{
  const events=s.outcome.trace.map(e=>`<li><strong>${esc(e.stage)}</strong>
   <span>${esc(e.test??'No test selected')}${e.status?' · '+esc(e.status):''}</span></li>`).join('');
  const runs=s.runs.map((r,j)=>`<details><summary>Invocation ${j+1} · ${esc(r.receipt.invocationId)}</summary>
   <p class="hash">Projection SHA-256 · ${esc(r.receipt.projectionSha256)}</p>
   <p class="hash">Original manifest · ${esc(r.receipt.originalManifestSha256)}</p>
   ${r.compiled.map(t=>`<h4>${esc(t.id)} · ${t.failures??'unknown'} failures</h4><pre>${esc(t.sql??'SQL unavailable')}</pre>`).join('')}
   </details>`).join('');
  return `<section id="case-${i}"><div class="eyebrow">Scenario ${i+1}</div>
   <h2>${esc(s.scenario)}${s.upstream?' with upstream check':''}</h2>
   <p><span class="badge">${esc(s.outcome.state)}</span> · ${s.runs.length} dbt test invocations</p>
   <p>${esc(s.outcome.reason)}</p><div class="grid"><div><h3>Decision trace</h3><ol>${events}</ol></div>
   <div><h3>Recorded tool evidence</h3>${runs}</div></div></section>`;
 }).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
 <title>Countertrace · dbt execution replay</title><style>
 *{box-sizing:border-box}body{margin:0;background:#eef3f8;color:#18283e;font:15px/1.55 system-ui,sans-serif}
 header{background:#13243b;color:#fff;padding:18px max(20px,calc((100vw - 1040px)/2));font-weight:750}
 main{max-width:1080px;margin:auto;padding:25px 20px 45px}h1{font-size:clamp(2rem,5vw,3.4rem);letter-spacing:-.05em;line-height:1.1;margin:8px 0}
 h2,h3,h4{line-height:1.25;margin:8px 0 12px}.eyebrow{font-size:.75rem;text-transform:uppercase;letter-spacing:.12em;color:#315b96;font-weight:750}
 section{background:white;border:1px solid #d0dce9;border-radius:15px;padding:20px;margin:16px 0;min-width:0}
 nav{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}a,summary{color:#244b83;font-weight:650}
 nav a{border:1px solid #becddd;border-radius:20px;padding:6px 12px;text-decoration:none;background:white}
 .grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}.grid>div{min-width:0}
 .badge{background:#e5effe;color:#244b83;border-radius:20px;padding:4px 10px;font-weight:700}
 details{border:1px solid #d0dce9;border-radius:8px;padding:10px;margin:8px 0}summary{cursor:pointer;overflow-wrap:anywhere}
 pre,.hash{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 ui-monospace,monospace}
 pre{background:#f0f4f9;padding:10px;border-radius:8px}li{padding:8px 0;border-bottom:1px solid #dbe4ef}
 li span{display:block;color:#465d78;overflow-wrap:anywhere}p{color:#465d78}a:focus-visible,summary:focus-visible{outline:3px solid #386bb1;outline-offset:3px}
 @media(max-width:720px){.grid{grid-template-columns:1fr}main{padding:15px 12px}section{padding:15px}}
 </style></head><body><header>◈ Countertrace</header><main><div class="eyebrow">Recorded local execution</div>
 <h1>dbt agent replay</h1><p>Inspect the decisions, actual test outcomes and compiled SQL from five synthetic dbt/SQLite scenarios.</p>
 <nav aria-label="Scenarios">${nav}</nav>${sections}
 <p>Projected artifacts support decision replay. Original hashes are receipts. The local bundle does not authenticate the source or establish production impact.</p>
 </main></body></html>`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const bundle=JSON.parse(await readFile(new URL('./DBT-AGENT-REPLAY-BUNDLE.json',import.meta.url),'utf8'));
 const html=renderDbtBundle(bundle);
 if(process.argv.includes('--write'))await writeFile(new URL('./DBT-AGENT-REPLAY.html',import.meta.url),html);
 else if(html!==await readFile(new URL('./DBT-AGENT-REPLAY.html',import.meta.url),'utf8'))throw Error('Stale replay HTML');
 console.log('Verified dbt replay HTML.');
}
