import {createContract,diagnose,expected} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';
import {writeFile} from 'node:fs/promises';
let state=94723;
const random=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296};
const previousClose=(a,b)=>Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(a),Math.abs(b));
const result={scope:'Synthetic large-output offset challenge. The old comparator is evaluated on holdouts; the current diagnostic runs its full workflow. No production prevalence is inferred.',
 seed:94723,cases:1000,previousMissed:0,currentMissed:0,cleanRejected:0,unstableAbstentions:0,
 ineligible:0,reviewProposals:0,smallUnits:{cases:1000,previousMissed:0,currentMissed:0,cleanRejected:0}};
for(let i=0;i<result.cases;i++){
 const scale=10**(3+3*random()),min=100000+899998*random(),max=min+.01+random();
 const c=createContract({scale,offset:(random()-.5)*1e5,min,max});
 const delta=.05+random()*5;
 const eligible=c.holdout.every(x=>Math.abs((expected(c,x)+delta)-expected(c,x))>1e-7+16*Number.EPSILON*Math.abs(expected(c,x)));
 if(!eligible){result.ineligible++;continue;}
 if(c.holdout.every(x=>previousClose(expected(c,x)+delta,expected(c,x))))result.previousMissed++;
 const fault=diagnose(c,x=>expected(c,x)+delta);
 if(fault.status==='Contract matches sampled behavior')result.currentMissed++;
 if(fault.repairAvailable)result.reviewProposals++;
 const clean=diagnose(c,x=>expected(c,x));
 if(clean.status!=='Contract matches sampled behavior')result.cleanRejected++;
 let n=0;
 if(runDiagnosticAgent(c,x=>expected(c,x)+(n++%2?delta:0)).agent.state==='abstain')
  result.unstableAbstentions++;
}
for(let i=0;i<result.smallUnits.cases;i++){
 const c=createContract({scale:10**(-15+7*random()),offset:0,min:0,max:1});
 const faulty=x=>.9*expected(c,x);
 if(c.holdout.every(x=>previousClose(faulty(x),expected(c,x))))result.smallUnits.previousMissed++;
 if(diagnose(c,faulty).status==='Contract matches sampled behavior')result.smallUnits.currentMissed++;
 if(diagnose(c,x=>expected(c,x)).status!=='Contract matches sampled behavior')result.smallUnits.cleanRejected++;
}
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./NUMERIC-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
