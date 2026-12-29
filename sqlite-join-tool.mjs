import {DatabaseSync} from 'node:sqlite';
import {models} from './autonomous-join-agent.mjs';
// Local test adapter. No caller SQL is accepted.
export function executeJoinCanary(model,canary){
 if(![...models,'drop-on-duplicate','nonnull-only'].includes(model))throw Error('Unknown local behavior');
 const {orders,customers}=canary;
 if(!Array.isArray(orders)||!Array.isArray(customers)||orders.length>100||customers.length>100)
  throw Error('Invalid local canary');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table o(pos integer primary key,rid text,oid text,cid text);create table c(id text primary key);');
  const oi=db.prepare('insert into o values(?,?,?,?)'),ci=db.prepare('insert into c values(?)');
  orders.forEach((o,i)=>oi.run(i,o.rid,o.orderId,o.customerId));
  for(const c of customers)ci.run(c.id);
  const join=model.startsWith('left')?'left join':'join';
  const direction=model.endsWith('-last')?'desc':'asc';
  const dedup=model.endsWith('-first')||model.endsWith('-last');
  const eligible='select o.* from o '+join+' c on o.cid=c.id';
  const sql=model==='drop-on-duplicate'?'select rid from ('+eligible+') where not exists(select 1 from o group by oid having count(*)>1)':
   model==='nonnull-only'?'select rid from o where cid is not null':
   dedup?'with eligible as ('+eligible+'), ranked as (select *,row_number() over(partition by oid order by pos '+direction+') n from eligible) select rid from ranked where n=1':
   'select rid from ('+eligible+')';
  return db.prepare(sql).all().map(r=>r.rid).sort();
 }finally{db.close();}
}
export function localJoinObserver(model){
 return async(canary,{signal}={})=>{
  if(signal?.aborted)throw Error('Observation cancelled');
  return {checkId:canary.checkId,ids:executeJoinCanary(model,canary)};
 };
}
