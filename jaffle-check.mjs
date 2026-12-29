// Execute the upstream dbt staging query in an in-memory SQLite compatibility
// harness. This does not run dbt or DuckDB. Requires Node 22.13+.
import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createContract,auditRecords} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';
import {inspectPipeline} from './pipeline.mjs';
const root=new URL('./vendor/jaffle-shop/',import.meta.url);
const files={
 'LICENSE':'8dada3edaf50dbc082c9a125058f25def75e625a',
 'models-staging-stg_payments.sql':'700cf7f4f657b7c42c679699d0005f97cec52f4b',
 'seeds-raw_payments.csv':'a587baab5955d158a8892e0f79c3ace43d372828'
};
const contents={};
for(const [name,sha] of Object.entries(files)){
 const b=await readFile(new URL(name,root));
 const actual=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 assert.equal(actual,sha,'Upstream blob mismatch: '+name);
 contents[name]=b.toString('utf8');
}
const source=contents['models-staging-stg_payments.sql'];
const ref="{{ ref('raw_payments') }}";
assert.equal(source.split(ref).length,2);
const sql=source.replace(/\{#[-\s]*[\s\S]*?#\}/g,'').replace(ref,'raw_payments');
assert.ok(!/[{}]/.test(sql));
const lines=contents['seeds-raw_payments.csv'].trim().split(/\r?\n/);
assert.equal(lines.shift(),'id,order_id,payment_method,amount');
const rows=lines.map(line=>{
 const [id,order,method,amount]=line.split(',');
 assert.ok(Number.isInteger(Number(amount)));
 return [Number(id),Number(order),method,Number(amount)];
});
const db=new DatabaseSync(':memory:');
try{
 // REAL ensures fractional division, matching the intended monetary conversion.
 db.exec('create table raw_payments(id integer, order_id integer, payment_method text, amount real)');
 const insert=db.prepare('insert into raw_payments values(?,?,?,?)');
 for(const row of rows)insert.run(...row);
 const actual=db.prepare(sql).all();
 const byId=new Map(rows.map(r=>[r[0],r[3]]));
 const c=createContract({scale:.01,offset:0,min:0,max:3000});
 const audit=auditRecords(c,actual.map(r=>({input:byId.get(r.payment_id),output:r.amount})));
 assert.equal(audit.violations,0);
 assert.equal(actual.length,rows.length);
 // A single-row probe uses the same source query with an isolated input table.
 db.exec('delete from raw_payments');
 const put=db.prepare('insert into raw_payments values(1,1,\'test\',?)');
 const clean=db.prepare(sql);
 assert.equal(sql.split('amount / 100').length,2);
 const mutated=db.prepare(sql.replace('amount / 100','amount / 10'));
 const rounded=db.prepare(sql.replace('amount / 100','round(amount / 100, 0)'));
 const query=statement=>x=>{
  db.exec('delete from raw_payments');put.run(x);
  return statement.get().amount;
 };
 const results={};
 for(const [name,statement] of [['upstream',clean],['scale mutation',mutated],['rounding mutation',rounded]]){
  const r=runDiagnosticAgent(c,query(statement));
  results[name]={state:r.agent.state,status:r.report?.status,queries:r.agent.queries,
   model:r.agent.model??null};
 }
 assert.equal(results.upstream.state,'complete');
 assert.equal(results['scale mutation'].state,'review');
 assert.equal(results['rounding mutation'].state,'abstain');
 assert.equal(results['scale mutation'].model.label,'scale');
 assert.equal(results['rounding mutation'].model.label,'nonlinear');
 const stages=inspectPipeline([
  {name:'Cents to dollars · mutated SQL',scale:.01,offset:0,transform:query(mutated)},
  {name:'Downstream export · compensating mutation',scale:1,offset:0,transform:x=>x/10}
 ],{min:0,max:3000});
 assert.equal(stages.endToEndFailures,0);
 assert.equal(stages.suspectStages.length,2);
 assert.ok(stages.preview?.every(r=>r.passes));
 const result={source:'https://github.com/dbt-labs/jaffle_shop_duckdb',
  execution:'Upstream staging SQL with Jinja ref resolved, executed in SQLite with REAL amount. Mutations are local. dbt and DuckDB were not run.',
  blobs:files,seedRows:rows.length,auditViolations:audit.violations,results,
  compensatingMutations:{finalHoldoutFailures:stages.endToEndFailures,
   suspectStages:stages.suspectStages,previewPassed:stages.preview.filter(r=>r.passes).length}};
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--save'))await writeFile(new URL('./JAFFLE-EVIDENCE.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
}finally{db.close();}
