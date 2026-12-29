import {writeFile} from 'node:fs/promises';
import {contracts,expected} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';

// Separate generated challenge suite. Labels describe injected faults, including
// a deliberately unobservable fault outside all sampled inputs.
let seed=82931;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const close=(a,b)=>Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(a),Math.abs(b));
const rows=[];
for(const [name,c] of Object.entries(contracts))for(let i=0;i<12;i++){
 const delta=1+random()*8, factor=.72+random()*.15;
 const variants=[
  ['correct',false,()=>x=>expected(c,x)],
  ['offset',true,()=>x=>expected(c,x)+delta],
  ['scale',true,()=>x=>c.a*factor*x+c.b],
  ['rounding',true,()=>x=>expected(c,Math.round(x))],
  ['quadratic',true,()=>x=>expected(c,x)+delta*x*x/1000],
  ['threshold',true,()=>x=>expected(c,x)+(x>35?delta:0)],
  ['unstable',true,()=>{let n=0;return x=>expected(c,x)+(n++%2?delta:0)}],
  ['hidden outside range',true,()=>x=>expected(c,x)+(x>1000?delta:0)]
 ];
 for(const [fault,faulty,make] of variants){
  const result=runDiagnosticAgent(c,make());
  const detected=result.agent.state==='review'||result.agent.state==='abstain';
  const baselineTool=make();let baselineQueries=0;
  const baseline=x=>{baselineQueries++;return baselineTool(x)};
  const first=baseline(c.probes[0]), repeated=baseline(c.probes[0]);
  let baselineDetected=!close(first,repeated);
  for(const x of c.holdout)if(!close(baseline(x),expected(c,x)))baselineDetected=true;
  rows.push({name,fault,faulty,detected,state:result.agent.state,queries:result.agent.queries,
    baselineDetected,baselineQueries});
 }
}
function summarize(key,queryKey){
 return {truePositive:rows.filter(r=>r.faulty&&r[key]).length,
  falseNegative:rows.filter(r=>r.faulty&&!r[key]).length,
  falsePositive:rows.filter(r=>!r.faulty&&r[key]).length,
  trueNegative:rows.filter(r=>!r.faulty&&!r[key]).length,
  queries:rows.reduce((s,r)=>s+r[queryKey],0)};
}
const result={scope:'Synthetic generated faults only. Detection includes abstention. Hidden faults outside the sampled range are intentionally missed. No production validation.',
 seed:82931,cases:rows.length,agent:summarize('detected','queries'),
 contractBaseline:summarize('baselineDetected','baselineQueries'),
 byFault:Object.fromEntries([...new Set(rows.map(r=>r.fault))].map(f=>[f,{
  cases:rows.filter(r=>r.fault===f).length,
  agentDetected:rows.filter(r=>r.fault===f&&r.detected).length,
  baselineDetected:rows.filter(r=>r.fault===f&&r.baselineDetected).length
 }]))};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
