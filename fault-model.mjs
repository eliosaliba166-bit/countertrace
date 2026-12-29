// A small locally trained multinomial logistic classifier. Its advice never
// authorizes a repair. Features use observed residuals only.
import {readFileSync} from 'node:fs';
export const labels=['offset','scale','affine','nonlinear'];
export function residualFeatures(contract,rows){
 if(!Array.isArray(rows)||rows.length<4)return null;
 const xs=rows.map(r=>r.x),ys=rows.map(r=>r.observed-(contract.a*r.x+contract.b));
 if([...xs,...ys].some(v=>!Number.isFinite(v)))return null;
 const xScale=Math.max(...xs.map(Math.abs)),yScale=Math.max(...ys.map(Math.abs));
 if(!xScale||!yScale)return null;
 const x=xs.map(v=>v/xScale),y=ys.map(v=>v/yScale),n=x.length;
 const mx=x.reduce((a,b)=>a+b,0)/n,my=y.reduce((a,b)=>a+b,0)/n;
 const variance=x.reduce((s,v)=>s+(v-mx)**2,0);
 if(variance/n<1e-8)return null;
 const slope=x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/variance,intercept=my-slope*mx;
 const residual=Math.sqrt(x.reduce((s,v,i)=>s+(y[i]-intercept-slope*v)**2,0)/n);
 return [Math.min(2,Math.abs(intercept)),Math.min(2,Math.abs(slope)),Math.min(2,residual),
  Math.min(2,Math.abs(intercept*slope))];
}
export function probabilities(weights,features){
 const input=[1,...features];
 const logits=weights.map(w=>w.reduce((s,v,i)=>s+v*input[i],0));
 const max=Math.max(...logits),exp=logits.map(v=>Math.exp(v-max)),sum=exp.reduce((a,b)=>a+b,0);
 return exp.map(v=>v/sum);
}
export function classifyEvidence(contract,report){
 if(!report||!report.violations)return {state:'no fault observed',label:null};
 const features=residualFeatures(contract,report.holdout);
 if(!features)return {state:'abstain',label:null,reason:'Insufficient distinguishable observations'};
 const model=JSON.parse(readFileSync(new URL('./FAULT-MODEL.json',import.meta.url),'utf8'));
 if(JSON.stringify(model.labels)!==JSON.stringify(labels)||!Number.isFinite(model.threshold)||
  model.threshold<0||model.threshold>1||!Array.isArray(model.weights)||model.weights.length!==labels.length||
  model.weights.some(w=>!Array.isArray(w)||w.length!==5||w.some(v=>!Number.isFinite(v))))
  throw Error('Invalid local model');
 const probs=probabilities(model.weights,features);
 const best=probs.indexOf(Math.max(...probs));
 return {state:probs[best]>=model.threshold?'advisory':'abstain',label:probs[best]>=model.threshold?labels[best]:null,
  confidence:probs[best],probabilities:Object.fromEntries(labels.map((l,i)=>[l,probs[i]])),
  note:'Synthetic-trained model advice only. Confidence is uncalibrated.'};
}
