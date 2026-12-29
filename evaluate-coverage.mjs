import {contracts,expected,diagnose} from './core.mjs';
import {coverageProbeInputs,freshProbeInputs,runDiagnosticAgent} from './agent.mjs';
import {writeFile} from 'node:fs/promises';
let state=412730;
const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
function gaps(points){return points.slice(1).map((r,i)=>[points[i],r]);}
function sorted(points){return [...new Set(points)].sort((a,b)=>a-b);}
function largest(points){return Math.max(...gaps(sorted(points)).map(([a,b])=>b-a));}
const groups=[];
for(const placement of ['uniform','largest initial gap'])for(const width of [.002,.01,.03,.1,.25]){
 const group={placement,width,cases:0,baseline:0,coverage:0,stratified:0,fixed:0,
  additional:{coverage:0,stratified:0,fixed:0},meanMaxGapFraction:{coverage:0,stratified:0,fixed:0}};
 for(const c of Object.values(contracts))for(let i=0;i<300;i++){
  const seen=new Set(),lo=c.probes[0],hi=c.probes.at(-1),span=hi-lo;
  diagnose(c,x=>{seen.add(x);return expected(c,x)});
  const seed=Math.floor(random()*2**32);
  const initial=sorted([lo,hi,...seen]);
  let start;
  if(placement==='uniform')start=lo+random()*span*(1-width);
  else{
   const [a,b]=gaps(initial).sort((u,v)=>(v[1]-v[0])-(u[1]-u[0]))[0];
   start=a+random()*Math.max(0,b-a-width*span);
  }
  const end=start+width*span,fn=x=>expected(c,x)+(x>=start&&x<=end?7:0);
  const baseline=diagnose(c,fn).status!=='Contract matches sampled behavior';
  const extras={coverage:coverageProbeInputs(c,seen,6,seed),stratified:freshProbeInputs(c,seed),
   fixed:Array.from({length:6},(_,j)=>lo+span*(j+.5)/6)};
  group.cases++;group.baseline+=Number(baseline);
  for(const [name,points] of Object.entries(extras)){
   const detected=baseline||points.some(x=>x>=start&&x<=end);
   group[name]+=Number(detected);group.additional[name]+=Number(detected&&!baseline);
   group.meanMaxGapFraction[name]+=largest([...initial,...points])/span;
  }
  // Verify the production agent agrees on the same fault and seed.
  const actual=runDiagnosticAgent(c,fn,{verificationSeed:seed});
  if((actual.agent.state!=='complete')!==(baseline||extras.coverage.some(x=>x>=start&&x<=end)))
   throw Error('Coverage replay disagrees with agent');
 }
 for(const name of Object.keys(group.meanMaxGapFraction))group.meanMaxGapFraction[name]/=group.cases;
 groups.push(group);
}
const result={scope:'Synthetic interval faults. All methods receive the same initial sample and six extra probes. Coverage uses seeded jitter. Largest-gap placement is a targeted challenge, not a population estimate.',seed:412730,groups};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./COVERAGE-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
