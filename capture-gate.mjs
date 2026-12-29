import {createHash} from 'node:crypto';
import {iterateCsv} from './csv-records.mjs';
import {auditJoinPayloadCsv} from './join-payload-audit.mjs';
const keys=['orders','customers','joined'];
const required={orders:['rid','order_id','customer_id','amount_cents'],customers:['id'],
 joined:['rid','customer_id','amount_cents']};
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
const token=s=>typeof s==='string'&&s.length>0&&s.length<=120&&/^[A-Za-z0-9_.-]+$/.test(s);
const digest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
function inspect(text,key,captureId){
 if(typeof text!=='string'||!text.isWellFormed()||Buffer.byteLength(text)>16*1024*1024)
  throw Error('Invalid CSV text');
 const rows=iterateCsv(text,{maxRows:100001,maxColumns:256,maxFieldLength:1024*1024});
 const header=rows.next().value;
 if(!header||header.some(x=>!x)||new Set(header).size!==header.length||
  [...required[key],'capture_id','partition_id'].some(x=>!header.includes(x)))throw Error('Invalid capture CSV headers');
 const ci=header.indexOf('capture_id'),pi=header.indexOf('partition_id'),counts=new Map();
 let total=0,wrongCapture=0;
 for(const row of rows){
  if(row.length!==header.length||!token(row[pi]))throw Error('Invalid capture CSV row');
  if(row[ci]!==captureId)wrongCapture++;
  counts.set(row[pi],(counts.get(row[pi])??0)+1);total++;
 }
 return {total,wrongCapture,counts,sha256:hash(text)};
}
// The caller must obtain the manifest from a trusted capture process separately.
// A matching manifest is only a consistency check, never proof of completeness.
export function gateCapture(manifest,texts){
 if(manifest?.version!==1||!token(manifest.captureId)||!manifest.datasets)throw Error('Invalid capture manifest');
 const issues=[],observations={};
 for(const key of keys){
  const expected=manifest.datasets[key];
  if(!expected||!token(expected.captureId)||!digest(expected.sha256)||!Array.isArray(expected.partitions)||
   !expected.partitions.length||expected.partitions.length>10000)throw Error('Invalid dataset manifest');
  const declared=new Map();
  for(const p of expected.partitions){
   if(!token(p.id)||!Number.isSafeInteger(p.rows)||p.rows<0||declared.has(p.id))throw Error('Invalid partition declaration');
   declared.set(p.id,p.rows);
  }
  const actual=inspect(texts[key],key,manifest.captureId);
  observations[key]={rows:actual.total,sha256:actual.sha256,partitions:actual.counts.size};
  if(expected.captureId!==manifest.captureId||actual.wrongCapture)issues.push({dataset:key,kind:'capture ID mismatch'});
  if(actual.sha256!==expected.sha256)issues.push({dataset:key,kind:'content hash mismatch'});
  for(const [id,n] of declared)if((actual.counts.get(id)??0)!==n)
   issues.push({dataset:key,kind:'partition row count mismatch',partition:id,expected:n,observed:actual.counts.get(id)??0});
  for(const id of actual.counts.keys())if(!declared.has(id))issues.push({dataset:key,kind:'undeclared partition',partition:id});
 }
 const common={captureId:manifest.captureId,observations,issueCount:issues.length,issues:issues.slice(0,30),
  issuesTruncated:issues.length>30,assurance:'Manifest consistency only. Authenticity, completeness and atomic capture require external verification.'};
 if(issues.length)return {...common,state:'abstain',audit:null};
 return {...common,state:'consistent with supplied manifest',audit:auditJoinPayloadCsv(texts)};
}
