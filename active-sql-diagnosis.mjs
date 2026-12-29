// Finite-hypothesis active diagnosis for a bounded integer-cents projection.
// The observer supplies measured outputs. This module never executes SQL.
const definitions=[
 ['identity',x=>x],['tenfold',x=>10*x],['hundredth',x=>Math.round((x/10000)*100)],
 ['tenth',x=>Math.round((x/1000)*100)],['plus100',x=>x+100],['minus100',x=>x-100],
 ['round_dollar',x=>Math.round(x/100)*100],['floor_dollar',x=>Math.floor(x/100)*100],
 ['cap1000',x=>Math.min(x,1000)],['zero',()=>0],
 ['double',x=>2*x],['threshold',x=>x>=1500?x:0]
];
for(const threshold of [500,1000,1500,2000,2500]){
 for(const factor of [0,2,3])
  definitions.push(['gate_'+threshold+'_'+factor,x=>x>=threshold?x*factor:x]);
}
export const hypotheses=definitions.map(([id])=>id);
export const probeCatalog=[0,1,9,10,49,50,99,100,101,499,500,999,1000,1001,1499,1500,1999,2000,2500,2999,3000];
export const validationInputs=[1777,2345];
const predictions=new Map(definitions);
export function predictCents(id,x){
 if(!predictions.has(id)||!Number.isSafeInteger(x)||x<0||x>3000)throw Error('Invalid hypothesis or input');
 return predictions.get(id)(x);
}
// Exhaustively optimize the nonadaptive schedule on the declared hypothesis set.
// Maximize singleton identification, then minimize calls with early stopping.
export function optimalFixedSchedule(budget=3){
 if(!Number.isInteger(budget)||budget<1||budget>3)throw Error('Budget must be 1 to 3');
 let best=null,bestLoss=Infinity,bestSingletons=-1,bestCalls=Infinity;
 function visit(chosen){
  if(chosen.length===budget){
   const groups=new Map();
   for(const id of hypotheses){
    const key=JSON.stringify(chosen.map(x=>predictCents(id,x)));
    groups.set(key,(groups.get(key)??0)+1);
   }
   const loss=[...groups.values()].reduce((s,n)=>s+n/hypotheses.length*Math.log2(n),0);
   const singletons=[...groups.values()].filter(n=>n===1).length;
   let calls=0;
   for(const id of hypotheses){
    let remaining=[...hypotheses];
    for(const x of chosen){
     calls++;remaining=remaining.filter(h=>predictCents(h,x)===predictCents(id,x));
     if(remaining.length===1)break;
    }
   }
   if(singletons>bestSingletons||(singletons===bestSingletons&&
    (calls<bestCalls||(calls===bestCalls&&loss<bestLoss-1e-10)))){
    bestSingletons=singletons;bestCalls=calls;bestLoss=loss;best=[...chosen];
   }
   return;
  }
  for(const x of probeCatalog)if(!chosen.includes(x))visit([...chosen,x]);
 }
 visit([]);
 return {inputs:best,identified:bestSingletons,expectedSelectionCalls:bestCalls/hypotheses.length,
  expectedRemainingBits:bestLoss};
}
const policyCache=new Map();
// Exact finite-horizon decision tree under a uniform prior on the remaining hypotheses.
function adaptiveChoice(ids,steps){
 if(ids.length<=1||steps===0)return {identified:Number(ids.length===1),calls:0,input:null};
 const key=steps+'|'+ids.join(',');
 if(policyCache.has(key))return policyCache.get(key);
 let best={identified:0,calls:Infinity,input:null};
 for(const input of probeCatalog){
  const groups=new Map();
  for(const id of ids){
   const y=predictCents(id,input);
   if(!groups.has(y))groups.set(y,[]);
   groups.get(y).push(id);
  }
  if(groups.size<2)continue;
  let identified=0,calls=ids.length;
  for(const group of groups.values()){
   const child=adaptiveChoice(group,steps-1);
   identified+=child.identified;calls+=child.calls;
  }
  if(identified>best.identified||(identified===best.identified&&calls<best.calls))
   best={identified,calls,input};
 }
 if(best.input===null)best={identified:0,calls:0,input:null};
 policyCache.set(key,best);return best;
}
export function diagnoseCents(observe,{budget=3,policy='adaptive',fixedInputs}={}){
 if(typeof observe!=='function'||!Number.isInteger(budget)||budget<1||budget>3||
  !['adaptive','fixed'].includes(policy))throw Error('Invalid diagnosis settings');
 const schedule=policy==='fixed'?(fixedInputs??optimalFixedSchedule(budget).inputs):null;
 if(schedule&&(!Array.isArray(schedule)||schedule.length!==budget||
  new Set(schedule).size!==schedule.length||schedule.some(x=>!probeCatalog.includes(x))))
  throw Error('Invalid fixed schedule');
 let compatible=[...hypotheses];const trace=[];
 function sample(input,phase){
  const observed=observe(input,phase);
  if(!Number.isSafeInteger(observed))throw Error('Observer must return safe integer cents');
  const before=[...compatible];
  compatible=compatible.filter(id=>predictCents(id,input)===observed);
  trace.push({phase,input,observed,before:before.length,after:compatible.length});
  return compatible.length>0;
 }
 for(let step=0;step<budget&&compatible.length>1;step++){
  let x;
  if(schedule)x=schedule[step];
  else x=adaptiveChoice(compatible,budget-step).input??undefined;
  if(x===undefined)break;
  if(!sample(x,'selection'))return {state:'abstain',reason:'No listed hypothesis matches',compatible,trace};
 }
 if(compatible.length!==1)return {state:'abstain',reason:'Multiple hypotheses remain',compatible,trace};
 const candidate=compatible[0];
 for(const x of validationInputs)if(!sample(x,'validation'))
  return {state:'abstain',reason:'Fresh validation rejected the candidate',compatible,trace};
 return {state:'candidate',candidate,compatible,trace,
  reason:'Matches the listed behavior on sampled inputs. Other behaviors can still match.'};
}
