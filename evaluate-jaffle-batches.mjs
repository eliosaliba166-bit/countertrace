import {withJaffleScenario} from './jaffle-active-sql.mjs';
import {jaffleCases} from './jaffle-declared-workflow.mjs';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function evaluateJaffleBatches(){
 const rows=[];
 for(const id of jaffleCases)withJaffleScenario(id,observe=>{
  const digest=createHash('sha256');let checked=0,mismatches=0,statements=0;
  for(let lo=0;lo<=3000;lo+=128){
   const outputs=observe.batch(lo,Math.min(3000,lo+127));statements++;
   for(const [i,value] of outputs.entries()){
    const input=lo+i,single=observe(input);
    if(single!==value)mismatches++;
    digest.update(JSON.stringify([input,single,value])+'\n');checked++;
   }
  }
  rows.push({id,checked,mismatches,singleSelects:checked,batchSelects:statements,sha256:digest.digest('hex')});
 });
 const sources={};
 for(const name of ['evaluate-jaffle-batches.mjs','jaffle-active-sql.mjs','jaffle-declared-workflow.mjs','vendor/jaffle-shop/models-staging-stg_payments.sql'])
  sources[name]=createHash('sha256').update(readFileSync(new URL(name,import.meta.url))).digest('hex');
 return {scope:'SQLite single-input versus batched SELECT parity on fixed local Jaffle mutations. Select counts exclude setup and per-input inserts/deletes. No warehouse latency or production savings measured.',sources,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=evaluateJaffleBatches(),url=new URL('./JAFFLE-BATCH-EVIDENCE.json',import.meta.url);
 if(process.argv.includes('--write'))writeFileSync(url,JSON.stringify(report,null,2)+'\n');
 if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(readFileSync(url,'utf8')))!==JSON.stringify(report))throw Error('Batch evidence differs');
 console.log(JSON.stringify({cases:report.rows.length,checked:report.rows.reduce((n,r)=>n+r.checked,0),
  mismatches:report.rows.reduce((n,r)=>n+r.mismatches,0),batchSelects:report.rows.reduce((n,r)=>n+r.batchSelects,0)}));
 if(report.rows.some(r=>r.mismatches))process.exitCode=1;
}
