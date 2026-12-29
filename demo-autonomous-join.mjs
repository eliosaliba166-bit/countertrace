import {models,runAutonomousJoin} from './autonomous-join-agent.mjs';
import {executeJoinCanary,localJoinObserver} from './sqlite-join-tool.mjs';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export async function runJoinDemo(model='inner-first'){
 if(![...models,'drop-on-duplicate','nonnull-only'].includes(model))throw Error('Unknown demo behavior');
 const input={orders:[{rid:'r1',orderId:'o1',customerId:'c1'},{rid:'r2',orderId:'o2',customerId:'c2'}],
  customers:[{id:'c1'},{id:'c2'}]};
 const snapshot={...input,joined:executeJoinCanary(model,input).map(rid=>({rid}))};
 const events=[],observer=localJoinObserver(model);
 const outcome=await runAutonomousJoin(snapshot,async(c,options)=>{
  const r=await observer(c,options);
  events.push({purpose:c.purpose,checkId:c.checkId,inputRows:c.orders.length,orders:c.orders,customers:c.customers,observedIds:r.ids});
  return r;
 },{budget:3});
 return {scope:'Actual local SQLite tool calls on synthetic canaries. The simulated behavior is known to the demo only. A matching behavior is not a proven production cause.',
  snapshot,outcome,events};
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderJoinDemo(r){
 const events=r.events.map((e,i)=>`<li><span class="number">${String(i+1).padStart(2,'0')}</span>
 <div><strong>${esc(e.purpose)}</strong><p>${e.inputRows} synthetic input rows · observed IDs ${esc(e.observedIds.join(', ')||'none')}</p>
 <details><summary>Inspect tool input and output</summary><pre>${esc(JSON.stringify(e,null,2))}</pre></details></div></li>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
 <title>Countertrace · Agent execution</title><style>
 *{box-sizing:border-box}body{margin:0;background:#f0f4f8;color:#18283e;font:15px/1.55 system-ui,sans-serif}
 header{background:#13243b;color:white;padding:18px max(20px,calc((100vw - 1000px)/2));font-weight:750}
 main{max-width:1040px;margin:auto;padding:24px 20px 40px}h1{font-size:clamp(2rem,5vw,3.3rem);letter-spacing:-.05em;line-height:1.12;margin:8px 0}
 h2{font-size:1.25rem;margin:0 0 10px}.eyebrow,.number{color:#315b96;font-size:.75rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase}
 .card{background:white;border:1px solid #d0dce9;border-radius:15px;padding:20px;margin:14px 0;min-width:0}
 .layout{display:grid;grid-template-columns:1.5fr 1fr;gap:16px;align-items:start}.status{display:inline-block;background:#d8f3e5;color:#145538;border-radius:20px;padding:5px 12px;font-weight:700}
 p{color:#465d78;margin:8px 0}ol{list-style:none;padding:0}li{display:grid;grid-template-columns:30px 1fr;gap:8px;border-top:1px solid #d0dce9;padding:12px 0}
 summary{cursor:pointer;color:#244b83;font-weight:650}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f5fa;padding:10px;border-radius:8px;font-size:.8rem}
 @media(max-width:700px){.layout{grid-template-columns:1fr}main{padding:16px 12px}}
 </style></head><body><header>◈ Countertrace</header><main><div class="eyebrow">Local autonomous execution</div>
 <h1>Join investigation trace</h1><p>Bounded selection, observation and confirmation through a local SQLite tool.</p>
 <div class="card"><span class="status">${esc(r.outcome.state)}</span><p>${esc(r.outcome.reason)}</p></div>
 <div class="layout"><section class="card"><div class="eyebrow">Execution</div><h2>Observed tool calls</h2><ol>${events}</ol></section>
 <section class="card"><div class="eyebrow">Working memory</div><h2>Remaining behaviors</h2>
 <strong>${esc(r.outcome.compatible.join(', ')||'None')}</strong><p>${esc(r.outcome.scope)}</p></section></div>
 <p>${esc(r.scope)}</p></main></body></html>`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [model='inner-first',output]=process.argv.slice(2);
 const report=await runJoinDemo(model);
 if(output)await writeFile(output,renderJoinDemo(report),{flag:'wx'});
 else console.log(JSON.stringify(report,null,2));
}
