import {twoColumnHypotheses} from './two-column-investigator.mjs';
const net=(a,d)=>Math.floor(a*(10000-d)/10000);
const key=([a,d])=>a+','+d;
export const featureNames=['bias','amount','discount','interaction','amountEdge','discountEdge',
 'amountMid','discountMid','hypothesisDisagreement','nearestDistance','observedFraction'];
export function probeFeatures(pair,observations,poolSize){
 const [a,d]=pair,x=a/10000,y=d/10000;
 const compatible=twoColumnHypotheses.filter(h=>observations.every(o=>h.predict(o.amount,o.discount)===o.output));
 const disagreement=compatible.length?compatible.filter(h=>h.predict(a,d)!==net(a,d)).length/compatible.length:0;
 const nearest=observations.length?Math.min(...observations.map(o=>
  Math.sqrt(((a-o.amount)/10000)**2+((d-o.discount)/10000)**2)))/Math.SQRT2:1;
 return [1,x,y,x*y,Math.min(x,1-x)*2,Math.min(y,1-y)*2,1-Math.abs(2*x-1),
  1-Math.abs(2*y-1),disagreement,nearest,observations.length/Math.max(1,poolSize)];
}
export function chooseLearnedProbe(pool,observations,model){
 if(!model||JSON.stringify(model.features)!==JSON.stringify(featureNames)||
  !Array.isArray(model.weights)||model.weights.length!==featureNames.length||
  model.weights.some(w=>!Number.isFinite(w)))throw Error('Invalid model');
 const used=new Set(observations.map(o=>key([o.amount,o.discount])));
 let best=null;
 for(const pair of pool){
  if(used.has(key(pair)))continue;
  const features=probeFeatures(pair,observations,pool.length);
  const score=features.reduce((s,x,i)=>s+x*model.weights[i],0);
  if(!best||score>best.score)best={pair,score};
 }
 return best;
}
export function investigateLearned(observe,pool,model,budget){
 if(![1,2,4,8,16].includes(budget))throw Error('Invalid budget');
 const observations=[],decisions=[];
 while(observations.length<budget){
  const next=chooseLearnedProbe(pool,observations,model);
  if(!next)break;
  const [amount,discount]=next.pair,output=observe(amount,discount);
  if(!Number.isSafeInteger(output))throw Error('Invalid observation');
  decisions.push({pair:next.pair,score:next.score});
  observations.push({amount,discount,output});
  if(output!==net(amount,discount))return {state:'violation',observations,decisions};
 }
 return {state:'sampled-match',observations,decisions};
}
