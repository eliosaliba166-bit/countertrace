import {parseCsv} from './cohort-audit.mjs';
import {auditLineage} from './lineage.mjs';

export const MAX_LINEAGE_CSV_BYTES=1024*1024;
const fields=['stage_order','stage','id','input','output','scale','offset'];
const decimal=/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
function number(value,row,field){
 const text=value.trim();
 if(!decimal.test(text)||!Number.isFinite(Number(text)))throw Error(`Invalid ${field} at CSV row ${row}`);
 return Number(text);
}

// Long-form exports contain one row per stage and stable record ID. Contracts
// are repeated per row so a conflicting export cannot silently change them.
export function importLineageCsv(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_LINEAGE_CSV_BYTES)
  throw Error('Lineage CSV exceeds 1 MiB or is not text');
 const rows=parseCsv(text),header=rows.shift();
 if(!header||header.length!==fields.length||new Set(header).size!==fields.length||fields.some(f=>!header.includes(f)))
  throw Error('CSV requires exactly these headers · '+fields.join(','));
 if(!rows.length||rows.length>10000)throw Error('Provide 1–10000 CSV records');
 const positions=Object.fromEntries(fields.map(f=>[f,header.indexOf(f)])),stages=new Map();
 for(const [index,row] of rows.entries()){
  const n=index+2;
  if(row.length!==header.length)throw Error('Column count mismatch at CSV row '+n);
  const get=f=>row[positions[f]],order=number(get('stage_order'),n,'stage_order');
  if(!Number.isInteger(order)||order<1||order>12)throw Error('Invalid stage order at CSV row '+n);
  const name=get('stage'),id=get('id');
  if(!name.trim()||name!==name.trim()||name.length>80||!id.trim()||id!==id.trim()||id.length>120)
   throw Error('Invalid stage name or stable ID at CSV row '+n);
  const scale=number(get('scale'),n,'scale'),offset=number(get('offset'),n,'offset');
  if(!stages.has(order))stages.set(order,{name,scale,offset,rows:[],ids:new Set()});
  const s=stages.get(order);
  if(s.name!==name||s.scale!==scale||s.offset!==offset)throw Error('Conflicting stage contract at CSV row '+n);
  if(s.ids.has(id))throw Error('Duplicate stage ID at CSV row '+n);
  s.ids.add(id);s.rows.push({id,input:number(get('input'),n,'input'),output:number(get('output'),n,'output')});
 }
 const ordered=[...stages.entries()].sort(([a],[b])=>a-b);
 if(ordered.some(([order],i)=>order!==i+1))throw Error('Stage order must be contiguous from 1');
 const spec={stages:ordered.map(([,s])=>({name:s.name,scale:s.scale,offset:s.offset,rows:s.rows}))};
 auditLineage(spec); // Apply the same bounds and contract validation as the audit.
 return spec;
}
