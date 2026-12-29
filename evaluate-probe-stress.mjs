import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {learnedDbtProbe,costAwareHeuristicProbe} from './dbt-learned-probe.mjs';
import {robustDbtProbe,failLikelihood,probeInformation} from './dbt-robust-probe.mjs';
import {contextDbt} from './dbt-context.mjs';
import {rankDbtLearned} from './dbt-learned-rank.mjs';

function distances(nodes,start){
 const ds=new Map([[start,0]]),queue=[start];
 for(let i=0;i<queue.length;i++)for(const p of nodes[queue[i]]?.depends_on?.nodes??[]){
  if(!ds.has(p)){ds.set(p,ds.get(queue[i])+1);queue.push(p);}
 }
 return ds;
}
function interval(xs){
 const mean=xs.reduce((a,b)=>a+b,0)/xs.length;
 const se=Math.sqrt(xs.reduce((s,x)=>s+(x-mean)**2,0)/(xs.length-1)/xs.length);
 return {mean,approx95Interval:[mean-1.96*se,mean+1.96*se]};
}
export function probeStressStudy(){
 let seed=7013921;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;};
 const regimes=[
  {name:'Branching',propagation:.8,noise:.08,unknown:.1,missing:.2,chain:.3},
  {name:'Long chains',propagation:.5,noise:.18,unknown:.2,missing:.35,chain:.9},
  {name:'Sparse and noisy',propagation:.3,noise:.35,unknown:.35,missing:.5,chain:.5}
 ];
 const groups=[];
 for(const config of regimes){
  const g={regime:config.name,parameters:config,cases:0,unknownRoots:0,rootInContext:0,
   learnedTop1:0,heuristicTop1:0,learnedQueries:0,robustQueries:0,unknownWithRecommendation:0,
   learnedBits:0,robustBits:0,oracleBits:0,learnedBitsPerCost:0,robustBitsPerCost:0,
   costAwareLearned:0,costAwareHeuristic:0,oracleBitsPerCost:0};
  const differences=[],costDifferences=[];
  for(let trial=0;trial<300;trial++){
   const ids=Array.from({length:9},(_,i)=>'model.m'+i),nodes={};
   for(const [i,id] of ids.entries()){
    const deps=[];
    if(i)deps.push(ids[rand()<config.chain?i-1:Math.floor(rand()*i)]);
    if(i>1&&rand()<.25){const p=ids[Math.floor(rand()*i)];if(!deps.includes(p))deps.push(p);}
    nodes[id]={resource_type:'model',depends_on:{nodes:deps}};
   }
   const tests=[],costs=new Map(),dist=new Map();
   for(let j=0;j<18;j++){
    const id='test.t'+String(j).padStart(2,'0'),deps=[ids[Math.floor(rand()*ids.length)]];
    if(rand()<.35){const p=ids[Math.floor(rand()*ids.length)];if(!deps.includes(p))deps.push(p);}
    nodes[id]={resource_type:'test',depends_on:{nodes:deps}};tests.push(id);
    costs.set(id,1+Math.floor(rand()*5));dist.set(id,distances(nodes,id));
   }
   const unknown=rand()<config.unknown,root=unknown?null:ids[Math.floor(rand()*ids.length)];
   const observed=[],unrun=[],results=[];
   for(const [j,id] of tests.entries()){
    const p=failLikelihood(root?dist.get(id).get(root):undefined,config),fail=rand()<p;
    if(j<10&&rand()>=config.missing){
     observed.push({id,fail});results.push({unique_id:id,status:fail?'fail':'pass'});
    }else unrun.push(id);
   }
   const meta={invocation_id:'stress'},manifest={metadata:meta,nodes},run={metadata:meta,results};
   const context=contextDbt(manifest,run,{usePassEvidence:true,maxDepth:4});
   const learnedRank=rankDbtLearned(manifest,run),lp=learnedDbtProbe(manifest,run).recommendation;
   const rp=robustDbtProbe(manifest,run).recommendation;
   const declaredCosts=Object.fromEntries(costs);
   const cl=learnedDbtProbe(manifest,run,{costs:declaredCosts}).recommendation;
   const ch=costAwareHeuristicProbe(manifest,run,declaredCosts).recommendation;
   // The unknown cause is a separate latent state with background failure rate.
   const roots=[...ids,null],prior=[...ids.map(()=> (1-config.unknown)/ids.length),config.unknown];
   const posterior=roots.map((r,i)=>prior[i]*observed.reduce((v,o)=>{
    const p=failLikelihood(r?dist.get(o.id).get(r):undefined,config);
    return v*(o.fail?p:1-p);
   },1));
   const sum=posterior.reduce((a,b)=>a+b,0),truth=posterior.map(p=>p/sum);
   const gain=id=>id&&unrun.includes(id)?probeInformation(truth,roots.map(r=>r?dist.get(id).get(r):undefined),config):0;
   const lg=gain(lp?.test),rg=gain(rp?.test);
   g.cases++;g.unknownRoots+=Number(unknown);
   g.rootInContext+=Number(!!root&&context.context.some(c=>c.node===root));
   g.learnedTop1+=Number(!!root&&learnedRank.ranked[0]?.node===root);
   g.heuristicTop1+=Number(!!root&&context.context[0]?.node===root);
   g.learnedQueries+=Number(!!lp);g.robustQueries+=Number(!!rp);
   g.unknownWithRecommendation+=Number(unknown&&!!lp);
   g.learnedBits+=lg;g.robustBits+=rg;g.oracleBits+=Math.max(0,...unrun.map(gain));
   g.learnedBitsPerCost+=lp?lg/costs.get(lp.test):0;g.robustBitsPerCost+=rp?rg/costs.get(rp.test):0;
   const lc=cl?gain(cl.test)/costs.get(cl.test):0,hc=ch?gain(ch.test)/costs.get(ch.test):0;
   g.costAwareLearned+=lc;g.costAwareHeuristic+=hc;
   g.oracleBitsPerCost+=Math.max(0,...unrun.map(id=>gain(id)/costs.get(id)));
   costDifferences.push(lc-hc);
   differences.push(lg-rg);
  }
  for(const k of ['learnedBits','robustBits','oracleBits','learnedBitsPerCost','robustBitsPerCost',
   'costAwareLearned','costAwareHeuristic','oracleBitsPerCost'])g[k]/=g.cases;
  g.pairedBitsDifference=interval(differences);g.pairedCostDifference=interval(costDifferences);groups.push(g);
 }
 return {scope:'Synthetic DAG stress test with missing observations, variable test costs and an unknown-cause state. Conditional independent failures use the declared likelihood. Expected bits use the full generating posterior. Cost-aware selectors receive identical declared costs. Unknown causes count as top-one misses. No real incident outcomes.',
  seed:7013921,groups};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=probeStressStudy(),file=new URL('./DBT-PROBE-STRESS.json',import.meta.url);
 if(process.argv.includes('--save'))await writeFile(file,JSON.stringify(report,null,2)+'\n');
 else if(JSON.stringify(report)!==JSON.stringify(JSON.parse(await readFile(file,'utf8'))))throw Error('Stress study differs');
 console.log(JSON.stringify(report,null,2));
}
