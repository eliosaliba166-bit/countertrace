import {contracts,expected,diagnose} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';
import {writeFile} from 'node:fs/promises';
let state=729213;
const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
const classify=()=>({state:'abstain',label:null}),groups=[];
for(const placement of ['uniform','largest initial gap'])for(const width of [.002,.01,.05,.2]){
 const c=contracts.temperature,lo=c.probes[0],hi=c.probes.at(-1),span=hi-lo,seen=new Set();
 diagnose(c,x=>{seen.add(x);return .9*expected(c,x)});
 const points=[...new Set([lo,hi,...seen])].sort((a,b)=>a-b);
 const gaps=points.slice(1).map((b,i)=>[points[i],b]).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));
 const n={placement,width,cases:0,baselineProposals:0,coverageReviews:0,stratifiedReviews:0,
  coverageQueries:0,stratifiedQueries:0,coverageVetoes:0,stratifiedVetoes:0};
 for(let i=0;i<500;i++){
  const [a,b]=placement==='uniform'?[lo,hi]:gaps[0];
  const start=a+random()*Math.max(0,b-a-width*span),end=start+width*span;
  const fn=x=>.9*expected(c,x)+(x>=start&&x<=end?10:0),seed=Math.floor(random()*4294967296);
  const base=diagnose(c,fn),coverage=runDiagnosticAgent(c,fn,{classify,verificationSeed:seed,maxQueries:30}),
   stratified=runDiagnosticAgent(c,fn,{classify,verificationSeed:seed,maxQueries:30,verificationStrategy:'stratified'});
  n.cases++;n.baselineProposals+=Number(base.repairAvailable);
  n.coverageReviews+=Number(coverage.agent.state==='review');n.stratifiedReviews+=Number(stratified.agent.state==='review');
  n.coverageVetoes+=Number(!!base.repairAvailable&&coverage.agent.state!=='review');
  n.stratifiedVetoes+=Number(!!base.repairAvailable&&stratified.agent.state!=='review');
  n.coverageQueries+=coverage.agent.queries;n.stratifiedQueries+=stratified.agent.queries;
 }
 groups.push(n);
}
const report={scope:'Synthetic affine faults with a localized nonlinear perturbation. Review means a candidate survived sampled checks. Both strategies use at most six fresh probes. Model classification is disabled to isolate placement. Largest-gap placement is a targeted stress test.',seed:729213,groups};
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./REPAIR-COVERAGE-EVALUATION.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
