import fs from 'node:fs';
import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

const freeze=JSON.parse(fs.readFileSync(new URL('./FREEZE.json',import.meta.url),'utf8'));
const hash=x=>'sha256:'+crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const cases=[
 ['dbt-utils-1065',`create table recency(x integer); insert into recency values (null),(4),(6);`,'select count(*) as n from recency where x < 5','select count(*) as n from recency where x < 5 or x is null'],
 ['dbt-utils-1151',`create table a(g text,n integer); create table b(g text,n integer); insert into a values(null,2),('x',1); insert into b values(null,2),('x',1);`,'select count(*) as n from a full join b on a.g=b.g','select count(*) as n from a full join b on a.g=b.g or (a.g is null and b.g is null)'],
 ['dbt-utils-1152',`create table a(g text,n integer); create table b(g text,n integer); insert into a values(null,2); insert into b values(null,1);`,'select count(*) as n from a full join b on a.g=b.g','select count(*) as n from a full join b on a.g=b.g or (a.g is null and b.g is null)'],
 ['dbt-utils-1146',`create table counts(a integer,b integer); insert into counts values(null,3);`,'select a,b from counts','select coalesce(a,0) as a,coalesce(b,0) as b from counts'],
 ['dbt-utils-1144',`create table empty_rows(n integer);`,'select sum(n) as total from empty_rows','select coalesce(sum(n),1) as total from empty_rows'],
 ['dbt-utils-1090',`create table a(k text,n integer); create table b(k text,n integer); insert into a values('x',2);`,'select abs(a.n-b.n) as diff from a full join b on a.k=b.k','select abs(coalesce(a.n,0)-coalesce(b.n,0)) as diff from a full join b on a.k=b.k'],
 ['dbt-utils-974',`create table empty_rows(n integer);`,'select sum(n) as total from empty_rows','select coalesce(sum(n),0) as total from empty_rows'],
 ['dbt-utils-987',`create table a(k text,n integer); create table b(k text,n integer); insert into a values('x',2); insert into b values('y',2);`,'select count(*) as n from a join b on a.k=b.k','select count(*) as n from a full join b on a.k=b.k'],
 ['dbt-utils-697',`create table v(n integer,d integer); insert into v values(5,0);`,'select n / d as result from v','select n / nullif(d,0) as result from v'],
 ['dbt-utils-safe-subtract',`create table v(a integer,b integer); insert into v values(5,null);`,'select a-b as result from v','select coalesce(a,0)-coalesce(b,0) as result from v']
];
if(freeze.records.length!==cases.length)throw Error('Frozen sample and executable case count differ');
const runs=cases.map(([id,setup,oldSql,newSql])=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec(setup);const oldRows=db.prepare(oldSql).all(),newRows=db.prepare(newSql).all();
  return {id,commit:freeze.records.find(x=>x.id===id).commit,status:JSON.stringify(oldRows)!==JSON.stringify(newRows)?'COUNTEREXAMPLE_FOUND':'NO_DIFFERENCE_OBSERVED',engine:'SQLite via node:sqlite',observations:1,oldRows,newRows,oldSql,newSql,scope:'One authored finite fixture that exercises the source change; not the original project model or production data.'};
 }catch(error){return {id,commit:freeze.records.find(x=>x.id===id).commit,status:'ABSTAINED',engine:'SQLite via node:sqlite',observations:0,reason:String(error.message).slice(0,180),scope:'Bounded local reconstruction only.'};}finally{db.close();}
});
const result={freeze_hash:freeze.hash,status:'COMPLETE_BOUNDED_AUDIT',requested_sample_size:10,audited_sample_size:runs.length,repository_counts:{dbt_utils_history_commits:400,dbt_utils_selected:10,jaffle_shop_history_commits:1,jaffle_shop_selected:0},counts:{counterexamples:runs.filter(x=>x.status==='COUNTEREXAMPLE_FOUND').length,no_difference:runs.filter(x=>x.status==='NO_DIFFERENCE_OBSERVED').length,abstentions:runs.filter(x=>x.status==='ABSTAINED').length,unsupported_constructs:0,historical_changes_refound:runs.filter(x=>x.status==='COUNTEREXAMPLE_FOUND').length},runs,limitations:['Cases are minimal authored reconstructions derived from git log -p, not the original models or warehouse executions.','SQLite integer division and zero-division behavior can differ from PostgreSQL and other engines.','No dbt/Jinja expansion, adapter dispatch, warehouse collation, timezone, or production data was executed.','The jaffle-shop history contains only one imported snapshot commit and supplied no historical change candidate.']};
if(process.argv.includes('--write'))fs.writeFileSync(new URL('./RESULTS.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
