import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=new URL('./',import.meta.url),read=async name=>readFile(new URL(name,root));
const sha=b=>createHash('sha256').update(b).digest('hex');
const reportBytes=await read('DBT-DUCKDB-JAFFLE-EVIDENCE.json'),report=JSON.parse(reportBytes);
assert.equal(sha(await read('dbt-duckdb-jaffle-study.py')),report.sourceSha256);
assert.equal(sha(await read('vendor/jaffle-shop/models-staging-stg_payments.sql')),report.sqlSha256);
assert.equal(sha(await read('vendor/jaffle-shop/seeds-raw_payments.csv')),report.seedSha256);
assert.deepEqual(report.versions,{'dbt-core':'1.10.0','dbt-duckdb':'1.9.6',duckdb:'1.3.2'});
assert.match(report.scratchDirectoryName,/^countertrace-dbt-duckdb-[a-z0-9_]+$/);
assert.deepEqual(report.rows.map(r=>r.case),['identity','tenfold','unknown_holdout']);
const collecting=process.argv[2]==='--collect',scratch=collecting?resolve(process.argv[3]??''):null;
if(collecting&&!process.argv[3])throw Error('Pass the parent scratch directory');
for(const row of report.rows){
 const prefix='evidence/dbt-duckdb/'+row.case+'/';
 if(collecting){
  const src=join(scratch,report.scratchDirectoryName,row.case);
  const dest=new URL(prefix,root);await mkdir(dest,{recursive:true});
  for(const [from,to,digest] of [['target/manifest.json','manifest.json',row.manifestSha256],
   ['target/run_results.json','run_results.json',row.resultsSha256],['domain.json','domain.json',row.domainSha256]]){
   const bytes=await readFile(join(src,from));assert.equal(sha(bytes),digest);
   await writeFile(new URL(to,dest),bytes,{flag:'wx'});
  }
 }
 const [mb,rb,db]=await Promise.all(['manifest.json','run_results.json','domain.json'].map(n=>read(prefix+n)));
 assert.equal(sha(mb),row.manifestSha256);assert.equal(sha(rb),row.resultsSha256);assert.equal(sha(db),row.domainSha256);
 const m=JSON.parse(mb),r=JSON.parse(rb),domain=JSON.parse(db);
 assert.equal(m.metadata.adapter_type,'duckdb');assert.equal(m.metadata.invocation_id,r.metadata.invocation_id);
 assert.deepEqual(Object.fromEntries(r.results.map(x=>[x.unique_id,x.status])),row.statuses);
 assert.equal(domain.length,3001);assert.ok(domain.every(([x,y],i)=>x===i&&Number.isSafeInteger(y)));
 const mismatches=domain.filter(([x,y])=>x!==y);
 assert.equal(mismatches.length,row.identityMismatches);assert.deepEqual(mismatches[0]??null,row.firstMismatch);
}
console.log('Verified three dbt/DuckDB artifacts and 9,003 domain rows');
