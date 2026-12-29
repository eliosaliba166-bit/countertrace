import {withJaffleScenario} from './jaffle-active-sql.mjs';
import {planDeclaredProbes,predictDeclared} from './declared-probe-planner.mjs';
import {readFileSync} from 'node:fs';
const sourceSql=readFileSync(new URL('./vendor/jaffle-shop/models-staging-stg_payments.sql',import.meta.url),'utf8');
const segment=(from=0,multiplier=1,divisor=1,offset=0,rounding='trunc')=>({from,multiplier,divisor,offset,rounding});
export const declaredJaffleHypotheses=[
 {id:'identity',segments:[segment()]},
 {id:'tenfold',segments:[segment(0,10)]},
 {id:'hundredth',segments:[segment(0,100,10000,0,'float-nearest-away')]},
 {id:'tenth',segments:[segment(0,100,1000,0,'float-nearest-away')]},
 {id:'plus100',segments:[segment(0,1,1,100)]},
 {id:'minus100',segments:[segment(0,1,1,-100)]},
 {id:'double',segments:[segment(0,2)]},
 {id:'zero',segments:[segment(0,0)]},
 {id:'threshold',segments:[segment(0,0),segment(1500)]},
 {id:'gate_1500_2',segments:[segment(0),segment(1500,2)]}
];
export const jaffleCases=['identity','tenfold','hundredth','tenth','plus100','minus100','double','zero',
 'threshold','gate_1500_2','unknown_validation','unknown_holdout','unknown_offset'];
const labels={identity:'Unchanged',tenfold:'Unit scale',hundredth:'Small scale',tenth:'Decimal scale',
 plus100:'Positive offset',minus100:'Negative offset',double:'Doubled',zero:'Zeroed',
 threshold:'Threshold',gate_1500_2:'Conditional scaling',unknown_validation:'Validation exception',
 unknown_holdout:'Hidden exception',unknown_offset:'Unlisted offset'};
const probes=[0,1,49,50,99,100,499,500,999,1000,1234,1499,1500,1777,1999,2000,2345,2500,2999,3000];

// Every observation is a query against a fixed local mutation of pinned SQL.
// The scenario name is never passed to the planner.
export function runDeclaredJaffleStep(name='gate_1500_2',step=0,challenge=false,audit=false){
 if(!jaffleCases.includes(name)||!Number.isInteger(step)||step<0||step>6||
  typeof challenge!=='boolean'||typeof audit!=='boolean')
  throw Error('Invalid canary options');
 return withJaffleScenario(name,observe=>{
  const hypotheses=declaredJaffleHypotheses;
  const spec={domain:[0,3000],budget:3,probes,hypotheses,observations:[]};
  const trace=[];let followups=0;
  function sample(input,phase){
   if(followups>=step)return {state:'request',next:{input,phase},trace};
   const output=observe(input);followups++;trace.push({input,output,phase});
   spec.observations.push({input,output});return null;
  }
  const initial=observe(0);trace.push({input:0,output:initial,phase:'baseline'});
  spec.observations.push({input:0,output:initial});
  let selected=0,result;
  while(true){
   spec.budget=Math.max(1,3-selected);
   result=planDeclaredProbes(spec);
   if(result.state!=='probe'||selected===3)break;
   const pause=sample(result.next,'selection');if(pause)return pause;selected++;
  }
  if(result.state!=='candidate')return {state:result.state,reason:result.reason,candidate:null,trace,next:null};
  const candidate=result.compatible[0],hypothesis=hypotheses.find(h=>h.id===candidate);
  for(const input of result.validationInputs){
   const pause=sample(input,'validation');if(pause)return pause;
   if(predictDeclared(hypothesis,input)!==trace.at(-1).output)
    return {state:'abstain',reason:'Validation rejected the candidate',candidate:null,trace,next:null};
  }
  let extra=null;
  if(challenge){
   const input=[1234,1777,2345,2718,42,2998].find(x=>!spec.observations.some(o=>o.input===x));
   if(input!==undefined){
    const pause=sample(input,'challenge');if(pause)return pause;
    extra={input,expected:predictDeclared(hypothesis,input),observed:trace.at(-1).output};
    if(extra.expected!==extra.observed)return {state:'abstain',reason:'Additional challenge rejected the candidate',
     candidate:null,trace,next:null,challenge:extra};
   }
  }
  let auditResult=null;
  if(audit){
   auditResult={domain:[0,3000],checked:0,queriedInputs:0,sqlStatements:0,counterexample:null};
   for(let lo=0;lo<=3000;lo+=128){
    const hi=Math.min(3000,lo+127),outputs=observe.batch(lo,hi);
    auditResult.sqlStatements++;auditResult.queriedInputs+=outputs.length;
    for(const [index,observed] of outputs.entries()){
     const input=lo+index,expected=predictDeclared(hypothesis,input);
     auditResult.checked++;
     if(observed!==expected){
      auditResult.counterexample={input,expected,observed};
      return {state:'abstain',reason:'Exhaustive local audit found a counterexample',candidate:null,
       trace,next:null,challenge:extra,audit:auditResult};
     }
    }
   }
  }
  return {state:'candidate',reason:auditResult?'Matches every integer input in this local domain. Other contexts can differ.':
   'Matches the sampled SQL outputs. Untested behavior can still differ.',
   candidate,trace,next:null,challenge:extra,audit:auditResult};
 });
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function declaredJafflePage(params=new URLSearchParams()){
 const name=params.get('case')??'unknown_holdout',step=Number(params.get('step')??0),
  challenge=params.get('challenge')==='1',audit=params.get('audit')==='1';
 if([...params.keys()].some(k=>!['case','step','challenge','audit'].includes(k))||
  new Set(params.keys()).size!==[...params.keys()].length||
  (params.has('challenge')&&!['0','1'].includes(params.get('challenge')))||
  (params.has('audit')&&!['0','1'].includes(params.get('audit'))))throw Error('Invalid options');
 const r=runDeclaredJaffleStep(name,step,challenge,audit);
 const url=(s,c=false,a=false)=>'/jaffle-canary?case='+name+'&amp;step='+s+(c?'&amp;challenge=1':'')+(a?'&amp;audit=1':'');
 const primary=['gate_1500_2','identity','unknown_holdout','unknown_validation'];
 const link=id=>`<a ${id===name?'aria-current="page"':''} href="/jaffle-canary?case=${id}">${esc(labels[id])}</a>`;
 const nav=primary.map(link).join(''),more=jaffleCases.filter(id=>!primary.includes(id)).map(link).join('');
 const trace=r.trace.map(t=>`<li><small>${esc(t.phase)}</small><b>${t.input} → ${t.output}</b><span> cents</span></li>`).join('');
 const action=r.next?`<p>Next ${esc(r.next.phase)} input</p><div class="value">${r.next.input}</div>
  <a class="action" href="${url(step+1,challenge)}">Run next SQL probe →</a>`:
  `<p>${esc(r.reason)}</p><div class="value">${esc(r.candidate??'No candidate')}</div>
  ${r.challenge?`<p>Challenge input ${r.challenge.input} · expected ${r.challenge.expected} · observed ${r.challenge.observed}</p>`:''}
  ${r.audit?`<p>Domain audit · ${r.audit.checked} / 3001 inputs checked · ${r.audit.sqlStatements} SQL statements</p>
   ${r.audit.counterexample?`<p>Counterexample · input ${r.audit.counterexample.input} · expected ${r.audit.counterexample.expected} · observed ${r.audit.counterexample.observed}</p>`:''}`:''}
  ${r.state==='candidate'&&!r.audit?`<a class="action" href="${url(6,challenge,true)}">Audit all 3,001 inputs →</a>`:''}
  ${r.state==='candidate'&&!challenge?`<a class="action" href="${url(6,true)}">Run additional challenge →</a>`:''}`;
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · SQL canary</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1050px;margin:auto;padding:24px}header{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #34505e;padding:10px 0 16px;color:#85dec9;font-weight:750}
 a{color:#85dec9}h1{font-size:clamp(2.3rem,5vw,4rem);line-height:1.05;letter-spacing:-.055em;margin:22px 0 10px}
 p,small{color:#b7c9da}.tag{color:#85dec9;font-weight:750;font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;margin-top:22px}
 nav{display:flex;gap:6px;flex-wrap:wrap;margin:16px 0}nav a,.action{border:1px solid #41635f;border-radius:20px;padding:5px 11px;text-decoration:none;font-size:.85rem}
 nav a[aria-current]{background:#21433f;color:#b0f4df;border-color:#85dec9}nav details{width:100%;margin:0}
 nav details .more{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
 .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}section{background:#15232e;border:1px solid #34505e;border-radius:16px;padding:20px;min-width:0}
 .result{background:linear-gradient(145deg,#193b3a,#15232e 75%)}.value{font-size:clamp(1.6rem,4vw,2.6rem);color:#85dec9;font-weight:750;overflow-wrap:anywhere}
 .action{display:inline-block;background:#21433f;font-weight:700;font-size:1rem;margin-top:12px;padding:9px 15px}
 details{margin-top:16px;border-top:1px solid #34505e;padding-top:12px}summary{cursor:pointer;color:#85dec9}
 pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#0d1822;padding:12px;border-radius:8px;font-size:.8rem}
 ol{padding-left:22px}li{padding:8px 0;border-bottom:1px solid #34505e}li small{display:block}li b{color:#85dec9}
 :focus-visible{outline:3px solid #ffbd80;outline-offset:3px}@media(max-width:700px){main{padding:14px}.grid{grid-template-columns:1fr}}
 </style></head><body><main><header><span>Countertrace · SQL canary</span><a href="/">Showcase</a></header>
 <div class="tag">Pinned Jaffle staging SQL</div><h1>Test a transformation</h1>
 <p>Each step runs a fixed local SQL mutation in SQLite. The planner sees only input and output values.</p>
 <nav aria-label="Choose a controlled scenario">${nav}<details><summary>More scenarios</summary><div class="more">${more}</div></details></nav><div class="grid">
 <section class="result"><div class="tag">${esc(labels[name])}</div><h2>${r.next?'Next probe':r.state==='candidate'?'Candidate match':'Insufficient evidence'}</h2>${action}</section>
 <section><h2>Observed outputs</h2><ol>${trace}</ol></section></div>
 <p>Amounts are integer cents. A matching candidate does not establish root cause. Scenarios are controlled examples.</p>
 <details><summary>Inspect pinned source SQL</summary><p>Each scenario applies a fixed local expression mutation before SQLite execution. The output wrapper rounds dollars to cents.</p>
 <pre>${esc(sourceSql)}</pre></details>
 </main></body></html>`;
}

