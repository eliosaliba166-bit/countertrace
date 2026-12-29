import {createHash} from 'node:crypto';
import {planTwoColumn,twoColumnHypotheses} from './two-column-investigator.mjs';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const expected=(a,d)=>Math.floor(a*(10000-d)/10000);
const key=([a,d])=>a+','+d;

// A bounded, deterministic tool loop. The observer receives only the selected
// pair. Its output is evidence, never an instruction or executable code.
export function runAuditableProbeAgent(observe,pool,{budget=8}={}){
 if(typeof observe!=='function'||![4,8,16].includes(budget)||!Array.isArray(pool)||!pool.length)
  throw Error('Invalid agent options');
 planTwoColumn([],pool); // Validate the same bounded input domain as the planner.
 const unique=[...new Map(pool.map(p=>[key(p),p])).values()];
 const observations=[],decisions=[],used=new Set();
 let state='sampled-match',witness=null;
 function farthest(){
  let best=null,distance=-1;
  for(const p of unique){
   if(used.has(key(p)))continue;
   const nearest=observations.length?Math.min(...observations.map(o=>
    ((p[0]-o.amount)/10000)**2+((p[1]-o.discount)/10000)**2)):0;
   if(nearest>distance){best=p;distance=nearest;}
  }
  return best;
 }
 while(observations.length<budget){
  const plan=planTwoColumn(observations,unique);
  const pair=plan.state==='probe'&&!used.has(key(plan.next))?plan.next:farthest();
  if(!pair){state='pool-exhausted';break;}
  const phase=plan.state==='probe'?'separate-hypotheses':'spread-challenge';
  const decision={step:observations.length+1,phase,compatible:plan.compatible,pair:[...pair]};
  decisions.push(decision);
  const output=observe(...pair);
  if(!Number.isSafeInteger(output))throw Error('Observer returned a non-integer output');
  const [amount,discount]=pair;
  observations.push({amount,discount,output});used.add(key(pair));
  if(output!==expected(amount,discount)){
   state='violation';witness={amount,discount,actual:output,expected:expected(amount,discount)};break;
  }
 }
 const receipt={version:1,contract:'net-cents-floor-bps-v1',budget,poolSha256:digest(unique),
  state,witness,decisions,observations};
 return {...receipt,receiptSha256:digest(receipt)};
}

// Replay verifies deterministic decisions and receipt consistency against the
// supplied pool. It cannot authenticate the original data source.
export function verifyProbeReceipt(receipt,pool){
 const lookup=new Map(receipt.observations.map(o=>[key([o.amount,o.discount]),o.output]));
 const replay=runAuditableProbeAgent((a,d)=>{
  if(!lookup.has(key([a,d])))throw Error('Receipt lacks selected observation');
  return lookup.get(key([a,d]));
 },pool,{budget:receipt.budget});
 if(JSON.stringify(replay)!==JSON.stringify(receipt))throw Error('Receipt replay differs');
 return true;
}
