import {iterateCsv} from './csv-records.mjs';
import {readBoundedUtf8} from './audit-csv.mjs';
import {triageRelational} from './relational-triage.mjs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const hash=text=>createHash('sha256').update(text,'utf8').digest('hex');
function records(text,required,limit,project){
 if(typeof text!=='string'||!text.isWellFormed()||Buffer.byteLength(text,'utf8')>16*1024*1024)
  throw Error('Expected valid UTF-8 CSV text up to 16 MiB');
 const rows=iterateCsv(text,{maxRows:limit+1,maxColumns:256,maxFieldLength:1024*1024});
 const header=rows.next().value;
 if(!header||header.some(h=>!h)||new Set(header).size!==header.length||required.some(h=>!header.includes(h)))
  throw Error('Missing or duplicate CSV headers. Required: '+required.join(', '));
 const indexes=required.map(h=>header.indexOf(h));
 const result=[];let i=0;
 for(const row of rows){
  i++;if(row.length!==header.length)throw Error('CSV column count mismatch at data row '+i);
  result.push(project(row,indexes));
 }
 return result;
}
export function auditRelationalCsv({orders,customers,joined}){
 const o=records(orders,['rid','order_id','customer_id'],50000,(r,i)=>({
  rid:r[i[0]],orderId:r[i[1]],customerId:r[i[2]]===''?null:r[i[2]]}));
 const c=records(customers,['id'],50000,(r,i)=>({id:r[i[0]]}));
 const j=records(joined,['rid'],100000,(r,i)=>({rid:r[i[0]]}));
 const report=triageRelational({orders:o,customers:c,joined:j});
 const inputSha256=Object.fromEntries(Object.entries({orders,customers,joined}).map(([k,v])=>[k,hash(v)]));
 return {formatVersion:1,scope:'Read-only relational CSV audit. IDs are preserved as text. Empty customer_id means null.',
  evidence:{algorithm:'sha256',contract:'order-reference-join-v1',inputSha256,reportSha256:hash(JSON.stringify(report))},report};
}
export async function auditRelationalFiles(paths){
 const [orders,customers,joined]=await Promise.all([paths.orders,paths.customers,paths.joined].map(readBoundedUtf8));
 return auditRelationalCsv({orders,customers,joined});
}
export function verifyRelationalPacket(packet,texts){
 if(!isDeepStrictEqual(packet,auditRelationalCsv(texts)))throw Error('Packet differs from the supplied CSV inputs');
 return true;
}
