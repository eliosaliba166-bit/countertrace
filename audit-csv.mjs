import {open} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {parseCsv} from './cohort-audit.mjs';
import {auditOrderAggregates,paymentMethods} from './aggregate-audit.mjs';

const MAX_BYTES=16*1024*1024;
export async function readBoundedUtf8(path){
 const file=await open(path,'r');
 try{
  const stat=await file.stat();
  if(!stat.isFile()||stat.size>MAX_BYTES)throw Error('Expected a regular CSV file of at most 16 MiB');
  // Read at most the limit even if the file grows after stat.
  const buffer=Buffer.alloc(Math.min(stat.size+1,MAX_BYTES+1));
  let offset=0;
  while(offset<buffer.length){
   const {bytesRead}=await file.read(buffer,offset,buffer.length-offset,offset);
   if(!bytesRead)break;
   offset+=bytesRead;
  }
  const after=await file.stat();
  if(offset!==stat.size||after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)
   throw Error('CSV changed during read');
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buffer.subarray(0,offset));
 }finally{await file.close();}
}
function table(text,required,limit){
 const rows=parseCsv(text),header=rows.shift();
 if(!header||new Set(header).size!==header.length||required.some(k=>!header.includes(k)))
  throw Error('Missing or duplicate CSV headers. Required: '+required.join(', '));
 if(rows.length>limit)throw Error('CSV row limit exceeded');
 return rows.map((row,i)=>{
  if(row.length!==header.length)throw Error('CSV column count mismatch at data row '+(i+1));
  return Object.fromEntries(header.map((k,j)=>[k,row[j]]));
 });
}
function integer(s){
 if(!/^-?\d+$/.test(s))throw Error('Expected integer cents');
 const n=Number(s);if(!Number.isSafeInteger(n))throw Error('Cents outside safe integer range');return n;
}
function dollars(s){
 if(s==='')return null;
 if(!/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))throw Error('Expected numeric dollars or empty cell');
 const n=Number(s);if(!Number.isFinite(n)||Math.abs(n)>1e12)throw Error('Dollar amount outside supported range');return n;
}
export function auditCsvTexts({orders,payments,outputs}){
 if(![orders,payments,outputs].every(s=>typeof s==='string'&&s.isWellFormed()))
  throw Error('CSV inputs must be valid Unicode text');
 const o=table(orders,['id'],50000).map(r=>r.id);
 const p=table(payments,['id','order_id','payment_method','cents'],200000)
  .map(r=>({id:r.id,orderId:r.order_id,method:r.payment_method,cents:integer(r.cents)}));
 const methods=paymentMethods.map(m=>m+'_amount');
 const result=table(outputs,['order_id','amount',...methods],50000)
  .map(r=>({id:r.order_id,total:dollars(r.amount),methods:Object.fromEntries(paymentMethods.map(m=>[m,dollars(r[m+'_amount'])]))}));
 return auditOrderAggregates({orders:o,payments:p,outputs:result});
}
export async function auditCsvFiles({orders,payments,outputs}){
 const [o,p,r]=await Promise.all([orders,payments,outputs].map(readBoundedUtf8));
 return auditCsvTexts({orders:o,payments:p,outputs:r});
}
const sha256=text=>createHash('sha256').update(text,'utf8').digest('hex');
// Textareas normalize line endings. Canonicalize both file and browser text
// before auditing and hashing, including line endings in quoted fields.
export function createCsvAudit(input){
 const keys=['orders','payments','outputs'];
 if(!input||!keys.every(k=>typeof input[k]==='string'&&input[k].isWellFormed()))
  throw Error('CSV inputs must be valid Unicode text');
 const canonical=Object.fromEntries(keys.map(k=>[k,input[k].replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')]));
 const report=auditCsvTexts(canonical);
 const inputSha256=Object.fromEntries(keys.map(k=>[k,sha256(canonical[k])]));
 return {formatVersion:2,scope:'Read-only CSV monetary audit. No SQL executed or changes applied.',
  evidence:{algorithm:'sha256',contract:'jaffle-order-cents-v1',textNormalization:'utf8-no-bom-lf-v1',inputSha256,
   reportSha256:sha256(JSON.stringify(report))},report};
}
export async function createCsvFileAudit({orders,payments,outputs}){
 const [o,p,r]=await Promise.all([orders,payments,outputs].map(readBoundedUtf8));
 return createCsvAudit({orders:o,payments:p,outputs:r});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const [orders,payments,outputs,...extra]=process.argv.slice(2);
 if(!orders||!payments||!outputs||extra.length){
  console.error('Usage: node audit-csv.mjs orders.csv payments.csv outputs.csv');process.exitCode=2;
 }else try{
  const audit=await createCsvFileAudit({orders,payments,outputs});
  console.log(JSON.stringify(audit,null,2));
  process.exitCode=audit.report.requiresHumanReview?1:0;
 }catch(error){console.error('Audit failed: '+error.message);process.exitCode=2;}
}
