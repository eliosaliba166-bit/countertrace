import {contracts,expected,diagnose} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';
import {writeFile} from 'node:fs/promises';
let seed=125732;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const groups=[];
for(const width of [.002,.01,.03,.1,.25]){
 const count={width,cases:0,baselineDetected:0,freshDetected:0,fixedExtraDetected:0,
  freshNewDetections:0,fixedExtraNewDetections:0,freshCalls:0,fixedExtraCalls:0};
 for(const c of Object.values(contracts))for(let i=0;i<200;i++){
  const lo=c.probes[0],hi=c.probes.at(-1),span=hi-lo;
  const start=lo+random()*span*(1-width),end=start+width*span;
  const fn=x=>expected(c,x)+(x>=start&&x<=end?7:0);
  const baseline=diagnose(c,fn),baseDetected=baseline.status!=='Contract matches sampled behavior';
  const agent=runDiagnosticAgent(c,fn,{verificationSeed:Math.floor(random()*2**32),verificationStrategy:'stratified'});
  let fixedDetected=baseDetected,extra=0;
  if(!baseDetected)for(let j=0;j<6;j++){
   const x=lo+span*(j+.5)/6;
   if(c.probes.includes(x)||c.holdout.includes(x))continue;
   extra++;if(Math.abs(fn(x)-expected(c,x))>1e-6)fixedDetected=true;
  }
  const freshDetected=agent.agent.state!=='complete';
  count.cases++;count.baselineDetected+=Number(baseDetected);
  count.freshDetected+=Number(freshDetected);count.fixedExtraDetected+=Number(fixedDetected);
  count.freshNewDetections+=Number(freshDetected&&!baseDetected);
  count.fixedExtraNewDetections+=Number(fixedDetected&&!baseDetected);
  count.freshCalls+=agent.agent.queries;count.fixedExtraCalls+=baseline.uniqueQueries+extra+1;
 }
 groups.push(count);
}
const clean=Object.values(contracts).map(c=>runDiagnosticAgent(c,x=>expected(c,x)).agent.state);
const result={scope:'Synthetic deterministic interval faults, uniformly positioned within the declared range. Fixed extra probes use equal strata. Counts include abstention as detection. The baseline and fresh agent differ in preflight and repair routing. No production outcomes are measured.',
 seed:125732,groups,cleanStates:clean};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./FRESH-CONTRACT-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
