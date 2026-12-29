import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {incrementalModels,predictIncremental,reviewIncremental} from './incremental-review.mjs';

// Independent SQLite realization of the declared semantics, not a dbt adapter.
export function sqlIncremental(model,initial,incoming){
 if(!incrementalModels.includes(model))throw Error('Unknown model');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table target(kind text,name text,n integer);create table incoming(kind text,name text,n integer)');
  const a=db.prepare('insert into target values(?,?,?)'),b=db.prepare('insert into incoming values(?,?,?)');
  for(const r of initial)a.run(r.kind,r.name,r.count);
  for(const r of incoming)b.run(r.kind,r.name,r.count);
  if(model==='append')db.exec('insert into target select * from incoming');
  else{
   const op=model.startsWith('null-safe')?'is':'=';
   const match='t.kind '+op+' s.kind and t.name '+op+' s.name';
   const value=model.endsWith('-add')?'t.n + (select s.n from incoming s where '+match+')':
    '(select s.n from incoming s where '+match+')';
   db.exec('update target as t set n='+value+' where exists(select 1 from incoming s where '+match+')');
   db.exec('insert into target select s.* from incoming s where not exists(select 1 from target t where '+match+')');
  }
  return db.prepare('select kind,name,n as count from target').all().map(r=>({...r}));
 }finally{db.close();}
}
const sig=rows=>JSON.stringify(rows.map(r=>JSON.stringify([r.kind,r.name,r.count])).sort());
export function runIncrementalStudy(cases=200){
 if(!Number.isInteger(cases)||cases<1||cases>2000)throw Error('Invalid case count');
 let seed=92814;
 const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 let checked=0,mismatches=0;
 const keys=[[null,'onion'],['fruit','apple'],['fruit','pear'],['vegetable',null],['vegetable','carrot']];
 for(let i=0;i<cases;i++){
  const make=()=>keys.filter(()=>rand(2)===1).map(([kind,name])=>({kind,name,count:rand(100)}));
  const initial=make(),incoming=make();
  for(const model of incrementalModels){
   const expected=predictIncremental(model,initial,incoming);
   const actual=sqlIncremental(model,initial,incoming);checked++;
   if(!expected||sig(expected)!==sig(actual))mismatches++;
  }
 }
 const example=JSON.parse(readFileSync(new URL('./example-incremental-issue.json',import.meta.url),'utf8'));
 const review=reviewIncremental(example);
 const canary=review.canary?Object.fromEntries(review.compatible.map(m=>
  [m,sqlIncremental(m,review.canary.initial,review.canary.incoming)])):null;
 return {scope:'Restricted SQLite semantics comparison on generated unique-key batches. Public issue reconstruction uses reported output and inferred incoming count. No dbt or Redshift execution.',
  source:'https://github.com/dbt-labs/dbt-core/issues/5691',
  docs:'https://docs.getdbt.com/docs/build/incremental-models',
  checked,mismatches,review,canary};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const r=runIncrementalStudy();
 if(process.argv.includes('--write'))writeFileSync(new URL('./INCREMENTAL-STUDY.json',import.meta.url),JSON.stringify(r,null,2)+'\n');
 console.log(JSON.stringify({checked:r.checked,mismatches:r.mismatches,compatible:r.review.compatible,
  proposed:r.review.canary?.index},null,2));if(r.mismatches)process.exitCode=1;
}
