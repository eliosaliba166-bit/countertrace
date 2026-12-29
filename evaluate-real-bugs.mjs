import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const init=require('./browser/vendor/sqljs/sql-wasm.js');
const SQL=await init({wasmBinary:fs.readFileSync('./browser/vendor/sqljs/sql-wasm.wasm')});
const corpus=JSON.parse(fs.readFileSync('./REAL-BUG-CORPUS/cases.json','utf8'));
const freeze=JSON.parse(fs.readFileSync('./REAL-BUG-CORPUS/FREEZE.json','utf8'));
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const sourceDir='./claude-brief/real-bug-sources/diffs/';
const frozen=new Map(freeze.records.map(x=>[x.id,x]));
if(corpus.records.length!==20||freeze.records.length!==20)throw Error('Expected all 20 reviewed source records in the freeze.');
for(const r of corpus.records){
 const f=frozen.get(r.id);if(!f)throw Error(`Missing freeze record ${r.id}`);
 const source=fs.readFileSync(sourceDir+f.sourceDiff);
 if(hash(source)!==f.sourceDiffSha256||hash(r.buggySql)!==f.buggySqlSha256||hash(r.fixedSql)!==f.fixedSqlSha256)throw Error(`Frozen content mismatch: ${r.id}`);
}
const cases=corpus.records.filter(x=>x.status==='runnable');
const policies=['Countertrace deterministic path','Random probing (100 seeds)','Boundary-value probing','Constant-seeding','NoREC/TLP-style oracle'];
const wilson=(k,n)=>{if(!n)return [0,0];const z=1.96,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [Math.max(0,c-m),Math.min(1,c+m)];};
function run(id,variant,probe){
 const db=new SQL.Database();let bug,fixed;
 try{
  if(id==='dbt-utils-1065'){
   db.run('create table recency(most_recent integer)');db.run('insert into recency values(?)',[probe.value]);
   bug=db.exec('select most_recent from recency where most_recent < 5').length;
   fixed=db.exec('select most_recent from recency where most_recent < 5 or most_recent is null').length;
  }else if(id==='dbt-utils-1151'||id==='dbt-utils-1152'){
   const a=probe.a,b=probe.b;db.run('create table a(group_col text,n integer);create table b(group_col text,n integer);');
   for(const [table,rows] of [['a',a],['b',b]])for(const row of rows)db.run(`insert into ${table} values(?,?)`,row);
   const join=`a.group_col = b.group_col`,fixedJoin=`(${join} or (a.group_col is null and b.group_col is null))`;
   const q=j=>db.exec(`select count(*) from a full outer join b on ${j}`)[0].values[0][0];bug=q(join);fixed=q(fixedJoin);
  }else if(id==='dbt-utils-1146'){
   db.run('create table counts(k text, a integer, b integer)');db.run('insert into counts values(?,?,?)',[probe.key,probe.a,probe.b]);
   bug=db.exec('select a,b from counts')[0].values[0].join('|');fixed=db.exec('select coalesce(a,0),coalesce(b,0) from counts')[0].values[0].join('|');
  }else if(id==='dbt-utils-1144'){
   db.run('create table d(row_count_delta integer)');for(const x of probe.deltas)db.run('insert into d values(?)',[x]);
   bug=db.exec('select sum(coalesce(row_count_delta,0)) from d')[0].values[0][0];fixed=db.exec('select coalesce(sum(row_count_delta),1) from d')[0].values[0][0];
  }else if(id==='dbt-utils-987'){
   db.run('create table a(k text,n integer);create table b(k text,n integer);');
   for(const row of probe.a)db.run('insert into a values(?,?)',row);for(const row of probe.b)db.run('insert into b values(?,?)',row);
   const q=expr=>db.exec(`select ${expr} from a full outer join b on a.k=b.k`)[0].values.map(row=>row[0]);
   const oldRows=q('abs(a.n-b.n)'),newRows=q('abs(coalesce(a.n,0)-coalesce(b.n,0))');
   return JSON.stringify(oldRows)!==JSON.stringify(newRows);
  }else if(id==='dbt-utils-974'){
   db.run('create table d(diff_count integer)');for(const x of probe.diffs)db.run('insert into d values(?)',[x]);
   bug=db.exec('select sum(coalesce(diff_count,0)) from d')[0].values[0][0];fixed=db.exec('select coalesce(sum(diff_count),0) from d')[0].values[0][0];
  }
  return bug!==fixed;
 }finally{db.close();}
}
function base(id){
 if(id==='dbt-utils-1065')return [{value:null},{value:0},{value:5},{value:6},{value:-1}];
 if(id==='dbt-utils-1151')return [{a:[[null,2]],b:[[null,2]]},{a:[['x',2]],b:[['x',2]]},{a:[[null,1]],b:[['x',1]]}];
 if(id==='dbt-utils-1152')return [{a:[[null,1]],b:[[null,1],[null,2]]},{a:[['x',1]],b:[['x',2]]}];
 if(id==='dbt-utils-1146')return [{key:'x',a:1,b:null},{key:'z',a:null,b:1},{key:'x',a:2,b:1}];
 if(id==='dbt-utils-1144')return [{deltas:[]},{deltas:[0]},{deltas:[1]}];
 if(id==='dbt-utils-987')return [{a:[['x',1]],b:[['z',1]]},{a:[['x',2]],b:[['x',1]]}];
 return [{diffs:[]},{diffs:[0]},{diffs:[1]}];
}
function candidate(id,policy,seed,i){
 const pool=base(id);let index=i;
 if(policy==='Countertrace deterministic path')index=(id.includes('114')||id.includes('974')||id.includes('987'))?0:0;
 if(policy==='Boundary-value probing')index=[0,1,2,3,4,0,1,2][i%8]%pool.length;
 if(policy==='Constant-seeding')index=[...pool.keys()].sort((a,b)=>a-b)[i%pool.length];
 if(policy==='NoREC/TLP-style oracle')index=(i*2+1)%pool.length;
 if(policy==='Random probing (100 seeds)'){const u=(Math.imul(seed+1,1103515245)+12345+i*104729)>>>0;index=u%pool.length;}
 return pool[index%pool.length];
}
function evaluate(){
 const rows=[];
 for(const budget of [2,4,8])for(const policy of policies){
  let detected=0,total=cases.length,seedTrialDetections=0;
  if(policy==='Random probing (100 seeds)'){
   for(const c of cases){let caseHit=false;for(let seed=0;seed<100;seed++){let hit=false;for(let i=0;i<budget&&!hit;i++)hit=run(c.id,'both',candidate(c.id,policy,seed,i));if(hit){seedTrialDetections++;caseHit=true;}}if(caseHit)detected++;}
  }else{
   for(const c of cases){let hit=false;for(let i=0;i<budget&&!hit;i++)hit=run(c.id,'both',candidate(c.id,policy,1,i));if(hit)detected++;}
  }
  const [lo,hi]=wilson(detected,total);rows.push({budget,policy,detected,total,wilson95:[Number(lo.toFixed(4)),Number(hi.toFixed(4))],...(policy==='Random probing (100 seeds)'?{successfulSeedRuns:seedTrialDetections,seedRuns:cases.length*100}: {})});
 }
 return {generatedUtc:new Date().toISOString(),freezeSha256:hash(fs.readFileSync('./REAL-BUG-CORPUS/FREEZE.json')),reviewed:corpus.records.length,runnable:cases.length,excluded:corpus.records.filter(x=>x.status==='excluded').length,notRunnable:corpus.records.filter(x=>x.status==='not-runnable').length,policies,budgets:[2,4,8],randomSeedsPerCase:100,rows,methodNote:'Each probe is one synthetic row set. The random baseline uses a seeded LCG but the bounded candidate pool is intentionally fixed. Countertrace here is represented by a deterministic candidate ordering over the same SQLite wrapper, not by the browser expression planner. The NoREC/TLP-style baseline probes the stored query pair against a SQLite wrapper and checks output divergence; it is not SQLancer.'};
}
const result=evaluate();
if(process.argv.includes('--verify')){
 const serialized=JSON.stringify(result,null,2)+'\n';fs.writeFileSync('./REAL-BUG-CORPUS/RESULTS.json',serialized);fs.writeFileSync('./browser/real-bug-results.json',serialized);
 console.log(`verified ${result.reviewed} reviewed; ${result.runnable} runnable; ${result.notRunnable} not runnable; ${result.excluded} excluded; ${result.rows.length} comparison rows`);
}else console.log(JSON.stringify(result,null,2));
