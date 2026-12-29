import {contextDbt} from './dbt-context.mjs';
import {candidateFeatures,featureNames} from './dbt-learned-rank.mjs';
import {readFile,writeFile} from 'node:fs/promises';
const version=process.argv.includes('--v2')?2:1;
const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;};
function episode(random,regime){
 const nodes={},ids=Array.from({length:12},(_,i)=>'model.demo.m'+String(i).padStart(2,'0'));
 // Random identifiers prevent lexical order from revealing graph order.
 for(let i=ids.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}
 const rootIndex=2+Math.floor(random()*6),affected=new Set([ids[rootIndex]]),results=[];
 for(let i=0;i<ids.length;i++){
  const deps=[];
  if(i){deps.push(ids[regime.includes('shifted')?Math.floor(random()*i):random()<.7?i-1:Math.floor(random()*i)]);
   if(i>1&&random()<.45){const d=ids[Math.floor(random()*i)];if(!deps.includes(d))deps.push(d);}}
  nodes[ids[i]]={resource_type:'model',depends_on:{nodes:deps}};
  if(deps.some(d=>affected.has(d)))affected.add(ids[i]);
 }
 for(let i=0;i<ids.length;i++)for(let k=0;k<2;k++){
  const id='test.demo.t'+String(i).padStart(2,'0')+'_'+k;
  const deps=[ids[i]];
  if(i&&random()<.25){const d=ids[Math.floor(random()*i)];if(!deps.includes(d))deps.push(d);}
  nodes[id]={resource_type:'test',depends_on:{nodes:deps}};
  const propagated=deps.some(d=>affected.has(d));
  const chance=propagated?(regime==='sparse'?.35:regime==='noisy shifted'?.45:regime==='shifted'?.55:.82):
   (regime==='noisy shifted'?.35:regime==='shifted'?.25:.08);
  if(random()<.92)results.push({unique_id:id,status:random()<chance?'fail':'pass'});
 }
 const meta={invocation_id:'study'};
 const context=contextDbt({metadata:meta,nodes},{metadata:meta,results},{usePassEvidence:true,maxDepth:4});
 return {root:ids[rootIndex],candidates:context.context,truncated:context.contextTruncated};
}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const trainRandom=rng(672801),training=[];
for(let i=0;i<1200;i++){
 const e=episode(trainRandom,version===2?['dense','sparse','shifted'][i%3]:i%2?'sparse':'dense');
 if(e.truncated)continue;
 const target=e.candidates.find(c=>c.node===e.root);
 if(!target)continue;
 const x=candidateFeatures(target);
 for(const other of e.candidates)if(other.node!==e.root){
  const y=candidateFeatures(other);training.push(x.map((v,j)=>v-y[j]));
 }
}
const weights=Array(featureNames.length).fill(0);
for(let epoch=0;epoch<35;epoch++){
 for(let i=training.length-1;i>0;i--){const j=Math.floor(trainRandom()*(i+1));[training[i],training[j]]=[training[j],training[i]];}
 for(const x of training){
  const grad=1/(1+Math.exp(Math.max(-40,Math.min(40,dot(weights,x)))));
  for(let j=0;j<weights.length;j++)weights[j]+=.015*(grad*x[j]-.001*weights[j]);
 }
}
const groups=[];
const regimes=version===2?['dense','sparse','shifted','noisy shifted']:['dense','sparse','shifted'];
const seeds=regimes.map((_,i)=>(version===2?1741001:990001)+i*193);
for(const [index,regime] of regimes.entries()){
 const random=rng(seeds[index]),g={regime,cases:0,rootAvailable:0,abstentions:0,
  heuristicTop1:0,learnedTop1:0,heuristicTop3:0,learnedTop3:0,learnedOnlyTop1:0,heuristicOnlyTop1:0};
 for(let i=0;i<500;i++){
  const e=episode(random,regime);g.cases++;
  if(e.truncated||!e.candidates.length){g.abstentions++;continue;}
  if(e.candidates.some(c=>c.node===e.root))g.rootAvailable++;
  const learned=[...e.candidates].sort((a,b)=>dot(weights,candidateFeatures(b))-dot(weights,candidateFeatures(a))||a.node.localeCompare(b.node));
  g.heuristicTop1+=Number(e.candidates[0]?.node===e.root);
  g.learnedTop1+=Number(learned[0]?.node===e.root);
  const h=e.candidates[0]?.node===e.root,l=learned[0]?.node===e.root;
  g.learnedOnlyTop1+=Number(l&&!h);g.heuristicOnlyTop1+=Number(h&&!l);
  g.heuristicTop3+=Number(e.candidates.slice(0,3).some(c=>c.node===e.root));
  g.learnedTop3+=Number(learned.slice(0,3).some(c=>c.node===e.root));
 }
 const delta=(g.learnedOnlyTop1-g.heuristicOnlyTop1)/g.cases;
 const variance=((g.learnedOnlyTop1+g.heuristicOnlyTop1)-g.cases*delta**2)/(g.cases-1);
 const margin=1.96*Math.sqrt(variance/g.cases);
 g.pairedTop1Difference={estimate:delta,approx95Interval:[delta-margin,delta+margin]};
 groups.push(g);
}
const model={algorithm:'Pairwise linear logistic ranking with L2 regularization',seed:672801,
 trainingEpisodes:1200,trainingPairs:training.length,epochs:35,features:featureNames,weights,
 scope:'Synthetic graph training only. Advisory ordering, no causal confidence.'};
const report={scope:'Held-out synthetic DAGs, including a shifted graph and noise regime. Paired comparison against the existing pass-contrast heuristic on identical candidates. Root availability limits both methods. No real incident labels or production utility measured.',
 trainingSeed:model.seed,evaluationSeeds:seeds,groups};
const suffix=version===2?'-V2':'';
if(process.argv.includes('--save')){
 await writeFile(new URL('./DBT-RANK-MODEL'+suffix+'.json',import.meta.url),JSON.stringify(model,null,2)+'\n');
 await writeFile(new URL('./DBT-RANK-STUDY'+suffix+'.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
}else{
 const saved=JSON.parse(await readFile(new URL('./DBT-RANK-MODEL'+suffix+'.json',import.meta.url),'utf8'));
 const savedReport=JSON.parse(await readFile(new URL('./DBT-RANK-STUDY'+suffix+'.json',import.meta.url),'utf8'));
 if(JSON.stringify(saved)!==JSON.stringify(model)||JSON.stringify(savedReport)!==JSON.stringify(report))
  throw Error('Saved study differs from reproduction');
}
console.log(JSON.stringify(report,null,2));
