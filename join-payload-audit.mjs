import {triageRelational} from './relational-triage.mjs';
import {iterateCsv} from './csv-records.mjs';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const compare=(a,b)=>a<b?-1:a>b?1:0;
function cents(v){
 if(typeof v!=='string'||! /^-?\d{1,19}$/.test(v))throw Error('Expected integer cents as text');
 const n=BigInt(v);
 if(n<-(2n**63n)||n>2n**63n-1n)throw Error('Cents outside signed 64-bit range');
 return n.toString();
}
// Contract requires each joined row to preserve its source customer and cents.
// This contract is unsuitable for conversions, allocation or aggregation.
export function auditJoinPayload({orders,customers,joined}){
 if(!Array.isArray(orders)||!Array.isArray(customers)||!Array.isArray(joined)||
  orders.length>50000||customers.length>50000||joined.length>100000)throw Error('Invalid snapshot bounds');
 const source=orders.map(o=>({...o,amountCents:cents(o.amountCents)})).sort((a,b)=>compare(a.rid,b.rid));
 const output=joined.map(o=>({...o,amountCents:cents(o.amountCents)})).sort((a,b)=>
  compare(a.rid,b.rid)||compare(a.customerId??'',b.customerId??'')||compare(a.amountCents,b.amountCents));
 for(const row of [...source,...output])if(!(row.customerId===null||
  typeof row.customerId==='string'&&row.customerId.trim().length&&row.customerId.length<=120))
  throw Error('Expected customer ID or null');
 const base=triageRelational({orders:source,customers,joined:output});
 const byId=new Map(source.map(o=>[o.rid,o]));
 const mismatches=[];
 let customerMismatch=0,amountMismatch=0;
 for(const row of output){
  const original=byId.get(row.rid);if(!original)continue;
  const fields=[];
  if(row.customerId!==original.customerId){fields.push('customerId');customerMismatch++;}
  if(row.amountCents!==original.amountCents){fields.push('amountCents');amountMismatch++;}
  if(fields.length)mismatches.push({rid:row.rid,fields,
   differences:Object.fromEntries(fields.map(field=>[field,{expected:original[field],observed:row[field]}]))});
 }
 const payload={mismatchedRows:mismatches.length,customerMismatch,amountMismatch,
  witnesses:mismatches.slice(0,12),truncated:mismatches.length>12};
 return {contract:'order-join-passthrough-v1',state:base.state==='review'||mismatches.length?'review':'no observed violation',
  structure:base,payload,scope:'Compares supplied snapshots under an explicit passthrough contract. Findings do not prove cause or snapshot completeness.'};
}
function csv(text,required){
 if(typeof text!=='string'||!text.isWellFormed()||Buffer.byteLength(text)>16*1024*1024)throw Error('Invalid CSV input');
 const rows=iterateCsv(text,{maxRows:100001,maxColumns:256,maxFieldLength:1024*1024});
 const header=rows.next().value;
 if(!header||header.some(x=>!x)||new Set(header).size!==header.length||required.some(x=>!header.includes(x)))
  throw Error('Missing or duplicate headers');
 return Array.from(rows,r=>{
  if(r.length!==header.length)throw Error('CSV column count mismatch');
  return Object.fromEntries(required.map(k=>[k,r[header.indexOf(k)]]));
 });
}
export function auditJoinPayloadCsv(texts){
 const orders=csv(texts.orders,['rid','order_id','customer_id','amount_cents']).map(r=>({
  rid:r.rid,orderId:r.order_id,customerId:r.customer_id||null,amountCents:r.amount_cents}));
 const customers=csv(texts.customers,['id']);
 const joined=csv(texts.joined,['rid','customer_id','amount_cents']).map(r=>({
  rid:r.rid,customerId:r.customer_id||null,amountCents:r.amount_cents}));
 const report=auditJoinPayload({orders,customers,joined});
 return {formatVersion:1,inputSha256:Object.fromEntries(['orders','customers','joined'].map(k=>[k,hash(texts[k])])),
  reportSha256:hash(JSON.stringify(report)),report};
}
