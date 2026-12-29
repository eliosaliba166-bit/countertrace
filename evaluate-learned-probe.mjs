import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {learnedDbtProbe} from './dbt-learned-probe.mjs';
import {robustDbtProbe,failLikelihood,probeInformation} from './dbt-robust-probe.mjs';
import {contextDbt} from './dbt-context.mjs';
import {candidateFeatures,featureNames} from './dbt-learned-rank.mjs';
const clamp=p=>Math.max(1e-15,Math.min(1-1e-15,p));
export async function runLearnedProbeStudy(){
 const model=JSON.parse(await readFile(new URL('./DBT-RANK-MODEL-V2.json',import.meta.url),'utf8'));
 if(JSON.stringify(model.features)!==JSON.stringify(featureNames))throw Error('Model feature mismatch');
 let seed=904117;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;};
 const groups=[];
 for(const [name,scenario] of [
  ['low noise',{propagation:.9,noise:.05}],['moderate noise',{propagation:.45,noise:.2}],
  ['high noise',{propagation:.3,noise:.35}]
 ]){
  const g={name,scenario,cases:0,learnedQueries:0,robustQueries:0,sameQuery:0,
   learnedBits:0,robustBits:0,oracleBits:0,learnedPriorLoss:0,heuristicPriorLoss:0};
  const deltas=[];
  for(let trial=0;trial<400;trial++){
   const ids=['model.a','model.b','model.c','model.d'],nodes=Object.fromEntries(ids.map(id=>[id,{resource_type:'model'}]));
   nodes['test.common']={resource_type:'test',depends_on:{nodes:ids}};
   const root=Math.floor(random()*4),observed=[],options=new Map();
   const results=[{unique_id:'test.common',status:'fail'}];
   for(let j=0;j<11;j++){
    const mask=1+Math.floor(random()*14),deps=ids.filter((_,i)=>mask&(1<<i)),id='test.t'+j;
    nodes[id]={resource_type:'test',depends_on:{nodes:deps}};
    const ds=ids.map(x=>deps.includes(x)?1:undefined);
    if(j<4){
     const fail=random()<failLikelihood(ds[root],scenario);
     results.push({unique_id:id,status:fail?'fail':'pass'});observed.push({ds,fail});
    }else options.set(id,ds);
   }
   const meta={invocation_id:'learned-probe-study'},manifest={metadata:meta,nodes},run={metadata:meta,results};
   const context=contextDbt(manifest,run,{usePassEvidence:true});
   const learned=learnedDbtProbe(manifest,run).recommendation,robust=robustDbtProbe(manifest,run).recommendation;
   const likelihood=ids.map((_,i)=>observed.reduce((p,o)=>{
    const q=failLikelihood(o.ds[i],scenario);return p*(o.fail?q:1-q);
   },1));
   const total=likelihood.reduce((a,b)=>a+b,0),truth=likelihood.map(x=>x/total);
   const gain=choice=>choice&&options.has(choice.test)?probeInformation(truth,options.get(choice.test),scenario):0;
   const lb=gain(learned),rb=gain(robust);
   const oracle=Math.max(...[...options.values()].map(ds=>probeInformation(truth,ds,scenario)));
   const softmax=xs=>{const max=Math.max(...xs),w=xs.map(x=>Math.exp(x-max)),sum=w.reduce((a,b)=>a+b,0);return w.map(x=>x/sum);};
   const lp=softmax(context.context.map(c=>candidateFeatures(c).reduce((s,x,i)=>s+x*model.weights[i],0)));
   const hp=softmax(context.context.map(c=>c.score/2));
   const pos=context.context.findIndex(c=>c.node===ids[root]);
   if(pos<0||context.contextTruncated)throw Error('Unexpected study coverage');
   g.cases++;g.learnedQueries+=Number(!!learned);g.robustQueries+=Number(!!robust);
   g.sameQuery+=Number(learned?.test===robust?.test);
   g.learnedBits+=lb;g.robustBits+=rb;g.oracleBits+=oracle;
   g.learnedPriorLoss-=Math.log(clamp(lp[pos]));g.heuristicPriorLoss-=Math.log(clamp(hp[pos]));
   deltas.push(lb-rb);
  }
  for(const k of ['learnedBits','robustBits','oracleBits','learnedPriorLoss','heuristicPriorLoss'])g[k]/=g.cases;
  const mean=deltas.reduce((a,b)=>a+b,0)/deltas.length;
  const se=Math.sqrt(deltas.reduce((s,x)=>s+(x-mean)**2,0)/(deltas.length-1)/deltas.length);
  g.pairedBitsDifference={mean,approx95Interval:[mean-1.96*se,mean+1.96*se]};
  groups.push(g);
 }
 return {scope:'Frozen V2 model versus robust heuristic on synthetic four-root graphs. Expected information gain uses the known generating likelihood and posterior, conditional on observed tests. All roots are covered; unmodeled causes and real incidents are excluded. Higher bits and lower prior loss are better.',
  seed:904117,groups};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await runLearnedProbeStudy(),file=new URL('./DBT-LEARNED-PROBE-STUDY.json',import.meta.url);
 if(process.argv.includes('--save'))await writeFile(file,JSON.stringify(report,null,2)+'\n');
 else if(JSON.stringify(report)!==JSON.stringify(JSON.parse(await readFile(file,'utf8'))))throw Error('Study differs');
 console.log(JSON.stringify(report,null,2));
}
