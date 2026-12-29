import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {auditLineage} from './lineage.mjs';
const root=new URL('./vendor/jaffle-shop/',import.meta.url);
async function verified(name,sha){
 const b=await readFile(new URL(name,root));
 assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha);
 return b.toString('utf8');
}
const source=await verified('models-staging-stg_payments.sql','700cf7f4f657b7c42c679699d0005f97cec52f4b');
const csv=await verified('seeds-raw_payments.csv','a587baab5955d158a8892e0f79c3ace43d372828');
const ref="{{ ref('raw_payments') }}";assert.equal(source.split(ref).length,2);
const sql=source.replace(/\{#[-\s]*[\s\S]*?#\}/g,'').replace(ref,'raw_payments');
assert.ok(!/[{}]/.test(sql));
const lines=csv.trim().split(/\r?\n/);assert.equal(lines.shift(),'id,order_id,payment_method,amount');
const db=new DatabaseSync(':memory:');
try{
 db.exec('create table raw_payments(id integer,order_id integer,payment_method text,amount real)');
 const insert=db.prepare('insert into raw_payments values(?,?,?,?)');
 for(const line of lines){const [id,order,method,amount]=line.split(',');insert.run(+id,+order,method,+amount);}
 const raw=db.prepare('select id,amount from raw_payments order by id').all();
 const clean=db.prepare(sql).all().sort((a,b)=>a.payment_id-b.payment_id);
 assert.equal(clean.length,raw.length);
 for(let i=0;i<raw.length;i++)assert.equal(clean[i].payment_id,raw[i].id);
 const summaries={};let example;
 for(const kind of ['clean','cancelled offsets','broken link','dropped row','wrong scale']){
  const staged=raw.map((r,i)=>({id:String(r.id),input:r.amount,output:clean[i].amount+
   (kind==='cancelled offsets'?0.5:kind==='wrong scale'?clean[i].amount:0)}));
  const adjusted=staged.map(r=>({id:r.id,input:r.output,
   output:r.output-(kind==='cancelled offsets'?0.5:0)}));
  if(kind==='broken link')adjusted[0].input+=1;
  if(kind==='dropped row')adjusted.splice(0,1);
  const exported=adjusted.map(r=>({id:r.id,input:r.output,output:r.output}));
  const spec={stages:[
   {name:'Upstream staging SQL',scale:.01,offset:0,rows:staged},
   {name:'Local adjustment',scale:1,offset:0,rows:adjusted},
   {name:'Local export',scale:1,offset:0,rows:exported}]};
  const report=auditLineage(spec);
  summaries[kind]={sourceRows:report.sourceRows,firstObservedDivergence:report.firstObservedDivergence,
   stageCounts:report.stages.map(s=>s.counts),final:report.final.violations,missingFinal:report.final.missing};
  if(kind==='clean')assert.equal(report.requiresHumanReview,false);
  if(kind==='cancelled offsets'){assert.equal(report.final.violations,0);assert.equal(report.stages[0].counts.localViolations,raw.length);example=spec;}
  if(kind==='broken link')assert.equal(report.stages[1].counts.linkMismatches,1);
  if(kind==='dropped row')assert.equal(report.final.missing,1);
 }
 const evidence={scope:'Actual vendored Jaffle seed and upstream SQL executed in SQLite. Downstream stages and mutations are local simulations. No production validation or independent labels.',source:'https://github.com/dbt-labs/jaffle_shop_duckdb',summaries};
 console.log(JSON.stringify(evidence,null,2));
 if(process.argv.includes('--save')){
  await writeFile(new URL('./JAFFLE-LINEAGE-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
  await writeFile(new URL('./jaffle-lineage-example.json',import.meta.url),JSON.stringify(example,null,2)+'\n');
 }
}finally{db.close();}
