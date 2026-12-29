import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {readBoundedUtf8} from './audit-csv.mjs';
import {planJoinCanary,joinModels} from './join-canary.mjs';

const literal=value=>value===null?'NULL':"'"+String(value).replaceAll("'","''")+"'";
const queries={
 inner:'SELECT o.rid FROM orders o JOIN customers c ON c.id=o.customer_id',
 left:'SELECT o.rid FROM orders o LEFT JOIN customers c ON c.id=o.customer_id',
 'inner-first-per-order':`SELECT rid FROM (
  SELECT o.rid, row_number() OVER (PARTITION BY o.order_id ORDER BY o.seq) AS n
  FROM orders o JOIN customers c ON c.id=o.customer_id
 ) WHERE n=1`
};
export function canarySql(snapshot){
 const plan=planJoinCanary(snapshot);
 if(plan.state!=='propose')return {plan,sql:null};
 const {orders,customers}=plan.canary;
 const os=orders.map((o,i)=>[i,literal(o.rid),literal(o.orderId),literal(o.customerId)].join(', '));
 const cs=customers.map(c=>'('+literal(c.id)+')');
 const models=plan.compatible.filter(m=>joinModels.includes(m));
 const selects=models.map(m=>`SELECT ${literal(m)} AS model,
  (SELECT json_group_array(rid) FROM (${queries[m]} ORDER BY rid)) AS record_ids`);
 const sql='-- Synthetic SQLite canary. Read-only SELECT statements over VALUES.\n'+
  '-- These outputs describe the listed models, not the incident cause.\n'+
  'WITH orders(seq, rid, order_id, customer_id) AS (VALUES '+os.map(v=>'('+v+')').join(', ')+'),\n'+
  'customers(id) AS (VALUES '+cs.join(', ')+')\n'+selects.join('\nUNION ALL\n')+';\n';
 return {plan,sql};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [input,output,...extra]=process.argv.slice(2);
  if(!input||!output||extra.length)throw Error('Usage: node join-canary-sql.mjs snapshot.json new-canary.sql');
  const {sql}=canarySql(JSON.parse(await readBoundedUtf8(input)));
  if(!sql){console.error('No canary proposed for this snapshot.');process.exitCode=1;}
  else{await writeFile(output,sql,{flag:'wx',encoding:'utf8'});console.log('Created read-only synthetic SQLite canary.');}
 }catch(error){console.error(error.message);process.exitCode=2;}
}
