import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const bytes=readFileSync(new URL('./DBT-BRANCH-INVESTIGATION-EVIDENCE.json',import.meta.url));
const evidence=JSON.parse(bytes);
const fingerprint=createHash('sha256').update(bytes).digest('hex');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function dbtReplayPage(params=new URLSearchParams()){
 if([...params.keys()].some(k=>!['case','step'].includes(k))||new Set(params.keys()).size!==[...params.keys()].length)
  throw Error('Invalid replay parameters');
 const name=params.get('case')??'orders-scale',row=evidence.rows.find(r=>r.scenario===name);
 const raw=params.get('step')??'0';
 if(!row||!/^\d+$/.test(raw))throw Error('Unknown replay');
 const step=Number(raw),last=row.outcome.observations.length;
 if(step>last)throw Error('Invalid replay step');
 const url=(s,c=name)=>'/dbt-replay?case='+encodeURIComponent(c)+'&amp;step='+s;
 const labels={'orders-scale':'Scaled orders','duplicate-orders':'Duplicate orders','missing-order':'Missing order','compensating':'Compensating errors'};
 const nav=evidence.rows.map(r=>`<a ${r.scenario===name?'aria-current="page"':''} href="${url(0,r.scenario)}">${escape(labels[r.scenario]??r.scenario)}</a>`).join('');
 const history=row.runs.slice(0,step+1).map((run,i)=>{
  const decision=i?row.outcome.trace.filter(t=>t.stage==='plan')[i-1]:null;
  const results=run.results.map(r=>`<li><code>${escape(r.id)}</code> <strong class="${r.status==='fail'?'fail':'pass'}">${escape(r.status)}</strong> · ${escape(r.failures)} rows</li>`).join('');
  return `<article><div class="eyebrow">${i?'Follow-up '+i:'Initial dbt run'}</div><h3>${i?'Selected boundary':'Observed incident'}</h3>
   ${decision?`<p>Selected ${escape(decision.test)} · declared cost ${escape(decision.cost)}</p>`:''}<ul>${results}</ul>
   <details><summary>Run receipt</summary><pre>${escape(JSON.stringify({invocationId:run.invocationId,manifestSha256:run.manifestSha256,resultsSha256:run.resultsSha256},null,2))}</pre></details></article>`;
 }).join('');
 const action=step<last?`<a class="action" href="${url(step+1)}">Reveal next recorded step →</a>`:
  `<section><div class="eyebrow">Investigation decision</div><h2>Review boundary discrepancy</h2>
   <p>${escape(row.outcome.localized.join(', '))}</p><p>Declared cost ${escape(row.outcome.spent)} · ${escape(row.outcome.termination)}</p>
   <p>${escape(row.outcome.scope)}</p></section><a class="action" href="${url(0)}">Restart replay</a>`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Countertrace · dbt evidence replay</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}main,header,footer{max-width:960px;margin:auto;padding:20px}header{display:flex;justify-content:space-between;border-bottom:1px solid #304858;font-weight:750}a,.eyebrow,.pass{color:#85dec9}nav{display:flex;gap:12px;flex-wrap:wrap}a[aria-current]{font-weight:800;text-decoration-thickness:3px}.eyebrow{font-size:.75rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase}h1,h2,h3{line-height:1.15;letter-spacing:-.04em}h1{font-size:clamp(2.3rem,5vw,4rem);margin:10px 0}p,footer{color:#b7c9da}article,section{border:1px solid #304858;border-radius:14px;padding:18px;margin:14px 0;background:#15232e}section{background:linear-gradient(145deg,#193b3a,#15232e)}code,pre{overflow-wrap:anywhere;white-space:pre-wrap}.fail{color:#ffbd80}.action{display:inline-block;background:#67d9c0;color:#102522;padding:12px 18px;border-radius:10px;font-weight:750;text-decoration:none}:focus-visible{outline:3px solid #ffbd80;outline-offset:3px}summary{cursor:pointer}</style></head>
 <body><header><span>Countertrace</span><a href="/">Workspace</a></header><main><div class="eyebrow">Recorded dbt / SQLite evidence</div>
 <h1>Follow the investigation.</h1><p>Replay of actual local dbt test invocations on a synthetic project. Steps reveal saved receipts; they do not execute a new dbt run.</p>
 <nav aria-label="Recorded scenarios">${nav}</nav><p>Follow-ups revealed ${step} of ${last}</p>${history}${action}</main>
 <footer>Evidence SHA-256 <code>${fingerprint}</code> · Local receipts are unauthenticated.</footer></body></html>`;
}
