import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('./dbt-extensions/orders_match_raw_multiset.sql',import.meta.url),'utf8');
const compiled=sql.replace(/{{ ref\('(raw_payments|raw_orders|orders)'\) }}/g,(_,name)=>name);
if(compiled.includes('{{'))throw Error('Unsupported template');
export const orderCases=['clean','duplicate','missing','wrong-amount','no-payment'];
export function checkOrderMultiset(scenario){
 if(!orderCases.includes(scenario))throw Error('Unknown fixture');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table raw_orders(id integer);create table raw_payments(order_id integer,amount integer);create table orders(order_id integer,amount real)');
  db.exec('insert into raw_orders values(1),(2),(3);insert into raw_payments values(1,125),(1,75),(2,315);insert into orders values(1,2),(2,3.15),(3,null)');
  if(scenario==='duplicate')db.exec('insert into orders values(1,2)');
  if(scenario==='missing')db.exec('delete from orders where order_id=2');
  if(scenario==='wrong-amount')db.exec('update orders set amount=3.16 where order_id=2');
  if(scenario==='no-payment')db.exec('update orders set amount=0 where order_id=3');
  return db.prepare(compiled).all().map(r=>({...r}));
 }finally{db.close();}
}
