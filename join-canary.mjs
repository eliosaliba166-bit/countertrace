import {triageRelational} from './relational-triage.mjs';

// Finite behavioral models for the declared record-ID projection only.
export const joinModels=['inner','left','inner-first-per-order'];
export function predictJoin(model,{orders,customers}){
 if(!joinModels.includes(model))throw Error('Unknown join model');
 const parents=new Set(customers.map(c=>c.id)),seen=new Set(),out=[];
 for(const o of orders){
  const valid=o.customerId!==null&&parents.has(o.customerId);
  if(model!=='left'&&!valid)continue;
  if(model==='inner-first-per-order'&&seen.has(o.orderId))continue;
  if(model==='inner-first-per-order')seen.add(o.orderId);
  out.push(o.rid);
 }
 return out.sort();
}
const catalog=[
 {rid:'canary-a',orderId:'same',customerId:'known'},
 {rid:'canary-b',orderId:'same',customerId:'known'},
 {rid:'canary-c',orderId:'other',customerId:null},
 {rid:'canary-d',orderId:'third',customerId:'absent'}
];
const signature=xs=>JSON.stringify([...xs].sort());
export function planJoinCanary(snapshot){
 // Validate the same identity and size constraints as the audit.
 triageRelational(snapshot);
 const observed=signature(snapshot.joined.map(r=>r.rid));
 const compatible=joinModels.filter(m=>signature(predictJoin(m,snapshot))===observed);
 const common={compatible,scope:'Finite declared models over order IDs and output record IDs. Agreement is observational only. Other implementations may match.',
  assumptions:['Customer IDs are unique','Input order determines the first record per business key in the deduplication model',
   'The observed output projects the source record ID without modification']};
 if(compatible.length<2)return {...common,state:'abstain',reason:compatible.length?
  'Only one listed model matches; this does not prove it caused the incident.':'No listed model matches the observed output.',canary:null};
 const pairs=[];
 for(let i=0;i<compatible.length;i++)for(let j=i+1;j<compatible.length;j++)pairs.push([compatible[i],compatible[j]]);
 const options=[];
 for(let mask=1;mask<1<<catalog.length;mask++){
  const orders=catalog.filter((_,i)=>mask&(1<<i)),customers=[{id:'known'}];
  const predictions=Object.fromEntries(compatible.map(m=>[m,predictJoin(m,{orders,customers})]));
  const separated=pairs.filter(([a,b])=>signature(predictions[a])!==signature(predictions[b]));
  options.push({mask,orders,customers,predictions,separated});
 }
 options.sort((a,b)=>b.separated.length-a.separated.length||a.orders.length-b.orders.length||a.mask-b.mask);
 const best=options[0];
 if(!best.separated.length)return {...common,state:'abstain',reason:'Catalog cannot distinguish the remaining models.',canary:null};
 return {...common,state:'propose',reason:'Smallest catalog case among those separating the most model pairs.',
  canary:{orders:best.orders.map(o=>({...o})),customers:best.customers.map(c=>({...c})),predictions:best.predictions,
   separatedPairs:best.separated,totalPairs:pairs.length},
  instruction:'Run only in an authorized isolated test environment. Compare observed record IDs with predictions. No test was executed.'};
}
