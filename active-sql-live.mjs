import {diagnoseCents,predictCents} from './active-sql-diagnosis.mjs';
import {withJaffleScenario} from './jaffle-active-sql.mjs';
const allowed=['gate_1500_2','round_dollar','unknown_validation','unknown_holdout'];
export function runLiveStep(name,step=0,challenge=false){
 if(!allowed.includes(name)||!Number.isInteger(step)||step<0||step>5||typeof challenge!=='boolean')
  throw Error('Invalid live example');
 return withJaffleScenario(name,query=>{
  const trace=[];const pause=Symbol('next');let next=null;
  try{
   const result=diagnoseCents((input,phase)=>{
    if(trace.length===step){next={input,phase};throw pause;}
    const output=query(input);trace.push({input,output,phase});return output;
   });
   if(challenge&&result.state==='candidate'){
    const input=1234,observed=query(input),expected=predictCents(result.candidate,input);
    const check={input,observed,expected,matched:observed===expected,testedCandidate:result.candidate};
    return {state:check.matched?'candidate':'abstain',candidate:check.matched?result.candidate:null,
     reason:check.matched?'Additional sample matches.':'Additional challenge rejected the candidate.',
     trace,next:null,challenge:check};
   }
   return {state:result.state,candidate:result.candidate??null,reason:result.reason,trace,next:null};
  }catch(error){
   if(error!==pause)throw error;
   return {state:'request',trace,next};
  }
 });
}
export function liveSqlPage(name='gate_1500_2',step=0,challenge=false){
 const r=runLiveStep(name,step,challenge);
 const nav=allowed.map(id=>`<a href="/active-sql-live?case=${id}&amp;step=0">${id}</a>`).join(' ');
 const trace=r.trace.map(t=>`<li>${t.phase} · ${t.input} → ${t.output} cents</li>`).join('');
 const next=r.next?`<p>Next ${r.next.phase} input · ${r.next.input} cents</p>
  <a class="action" href="/active-sql-live?case=${name}&amp;step=${step+1}">Run next local probe →</a>`:
  `<p>${r.reason}</p><p>Candidate · ${r.candidate??'None'}</p>
   ${r.challenge?`<p>Additional challenge · input ${r.challenge.input} · expected ${r.challenge.expected} · observed ${r.challenge.observed}</p>`:
   r.state==='candidate'?`<a class="action" href="/active-sql-live?case=${name}&amp;step=${step}&amp;challenge=1">Run additional challenge →</a>`:''}`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Live investigation</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#eaf2fc;font:16px/1.55 system-ui,sans-serif}
 main{max-width:850px;margin:auto;padding:30px 18px 55px}a{color:#87dfd1}header{border-bottom:1px solid #34495d;padding-bottom:20px}
 .eyebrow{letter-spacing:.12em;text-transform:uppercase;color:#75dcc7;font-size:.75rem;font-weight:750}
 h1,h2{line-height:1.2;letter-spacing:-.035em}h1{font-size:clamp(2rem,5vw,3.5rem);margin:10px 0}
 section{background:#142334;border:1px solid #34495d;border-radius:16px;padding:20px;margin-top:16px}
 nav{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}nav a,.action{border:1px solid #426276;border-radius:22px;padding:8px 12px;text-decoration:none}
 .action{display:inline-block;background:#21433f}p{color:#b8c9db}:focus-visible{outline:3px solid #ffd29b;outline-offset:3px}
 </style></head><body><main><header><div class="eyebrow">Countertrace / Local SQL investigation</div>
 <h1>Probe the transformation</h1><p>Each step executes a pinned Jaffle staging query with a fixed local mutation in SQLite. Up to three selection probes and two validation probes.</p>
 <a href="/active-sql-review">Study results</a></header><nav aria-label="Reset with another scenario">${nav}</nav>
 <section><div class="eyebrow">Investigation state</div><h2>${r.state}</h2>${next}</section>
 <section><h2>Observed probes</h2>${trace?'<ol>'+trace+'</ol>':'<p>No probes observed yet.</p>'}</section>
 <p>Scenarios are controlled examples. Matching sampled outputs cannot prove behavior at untested inputs.</p></main></body></html>`;
}
