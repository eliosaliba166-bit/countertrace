import {gateCapture} from './capture-gate.mjs';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const hash=s=>createHash('sha256').update(s).digest('hex');
const modes=['clean','altered bytes','truncated rehashed','mixed capture rehashed',
 'extra partition rehashed','payload discrepancy','forged manifest'];
export function runCaptureStudy(rounds=100){
 if(!Number.isInteger(rounds)||rounds<1||rounds>1000)throw Error('Invalid rounds');
 const results=Object.fromEntries(modes.map(m=>[m,{cases:0,abstain:0,consistentClean:0,consistentReview:0}]));
 for(let i=0;i<rounds;i++)for(const mode of modes){
  const id='s'+i,amount=String(1000+i),texts={
   orders:`rid,order_id,customer_id,amount_cents,capture_id,partition_id\nr1,o1,c1,${amount},${id},p1\nr2,o2,c1,200,${id},p2\n`,
   customers:`id,capture_id,partition_id\nc1,${id},all\n`,
   joined:`rid,customer_id,amount_cents,capture_id,partition_id\nr1,c1,${amount},${id},p1\nr2,c1,200,${id},p2\n`};
  const parts={orders:[{id:'p1',rows:1},{id:'p2',rows:1}],customers:[{id:'all',rows:1}],
   joined:[{id:'p1',rows:1},{id:'p2',rows:1}]};
  const manifest={version:1,captureId:id,datasets:Object.fromEntries(Object.keys(texts)
   .map(k=>[k,{captureId:id,sha256:hash(texts[k]),partitions:parts[k]}]))};
  if(mode==='altered bytes'||mode==='payload discrepancy'||mode==='forged manifest')
   texts.joined=texts.joined.replace('r1,c1,'+amount,'r1,c1,999999');
  if(mode==='forged manifest'){
   texts.orders=texts.orders.replace('r1,o1,c1,'+amount,'r1,o1,c1,999999');
   manifest.datasets.orders.sha256=hash(texts.orders);
  }
  if(mode==='truncated rehashed')texts.joined=texts.joined.replace(`r2,c1,200,${id},p2\n`,'');
  if(mode==='mixed capture rehashed')texts.joined=texts.joined.replace(id+',p2','other,p2');
  if(mode==='extra partition rehashed')texts.joined=texts.joined.replace(id+',p2',id+',p3');
  if(mode.endsWith('rehashed')||mode==='payload discrepancy'||mode==='forged manifest')
   manifest.datasets.joined.sha256=hash(texts.joined);
  // In the forged case the attacker can replace the expectation too.
  const r=gateCapture(manifest,texts),outcome=r.state==='abstain'?'abstain':
   r.audit.report.state==='review'?'consistentReview':'consistentClean';
  const expected=['altered bytes','truncated rehashed','mixed capture rehashed','extra partition rehashed'].includes(mode)?
   'abstain':mode==='payload discrepancy'?'consistentReview':'consistentClean';
  if(outcome!==expected)throw Error('Unexpected gate result for '+mode);
  results[mode].cases++;results[mode][outcome]++;
 }
 return {scope:'Synthetic consistency and tampering checks. A forged manifest can pass the gate. No authenticity or completeness is established.',
  rounds,results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=runCaptureStudy(),path=new URL('./CAPTURE-GATE-EVIDENCE.json',import.meta.url);
 if(process.argv.includes('--save'))await writeFile(path,JSON.stringify(report,null,2)+'\n');
 else if(JSON.stringify(JSON.parse(await readFile(path,'utf8')))!==JSON.stringify(report))throw Error('Stale evidence');
 console.log(JSON.stringify(report,null,2));
}
