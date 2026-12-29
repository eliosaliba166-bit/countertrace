import {DatabaseSync} from 'node:sqlite';

// Locally authored SQL and data. Injection labels never enter the triage input.
export const families=['clean','null','orphan','duplicate','join dropout','mixed'];
export function relationalFixture(family,seed){
 if(!families.includes(family)||!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid fixture');
 let state=seed;
 const random=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n);};
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table customers(id text primary key);create table orders(rid text primary key,order_id text,customer_id text);');
  const c=db.prepare('insert into customers values(?)'),o=db.prepare('insert into orders values(?,?,?)');
  for(let i=0;i<8;i++)c.run('c'+i);
  const size=12+random(25),target=random(size),second=(target+1+random(size-1))%size;
  for(let i=0;i<size;i++)o.run('r'+i,'o'+i,'c'+random(8));
  if(family==='null'||family==='mixed')db.prepare('update orders set customer_id=null where rid=?').run('r'+target);
  if(family==='orphan')db.prepare('update orders set customer_id=? where rid=?').run('missing','r'+target);
  if(family==='duplicate')db.prepare('insert into orders select ?,order_id,customer_id from orders where rid=?').run('copy','r'+target);
  const drop=family==='join dropout'?'r'+target:family==='mixed'?'r'+second:'__none__';
  db.exec('create table joined(rid text)');
  db.prepare('insert into joined select o.rid from orders o join customers c on c.id=o.customer_id where o.rid!=?').run(drop);
  const orders=db.prepare('select rid,order_id orderId,customer_id customerId from orders order by rid').all().map(r=>({...r}));
  const customers=db.prepare('select id from customers order by id').all().map(r=>({...r}));
  const joined=db.prepare('select rid from joined order by rid').all().map(r=>({...r}));
  const count=sql=>db.prepare('select count(*) n from ('+sql+')').get().n;
  const oracle={
   'upstream null reference':count('select 1 from orders where customer_id is null'),
   'upstream orphan reference':count('select 1 from orders o left join customers c on c.id=o.customer_id where o.customer_id is not null and c.id is null'),
   'duplicate business key':count('select order_id from orders group by order_id having count(*)>1'),
   'valid source absent after join':count('select 1 from orders o join customers c on c.id=o.customer_id where not exists(select 1 from joined j where j.rid=o.rid)'),
   'unknown output record':count('select 1 from joined j left join orders o on o.rid=j.rid where o.rid is null'),
   'duplicate output record':count('select rid from joined group by rid having count(*)>1'),
   'invalid source included after join':count('select 1 from joined j join orders o on o.rid=j.rid left join customers c on c.id=o.customer_id where c.id is null')
  };
  return {snapshot:{orders,customers,joined},oracle};
 }finally{db.close();}
}
