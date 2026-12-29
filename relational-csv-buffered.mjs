import {parseCsv} from './cohort-audit.mjs';
import {readBoundedUtf8} from './audit-csv.mjs';
import {triageRelational} from './relational-triage.mjs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const hash=text=>createHash('sha256').update(text,'utf8').digest('hex');
function records(text,required,limit){
 if(typeof text!=='string'||!text.isWellFormed()||Buffer.byteLength(text,'utf8')>16*1024*1024)
  throw Error('Expected valid UTF-8 CSV text up to 16 MiB');
 const rows=parseCsv(text,{maxRows:limit+1,maxColumns:256,maxFieldLength:1024*1024}),header=rows.shift();
 if(!header||header.some(h=>!h)||new Set(header).size!==header.length||required.some(h=>!header.includes(h)))
  throw Error('Missing or duplicate CSV headers. Required: '+required.join(', '));
 if(rows.length>limit)throw Error('CSV row limit exceeded');
 const indexes=required.map(h=>header.indexOf(h));
 return rows.map((r,i)=>{
  if(r.length!==header.length)throw Error('CSV column count mismatch at data row '+(i+1));
  return Object.fromEntries(required.map((h,j)=>[h,r[indexes[j]]]));
 });
}
export function auditRelationalCsv({orders,customers,joined}){
 const o=records(orders,['rid','order_id','customer_id'],50000)
  .map(r=>({rid:r.rid,orderId:r.order_id,customerId:r.customer_id===''?null:r.customer_id}));
 const c=records(customers,['id'],50000);
 const j=records(joined,['rid'],100000);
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
