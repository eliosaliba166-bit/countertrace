import {robustDbtProbe,failLikelihood} from './dbt-robust-probe.mjs';
import {planDbtProbe} from './dbt-probe-plan.mjs';
import {readFile,writeFile} from 'node:fs/promises';
let seed=826731;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;};
const groups=[];
for(const [name,scenario] of [
 ['strong propagation',{propagation:.9,noise:.05}],
 ['selective propagation',{propagation:.45,noise:.2}],
 ['shifted noise',{propagation:.3,noise:.35}]
]){
 const group={name,scenario,cases:0,baselineQueries:0,robustQueries:0,
  baselineLogLoss:0,robustLogLoss:0,baselineTop1:0,robustTop1:0};
 for(let trial=0;trial<600;trial++){
  const ids=['model.a','model.b','model.c','model.d'],nodes={};
  for(const id of ids)nodes[id]={resource_type:'model'};
  nodes['test.observed']={resource_type:'test',depends_on:{nodes:ids}};
  const distances=new Map(),outcomes=new Map();
  const root=ids[Math.floor(random()*ids.length)];
  for(let j=0;j<7;j++){
   const mask=1+Math.floor(random()*14),deps=ids.filter((_,i)=>mask&(1<<i));
   const depth=1+Math.floor(random()*3),test='test.next_'+j;
   const targets=[];
   for(const id of deps){
    let parent=id;
    for(let k=1;k<depth;k++){
     const mid='model.mid_'+j+'_'+id.slice(-1)+'_'+k;
     nodes[mid]={resource_type:'model',depends_on:{nodes:[parent]}};parent=mid;
    }
    targets.push(parent);
   }
   nodes[test]={resource_type:'test',depends_on:{nodes:targets}};
   distances.set(test,ids.map(id=>deps.includes(id)?depth:undefined));
   outcomes.set(test,random()<failLikelihood(deps.includes(root)?depth:undefined,scenario));
  }
  const meta={invocation_id:'probe-study'},manifest={metadata:meta,nodes};
  const results={metadata:meta,results:[{unique_id:'test.observed',status:'fail'}]};
  const baseline=planDbtProbe(manifest,results).recommendation;
  const robust=robustDbtProbe(manifest,results).recommendation;
  function evaluate(test){
   if(!test)return {loss:Math.log(4),correct:0};
   const ds=distances.get(test),outcome=outcomes.get(test);
   const likelihood=ds.map(d=>{const p=failLikelihood(d,scenario);return outcome?p:1-p;});
   const total=likelihood.reduce((a,b)=>a+b,0),posterior=likelihood.map(p=>p/total);
   const best=posterior.indexOf(Math.max(...posterior));
   return {loss:-Math.log(posterior[ids.indexOf(root)]),correct:Number(ids[best]===root)};
  }
  const b=evaluate(baseline?.test),r=evaluate(robust?.test);
  group.cases++;group.baselineQueries+=Number(!!baseline);group.robustQueries+=Number(!!robust);
  group.baselineLogLoss+=b.loss;group.robustLogLoss+=r.loss;
  group.baselineTop1+=b.correct;group.robustTop1+=r.correct;
 }
 group.baselineLogLoss/=group.cases;group.robustLogLoss/=group.cases;groups.push(group);
}
const report={scope:'Synthetic four-root cases with a known generating likelihood. Both selectors see the same graph and paired test outcomes. Log loss and top-one use the true generating likelihood and a uniform prior after one selected test. Lower log loss is better. This does not establish real causal accuracy or operator benefit.',seed:826731,groups};
if(process.argv.includes('--save'))await writeFile(new URL('./DBT-ROBUST-PROBE-STUDY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
else{
 const saved=JSON.parse(await readFile(new URL('./DBT-ROBUST-PROBE-STUDY.json',import.meta.url),'utf8'));
 if(JSON.stringify(saved)!==JSON.stringify(report))throw Error('Study reproduction differs');
}
console.log(JSON.stringify(report,null,2));
