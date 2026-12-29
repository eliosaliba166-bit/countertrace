import {DatabaseSync} from 'node:sqlite';
import {performance} from 'node:perf_hooks';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {auditCohorts} from './cohort-audit.mjs';
const rows=Array.from({length:10000},(_,i)=>{
 const group=i%500,input=Math.floor(i/500),want=1.25*input+2,kind=group%5;
 const output=kind===0?want:kind===1?want+3:kind===2?want+.5*input:
  kind===3?want+.1*input*input:5;
 return {group:'group-'+group,input,output};
});
const db=new DatabaseSync(':memory:');
try{
 db.exec('create table measurements(idx integer primary key, grp text, x real, y real)');
 const insert=db.prepare('insert into measurements values(?,?,?,?)');
 db.exec('begin');
 for(const [i,r] of rows.entries())insert.run(i,r.group,r.input,r.output);
 db.exec('commit');
 // A custom SQL data test with grouped failure counts and the first witness.
 const statement=db.prepare(`
  with scored as (
   select idx, grp, x, y, 1.25*x+2 as want,
    case when abs(y-(1.25*x+2)) >
      1e-7*min(1.0,max(abs(1.25*x),2.0))+
      8*2.220446049250313e-16*max(abs(y),abs(1.25*x+2))
     then 1 else 0 end as bad
   from measurements
  ), grouped as (
   select grp,count(*) as n,sum(bad) as violations,
    min(case when bad=1 then idx end) as first_idx,max(abs(y-want)) as max_error
   from scored group by grp
  )
  select g.*,s.x,s.y,s.want from grouped g
  left join scored s on s.idx=g.first_idx order by g.grp
 `);
 const sql=()=>statement.all(),audit=()=>auditCohorts(rows,{scale:1.25,offset:2});
 const expected=new Map(audit().groups.map(g=>[g.group,g]));
 const result=sql();assert.equal(result.length,expected.size);
 for(const g of result){
  const other=expected.get(g.grp);assert.ok(other);
  assert.equal(g.n,other.count);assert.equal(g.violations,other.violations);
  assert.ok(Math.abs(g.max_error-other.maxAbsoluteError)<1e-9);
  assert.equal(g.first_idx===null?null:g.first_idx+1,other.firstViolation?.row??null);
  if(other.firstViolation){
   assert.equal(g.x,other.firstViolation.input);assert.equal(g.y,other.firstViolation.observed);
   assert.equal(g.want,other.firstViolation.expected);
  }
 }
 function measure(fn){
  for(let i=0;i<2;i++)fn();
  const samples=[];
  for(let i=0;i<10;i++){const start=performance.now();fn();samples.push(performance.now()-start);}
  samples.sort((a,b)=>a-b);
  return {medianMs:(samples[4]+samples[5])/2,p95NearestRankMs:samples[9],samplesMs:samples};
 }
 const evidence={scope:'Custom SQLite grouped data test on synthetic rows. SQL and JS agree on group counts, maximum errors and first failing row. SQL excludes correction fitting. Timings exclude database setup and data loading; neither dbt nor Great Expectations was executed.',
  rows:rows.length,groups:result.length,violations:result.reduce((n,g)=>n+g.violations,0),
  comparedFields:['count','violations','max error','first failing row and values'],
  sqlGroupedTest:measure(sql),countertraceAuditWithPreviews:measure(audit)};
 console.log(JSON.stringify(evidence,null,2));
 if(process.argv.includes('--save'))await writeFile(new URL('./SQL-BASELINE-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
}finally{db.close();}
