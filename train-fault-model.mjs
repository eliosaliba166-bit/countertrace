import {labels,residualFeatures,probabilities} from './fault-model.mjs';
import {writeFile} from 'node:fs/promises';
let seed=182731;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const sign=()=>random()<.5?-1:1;
const ranges=[[-40,100],[0,100],[-10,40],[0,1],[-1,1],[-100,20]];
function sample(label,index){
 const [lo,hi]=ranges[Math.floor(random()*ranges.length)];
 const xs=[0,.0625,.375,.625,.875,1].map(t=>lo+(hi-lo)*t);
 const xScale=Math.max(Math.abs(lo),Math.abs(hi)),magnitude=10**(-2+5*random()),s=sign();
 const intercept=magnitude*s, slope=magnitude*sign()*(.4+1.6*random())/xScale;
 const mix=magnitude*sign()*(.4+1.6*random());
 const residual=x=>label==='offset'?intercept:
  label==='scale'?slope*x:
  label==='affine'?mix+slope*x:
  magnitude*s*(x/xScale)**2;
 const contract={a:1.8,b:32};
 const rows=xs.map(x=>({x,observed:contract.a*x+contract.b+residual(x)}));
 return {label:index,features:residualFeatures(contract,rows)};
}
const training=labels.flatMap((l,i)=>Array.from({length:600},()=>sample(l,i)));
const testing=labels.flatMap((l,i)=>Array.from({length:200},()=>sample(l,i)));
const weights=labels.map(()=>Array(5).fill(0));
for(let epoch=0;epoch<180;epoch++){
 for(let i=training.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[training[i],training[j]]=[training[j],training[i]];}
 for(const row of training){
  const p=probabilities(weights,row.features),x=[1,...row.features];
  for(let k=0;k<weights.length;k++)for(let j=0;j<x.length;j++)
   weights[k][j]-=.025*((p[k]-Number(row.label===k))*x[j]+(j?.0005*weights[k][j]:0));
 }
}
const threshold=.8,confusion=labels.map(()=>Array(labels.length+1).fill(0));
for(const row of testing){
 const p=probabilities(weights,row.features),best=p.indexOf(Math.max(...p));
 confusion[row.label][p[best]>=threshold?best:labels.length]++;
}
const model={algorithm:'multinomial logistic regression, shuffled SGD',seed:182731,
 trainingExamples:training.length,epochs:180,threshold,labels,weights,
 scope:'Synthetic residuals only. No production calibration.'};
const evaluation={scope:'Held-out generated examples from the same generator. Confidence is uncalibrated. No out-of-distribution guarantee.',
 testExamples:testing.length,threshold,columns:[...labels,'abstain'],confusion,
 correct:confusion.reduce((s,row,i)=>s+row[i],0),
 abstained:confusion.reduce((s,row)=>s+row[labels.length],0)};
console.log(JSON.stringify(evaluation,null,2));
if(process.argv.includes('--save')){
 await writeFile(new URL('./FAULT-MODEL.json',import.meta.url),JSON.stringify(model,null,2)+'\n');
 await writeFile(new URL('./MODEL-EVALUATION.json',import.meta.url),JSON.stringify(evaluation,null,2)+'\n');
}
