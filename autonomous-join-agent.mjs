import {triageRelational} from './relational-triage.mjs';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export const models=['inner','left','inner-first','inner-last','left-first','left-last'];
const signature=ids=>JSON.stringify([...ids].sort());
function predict(model,{orders,customers}){
 const parents=new Set(customers.map(c=>c.id));
 let rows=orders.filter(o=>model.startsWith('left')||o.customerId!==null&&parents.has(o.customerId));
 if(model.endsWith('-first')||model.endsWith('-last')){
  const chosen=new Map();
  for(const row of rows)if(model.endsWith('-last')||!chosen.has(row.orderId))chosen.set(row.orderId,row);
  rows=[...chosen.values()];
 }
 return rows.map(r=>r.rid).sort();
}
// A fixed, small catalog. All IDs and records are synthetic.
function catalog(){
 const row=(rid,orderId,customerId)=>({rid,orderId,customerId});
 const a=row('a','one','known'),b=row('b','one','known'),c=row('c','two',null),d=row('d','three','absent');
 return [[a,b],[b,a],[a,c],[a,d],[a,b,c],[b,a,d],[a,b,c,d],[b,a,c,d]]
  .map(orders=>({orders,customers:[{id:'known'}]}));
}
const cases=catalog().map(c=>({...c,checkId:hash(c)}));
export function joinCanaryCatalog(){return structuredClone(cases);}
function coversJoinEdges(c){
 const parents=new Set(c.customers.map(x=>x.id)),valid=c.orders.filter(o=>o.customerId!==null&&parents.has(o.customerId));
 return c.orders.some(o=>o.customerId===null)&&c.orders.some(o=>o.customerId!==null&&!parents.has(o.customerId))&&
  new Set(valid.map(o=>o.orderId)).size<valid.length;
}
function validateIds(ids){
 if(!Array.isArray(ids)||ids.length>1000||ids.some(x=>typeof x!=='string'||!x.length||x.length>120))
  throw Error('Invalid observed record IDs');
 return ids;
}
// Finite-horizon search. Prefer a confirmed candidate, then minimize the
// expected number of input rows and calls under a uniform model assumption.
function chooseCheck(compatible,seen,steps){
 const memo=new Map();
 function solve(ids,used,left,confirmed){
  if(confirmed)return {success:1,rows:0,calls:0,index:null};
  if(!left)return {success:0,rows:0,calls:0,index:null};
  const key=ids.join(',')+'|'+used+'|'+left;
  if(memo.has(key))return memo.get(key);
  let best=null;
  for(const [index,c] of cases.entries()){
   if(used&(1<<index))continue;
   // Confirmation must exercise null, orphan and duplicate-key boundaries.
   if(ids.length===1&&!coversJoinEdges(c))continue;
   const groups=new Map();
   for(const m of ids){
    const sig=signature(predict(m,c));
    if(!groups.has(sig))groups.set(sig,[]);groups.get(sig).push(m);
   }
   if(ids.length>1&&groups.size<2)continue;
   let success=0,rows=c.orders.length,calls=1;
   for(const group of groups.values()){
    const child=solve(group,used|(1<<index),left-1,ids.length===1&&coversJoinEdges(c));
    const p=group.length/ids.length;success+=p*child.success;rows+=p*child.rows;calls+=p*child.calls;
   }
   const option={success,rows,calls,index};
   if(!best||success>best.success+1e-9||Math.abs(success-best.success)<1e-9&&
    (rows<best.rows-1e-9||Math.abs(rows-best.rows)<1e-9&&
     (calls<best.calls-1e-9||Math.abs(calls-best.calls)<1e-9&&c.checkId<cases[best.index].checkId)))best=option;
  }
  const result=best??{success:0,rows:0,calls:0,index:null};memo.set(key,result);return result;
 }
 const mask=cases.reduce((m,c,i)=>seen.has(c.checkId)?m|(1<<i):m,0);
 return solve(compatible,mask,steps,false);
}
export function planAutonomousJoin(snapshot,observations=[],budget=3){
 triageRelational(snapshot);
 if(!Number.isInteger(budget)||budget<0||budget>4||!Array.isArray(observations)||observations.length>budget)
  throw Error('Invalid observation budget');
 const caseHash=hash(snapshot);
 let compatible=models.filter(m=>signature(predict(m,snapshot))===signature(snapshot.joined.map(r=>r.rid)));
 const trace=[{stage:'initial',compatible:[...compatible]}],seen=new Set();let confirmed=false;
 for(const observation of observations){
  if(observation?.caseHash!==caseHash||!cases.some(c=>c.checkId===observation.checkId)||seen.has(observation.checkId))
   throw Error('Stale, unknown or repeated canary observation');
  const c=cases.find(c=>c.checkId===observation.checkId),actual=signature(validateIds(observation.ids));
  const wasUnique=compatible.length===1;
  seen.add(c.checkId);
  compatible=compatible.filter(m=>signature(predict(m,c))===actual);
  if(wasUnique&&compatible.length===1&&coversJoinEdges(c))confirmed=true;
  trace.push({stage:wasUnique&&coversJoinEdges(c)?'confirmation':'observation',checkId:c.checkId,ids:[...observation.ids].sort(),compatible:[...compatible]});
 }
 const base={caseHash,compatible,trace,remaining:budget-observations.length,
  scope:'Finite behavioral hypotheses over record IDs. Matching observations do not prove the production cause.'};
 if(!compatible.length)return {...base,state:'abstain',reason:'No listed behavior matches all observations',next:null};
 if(compatible.length===1&&confirmed)return {...base,state:'candidate',reason:'One listed behavior matched a fresh confirmation. Other behaviors may match.',next:null};
 if(observations.length===budget)return {...base,state:'budget',reason:'Observation budget exhausted',next:null};
 const choice=chooseCheck(compatible,seen,budget-observations.length);
 if(choice.index===null||choice.success===0)return {...base,state:'abstain',
  reason:'Catalog and remaining budget cannot confirm a listed behavior',next:null};
 const c=cases[choice.index];
 return {...base,state:'propose',reason:compatible.length===1?'Confirm the remaining behavior on a fresh case':
  'Select a bounded sequence of distinguishing checks',next:{
  checkId:c.checkId,orders:structuredClone(c.orders),customers:structuredClone(c.customers),
  purpose:compatible.length===1?'confirmation':'disambiguation',
  expectedInputRows:choice.rows,expectedCalls:choice.calls,
  assumption:'Uniform weight over listed behaviors. Confirmation covers null, orphan and duplicate keys. Input rows are a cost proxy.'}};
}
export async function runAutonomousJoin(snapshot,observe,{budget=3,timeoutMs=2000}={}){
 if(typeof observe!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<10||timeoutMs>30000)throw Error('Invalid observer');
 const observations=[];let plan=planAutonomousJoin(snapshot,observations,budget);
 while(plan.state==='propose'){
  const controller=new AbortController();let timer;
  try{
   const result=await Promise.race([Promise.resolve().then(()=>observe(plan.next,{signal:controller.signal})),
    new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Observer timed out'));},timeoutMs);})]);
   if(result?.checkId!==plan.next.checkId)throw Error('Observer returned a different canary');
   validateIds(result.ids);
   observations.push({caseHash:plan.caseHash,checkId:result.checkId,ids:result.ids});
   plan=planAutonomousJoin(snapshot,observations,budget);
  }catch(e){return {...plan,state:'abstain',next:null,reason:String(e.message).slice(0,120),observations};}
  finally{clearTimeout(timer);}
 }
 return {...plan,observations};
}
