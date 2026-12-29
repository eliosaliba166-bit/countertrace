import {withJaffleScenario} from './jaffle-active-sql.mjs';
import {declaredJaffleHypotheses,jaffleCases} from './jaffle-declared-workflow.mjs';
import {planDeclaredProbes,predictDeclared} from './declared-probe-planner.mjs';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// These are independent policy implementations, authored locally. All policies
// see the same catalog and initial observation. No external benchmark is implied.
export const catalog=[0,1,49,50,99,100,499,500,999,1000,1234,1499,1500,1501,1777,1999,2000,2345,2500,2999,3000];
const boundaryOrder=[1,3000,1499,1500,1501,2999,99,100,499,500,999,1000,1999,2000,2500,1234,1777,2345,49,50];
function rng(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export function comparePolicy(observe,policy,seed=1){
 const random=rng(seed),spec={domain:[0,3000],budget:3,probes:catalog,
  hypotheses:declaredJaffleHypotheses,observations:[{input:0,output:observe(0)}]};
 let calls=0,validationCalls=0,ids=[];
 function compatible(){return spec.hypotheses.filter(h=>spec.observations.every(o=>predictDeclared(h,o.input)===o.output));}
 for(let i=0;i<3;i++){
  ids=compatible();if(ids.length<=1)break;
  const used=new Set(spec.observations.map(o=>o.input)),available=catalog.filter(x=>!used.has(x));
  if(!available.length)break;
  let input;
  if(policy==='adaptive'){spec.budget=3-i;input=planDeclaredProbes(spec).next;}
  else if(policy==='random')input=available[Math.floor(random()*available.length)];
  else if(policy==='boundary')input=boundaryOrder.find(x=>available.includes(x));
  // Bisect the ordered input catalog. Arbitrary transforms need not be monotone.
  else if(policy==='bisect'){input=available[Math.floor((available.length-1)/2)];}
  else throw Error('Unknown policy');
  if(input==null||used.has(input))break;
  spec.observations.push({input,output:observe(input)});calls++;
 }
 ids=compatible();let candidate=ids.length===1?ids[0]:null;
 if(candidate){
  const used=new Set(spec.observations.map(o=>o.input));
  for(const input of catalog.filter(x=>!used.has(x)).slice(0,2)){
   const output=observe(input);validationCalls++;
   if(predictDeclared(candidate,input)!==output){candidate=null;break;}
  }
 }
 return {candidate:candidate?.id??null,calls,validationCalls};
}
export function runComparison(){
 const rows=[];
 for(const id of jaffleCases)withJaffleScenario(id,observe=>{
  for(const policy of ['adaptive','random','boundary','bisect']){
   const seeds=policy==='random'?Array.from({length:100},(_,i)=>i+1):[1];
   for(const seed of seeds)rows.push({id,policy,seed,...comparePolicy(observe,policy,seed)});
  }
 });
 const metrics=Object.fromEntries(['adaptive','random','boundary','bisect'].map(policy=>{
  const r=rows.filter(x=>x.policy===policy),known=r.filter(x=>declaredJaffleHypotheses.some(h=>h.id===x.id));
  return [policy,{runs:r.length,knownCorrect:known.filter(x=>x.candidate===x.id).length,
   knownRuns:known.length,wrongCandidates:r.filter(x=>x.candidate!==null&&x.candidate!==x.id).length,
   selectionCalls:r.reduce((s,x)=>s+x.calls,0),validationCalls:r.reduce((s,x)=>s+x.validationCalls,0)}];
 }));
 const sources={};
 for(const n of ['compare-external-style-probes.mjs','jaffle-active-sql.mjs','jaffle-declared-workflow.mjs','declared-probe-planner.mjs'])
  sources[n]=createHash('sha256').update(readFileSync(new URL(n,import.meta.url))).digest('hex');
 return {scope:'Fixed local Jaffle mutations, shared catalog and maximum three selection plus two validation calls. Random uses 100 deterministic seeds per case; repeated cases are not independent incidents. Bisection splits catalog positions and has no monotonicity guarantee. Boundary order uses declared breakpoints. No external validation.',sources,metrics,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=runComparison(),url=new URL('EXTERNAL-STYLE-PROBE-BASELINES.json',import.meta.url);
 if(process.argv.includes('--write'))writeFileSync(url,JSON.stringify(report,null,2)+'\n');
 if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(readFileSync(url,'utf8')))!==JSON.stringify(report))throw Error('Baseline receipt differs');
 console.log(JSON.stringify(report.metrics));
}
