import {createHash} from 'node:crypto';
import {parseCsv} from './cohort-audit.mjs';
import {planTwoColumn} from './two-column-investigator.mjs';
import {runAuditableProbeAgent} from './auditable-probe-agent.mjs';

const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
const expected=(a,d)=>Math.floor(a*(10000-d)/10000);
function integer(s,min,max,label){
 if(!/^-?\d+$/.test(s))throw Error('Invalid integer '+label);
 const n=Number(s);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Out of range '+label);
 return n;
}
export function auditTwoColumnExport(text,{budget=8,full=false}={}){
 if(typeof text!=='string'||!text.isWellFormed()||Buffer.byteLength(text)>16*1024*1024||
  ![4,8,16].includes(budget)||typeof full!=='boolean')throw Error('Invalid audit options or input size');
 const canonical=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 const rows=parseCsv(canonical,{maxRows:50001,maxColumns:32,maxFieldLength:4096}),header=rows.shift();
 const required=['amount_cents','discount_bps','actual_cents'];
 if(!header||new Set(header).size!==header.length||required.some(k=>!header.includes(k))||!rows.length)
  throw Error('Expected nonempty CSV with unique amount_cents, discount_bps, actual_cents headers');
 const positions=required.map(k=>header.indexOf(k)),lookup=new Map(),data=[];
 for(const [i,row] of rows.entries()){
  if(row.length!==header.length)throw Error('Column count mismatch at row '+(i+2));
  const [a,d,y]=positions.map((p,j)=>integer(row[p],j===2?-1000000000:0,j===2?1000000000:10000,required[j]));
  const key=a+','+d;
  if(lookup.has(key)&&lookup.get(key)!==y)throw Error('Conflicting outputs for input pair at row '+(i+2));
  lookup.set(key,y);data.push({row:i+2,amount:a,discount:d,actual:y});
 }
 const pairs=[...lookup.keys()].map(k=>k.split(',').map(Number)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 // Bound planner work without consulting outputs. Spread the candidate pool
 // across the sorted input inventory when it exceeds the limit.
 const pool=pairs.length<=1000?pairs:Array.from({length:1000},(_,i)=>pairs[Math.floor(i*(pairs.length-1)/999)]);
 const run=runAuditableProbeAgent((a,d)=>lookup.get(a+','+d),pool,{budget});
 const finalPlan=planTwoColumn(run.observations,pool);
 const sampled=run.observations.flatMap(o=>o.output===expected(o.amount,o.discount)?[]:
  [{amount:o.amount,discount:o.discount,actual:o.output,expected:expected(o.amount,o.discount)}]);
 let fullResult=null;
 if(full){
  let violations=0;const witnesses=[];
  for(const r of data)if(r.actual!==expected(r.amount,r.discount)){
   violations++;if(witnesses.length<20)witnesses.push({...r,expected:expected(r.amount,r.discount)});
  }
  fullResult={rowsChecked:data.length,violations,witnesses,witnessesTruncated:violations>witnesses.length};
 }
 return {contract:'net_cents = floor(amount_cents * (10000 - discount_bps) / 10000)',
  scope:'Supplied rows only. Sampling and candidate matches do not prove behavior on unseen inputs.',
  inputSha256:sha(canonical),rows:data.length,distinctPairs:pairs.length,poolSize:pool.length,
  sample:{state:run.state,candidate:finalPlan.state==='candidate'?finalPlan.compatible[0]:null,
   observations:run.observations,violations:sampled,receipt:run},
  full:fullResult};
}

// Recompute from the supplied source and compare the complete report. A valid
// replay establishes consistency with that file, not the file's provenance.
export function verifyTwoColumnExport(text,report){
 if(!report||!report.sample?.receipt||!Object.hasOwn(report,'full'))throw Error('Invalid audit report');
 const replay=auditTwoColumnExport(text,{budget:report.sample.receipt.budget,full:report.full!==null});
 if(JSON.stringify(replay)!==JSON.stringify(report))throw Error('Export audit replay differs');
 return true;
}
