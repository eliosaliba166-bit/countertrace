import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {learnedDbtProbe,costAwareHeuristicProbe} from './dbt-learned-probe.mjs';
import {guardedLearnedDbtProbe} from './dbt-open-set-guard.mjs';
import {failLikelihood} from './dbt-robust-probe.mjs';
const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;};
function posterior(observed,distances,scenario,ids){
 const logs=ids.map((_,i)=>observed.reduce((s,r)=>{
  const p=failLikelihood(distances.get(r.unique_id)?.[i],scenario);
  return s+Math.log(r.status==='fail'?p:1-p);
 },0));
 const max=Math.max(...logs),w=logs.map(x=>Math.exp(x-max)),sum=w.reduce((a,b)=>a+b,0);
 return w.map(x=>x/sum);
}
export function sequentialStudy({cases=150,seed=182761}={}){
 if(!Number.isInteger(cases)||cases<1||cases>1000)throw Error('Invalid case count');
 const random=rng(seed),groups=[];
 for(const [name,scenario] of [['low noise',{propagation:.9,noise:.05}],
  ['moderate noise',{propagation:.45,noise:.2}],['high noise',{propagation:.3,noise:.35}]]){
  const methods=['learned','heuristic','guarded'],totals=Object.fromEntries(methods.map(m=>[m,{calls:0,correct:0,logLoss:0,withheld:0}]));
  const paired=[];
  for(let trial=0;trial<cases;trial++){
   const ids=['model.a','model.b','model.c','model.d'],root=Math.floor(random()*4);
   const nodes=Object.fromEntries(ids.map(id=>[id,{resource_type:'model'}]));
   nodes['test.common']={resource_type:'test',depends_on:{nodes:ids}};
   const distances=new Map([['test.common',[1,1,1,1]]]),outcomes=new Map([['test.common','fail']]);
   const initial=[{unique_id:'test.common',status:'fail'}];
   for(let j=0;j<11;j++){
    const mask=1+Math.floor(random()*14),deps=ids.filter((_,i)=>mask&(1<<i)),id='test.t'+j;
    nodes[id]={resource_type:'test',depends_on:{nodes:deps}};
    const ds=ids.map(x=>deps.includes(x)?1:undefined);distances.set(id,ds);
    const status=random()<failLikelihood(ds[root],scenario)?'fail':'pass';outcomes.set(id,status);
    if(j<4)initial.push({unique_id:id,status});
   }
   const meta={invocation_id:'sequential-simulation'},manifest={metadata:meta,nodes},scores={};
   for(const method of methods){
    const observed=structuredClone(initial);let calls=0,withheld=false;
    while(calls<2){
     const run={metadata:meta,results:observed};
     const proposal=method==='learned'?learnedDbtProbe(manifest,run):
      method==='heuristic'?costAwareHeuristicProbe(manifest,run):guardedLearnedDbtProbe(manifest,run);
     const id=proposal.recommendation?.test;
     if(!id){withheld=true;break;}
     if(!outcomes.has(id)||observed.some(r=>r.unique_id===id))throw Error('Invalid proposed test');
     observed.push({unique_id:id,status:outcomes.get(id)});calls++;
    }
    const p=posterior(observed,distances,scenario,ids);
    const correct=Number(p.indexOf(Math.max(...p))===root),loss=-Math.log(p[root]);
    totals[method].calls+=calls;totals[method].correct+=correct;totals[method].logLoss+=loss;
    totals[method].withheld+=Number(withheld);scores[method]=loss;
   }
   paired.push(scores.heuristic-scores.learned);
  }
  for(const t of Object.values(totals))for(const k of Object.keys(t))t[k]/=cases;
  const mean=paired.reduce((a,b)=>a+b,0)/cases;
  const se=cases>1?Math.sqrt(paired.reduce((s,x)=>s+(x-mean)**2,0)/(cases-1)/cases):null;
  groups.push({name,scenario,cases,meanPerCase:totals,learnedLogLossGain:{mean,approx95Interval:se===null?null:[mean-1.96*se,mean+1.96*se]}});
 }
 return {scope:'Synthetic four-root graphs with shared pre-sampled test outcomes and up to two additional tests per policy. Accuracy and log loss use the known generating likelihood, not the product rank. Guarded policy may use fewer calls. No real incidents or causal utility measured.',seed,groups};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=sequentialStudy(),path=new URL('./DBT-SEQUENTIAL-STUDY.json',import.meta.url);
 if(process.argv.includes('--write'))await writeFile(path,JSON.stringify(report,null,2)+'\n');
 else if(JSON.stringify(report)!==JSON.stringify(JSON.parse(await readFile(path,'utf8'))))throw Error('Sequential study mismatch');
 console.log(JSON.stringify(report,null,2));
}
