import {DatabaseSync} from 'node:sqlite';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {auditOrderAggregates,paymentMethods} from './aggregate-audit.mjs';

// Independent grouped SQL comparator for deterministic generated records.
const db=new DatabaseSync(':memory:');
const methods=paymentMethods;
db.exec(`create table orders(id text primary key);
 create table payments(id text primary key,order_id text,method text,cents integer);
 create table outputs(id text primary key,total real,${methods.map(m=>m+' real').join(',')});`);
const order=db.prepare('insert into orders values(?)'),payment=db.prepare('insert into payments values(?,?,?,?)');
const output=db.prepare('insert into outputs values(?,?,?,?,?,?)');
const expected=methods.map(m=>`coalesce(sum(case when p.method='${m}' then p.cents else 0 end),0) as ${m}`).join(',');
const mismatch=(field,target)=>`case when e.n=0 then o.${field} is not null when o.${field} is null then 1 else abs(o.${field}*100-e.${target})>0.00001 end`;
const checks=db.prepare(`with e as (select a.id,count(p.id) n,coalesce(sum(p.cents),0) total,${expected}
 from orders a left join payments p on p.order_id=a.id group by a.id)
 select ${mismatch('total','total')} as total_bad,${methods.map(m=>mismatch(m,m)+' as '+m).join(',')}
 from e join outputs o on o.id=e.id`);
const missing=db.prepare('select count(*) n from orders a left join outputs o on o.id=a.id where o.id is null');
const unexpected=db.prepare('select count(*) n from outputs o left join orders a on a.id=o.id where a.id is null');
const orphan=db.prepare('select count(*) n from payments p left join orders a on a.id=p.order_id where a.id is null');
const unknown=db.prepare(`select count(*) n from payments where method not in (${methods.map(m=>"'"+m+"'").join(',')})`);
function sqlAudit(input){
 db.exec('begin; delete from outputs; delete from payments; delete from orders;');
 try{
  for(const id of input.orders)order.run(id);
  for(const p of input.payments)payment.run(p.id,p.orderId,p.method,p.cents);
  for(const o of input.outputs)output.run(o.id,o.total,...methods.map(m=>o.methods[m]));
  db.exec('commit');
 }catch(e){db.exec('rollback');throw e;}
 let totalViolations=0,methodViolations=0,affectedOrders=0;
 for(const row of checks.all()){
  const n=methods.reduce((a,m)=>a+Number(row[m]),0);
  totalViolations+=Number(row.total_bad);methodViolations+=n;
  affectedOrders+=Number(!!row.total_bad||n>0);
 }
 return {missingOrders:missing.get().n,unexpectedOrders:unexpected.get().n,
  orphanPayments:orphan.get().n,unknownMethods:unknown.get().n,totalViolations,methodViolations,affectedOrders};
}
let seed=907123;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const kinds=['clean','offset orders','shift methods','missing order','unexpected order','orphan payment','unknown method','null total','fractional total'];
const counts=Object.fromEntries(kinds.map(k=>[k,{cases:0,review:0,agreements:0}]));
try{
 for(const kind of kinds)for(let trial=0;trial<150;trial++){
  const orders=Array.from({length:3+Math.floor(random()*12)},(_,i)=>'O'+i),payments=[];
  for(const orderId of orders){
   const n=orderId===orders[0]||orderId===orders[1]?1+Math.floor(random()*4):Math.floor(random()*5);
   for(let j=0;j<n;j++)payments.push({id:'P'+payments.length,orderId,
    method:methods[Math.floor(random()*4)],cents:1+Math.floor(random()*20000)});
  }
  const outputs=orders.map(id=>{
   const rows=payments.filter(p=>p.orderId===id),byMethod=Object.fromEntries(methods.map(m=>[m,0]));
   let total=0;for(const p of rows){total+=p.cents;byMethod[p.method]+=p.cents;}
   return {id,total:rows.length?total/100:null,methods:Object.fromEntries(methods.map(m=>[m,rows.length?byMethod[m]/100:null]))};
  });
  if(kind==='offset orders'){outputs[0].total+=.01;outputs[1].total-=.01;}
  if(kind==='shift methods'){outputs[0].methods.credit_card+=.01;outputs[0].methods.coupon-=.01;}
  if(kind==='missing order')outputs.shift();
  if(kind==='unexpected order')outputs.push({id:'extra',total:null,methods:Object.fromEntries(methods.map(m=>[m,null]))});
  if(kind==='orphan payment')payments.push({id:'extra',orderId:'absent',method:methods[0],cents:1});
  if(kind==='unknown method')payments.push({id:'extra',orderId:orders[0],method:'other',cents:1});
  if(kind==='null total')outputs[0].total=null;
  if(kind==='fractional total')outputs[0].total+=.001;
  const input={orders,payments,outputs},actual=auditOrderAggregates(input),sql=sqlAudit(input);
  for(const [field,value] of Object.entries(sql))assert.equal(actual[field],value,kind+' / '+field);
  assert.equal(actual.requiresHumanReview,kind!=='clean',kind+' label');
  counts[kind].cases++;counts[kind].review+=Number(actual.requiresHumanReview);counts[kind].agreements++;
 }
 const result={scope:'Seeded synthetic records and independently specified grouped SQLite checks. No independent operator or production data. Duplicate and unsafe input rejection is tested separately.',seed:907123,cases:150*kinds.length,counts};
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--save'))await writeFile(new URL('./AGGREGATE-SQL-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
}finally{db.close();}
