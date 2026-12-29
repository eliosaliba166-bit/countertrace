import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {investigateBoundaries} from './boundary-investigator.mjs';

// Fixed evaluation design. Mutations are visible to the fixture only.
const seeds=Array.from({length:60},(_,i)=>27001+i);
function random(seed){
 let x=seed>>>0;
 return n=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return Math.floor(x/4294967296*n);};
}
export function fixture(seed){
 const rand=random(seed),n=4+rand(7),db=new DatabaseSync(':memory:');
 const nodes={'source.c.raw':{resource_type:'source',depends_on:{nodes:[]}}};
 const boundaries=[],parents=[],injected=[];
 db.exec('create table raw(id integer primary key, value integer not null); insert into raw values(1,11),(2,23),(3,37)');
 for(let i=0;i<n;i++){
  const parent=i===0?-1:rand(i+1)-1;
  const upstream=parent<0?'source.c.raw':'model.c.m'+parent;
  const downstream='model.c.m'+i,test='test.c.edge'+i;
  const fault=rand(5)===0;
  parents.push(parent);injected.push(fault);
  nodes[downstream]={resource_type:'model',depends_on:{nodes:[upstream]}};
  nodes[test]={resource_type:'test',depends_on:{nodes:[upstream,downstream]}};
  boundaries.push({test,upstream,downstream,priority:1+rand(5),cost:1+rand(4)});
  const from=parent<0?'raw':'m'+parent;
  db.exec('create table m'+i+' as select id,value*'+(fault?2:1)+' as value from '+from);
 }
 const check=i=>{
  const a=parents[i]<0?'raw':'m'+parents[i],b='m'+i;
  return db.prepare('select count(*) n from (select * from (select * from '+a+' except select * from '+b+') union all select * from (select * from '+b+' except select * from '+a+'))').get().n===0?'pass':'fail';
 };
 const truth=injected.map((fault,i)=>{
  if(!fault)return false;
  for(let p=parents[i];p>=0;p=parents[p])if(injected[p])return false;
  return true;
 });
 const manifest={metadata:{invocation_id:'seed-'+seed},nodes};
 const results={metadata:{invocation_id:'seed-'+seed},results:[]};
 const contract={version:1,boundaries};
 const observe=async id=>{
  const i=boundaries.findIndex(b=>b.test===id);
  if(i<0)throw Error('Unknown test');
  return {test:id,status:check(i),runId:'challenge-'+seed+'-'+i};
 };
 return {manifest,results,contract,observe,truth,parents,check,close:()=>db.close()};
}
export function fixed(f,maxChecks,costBudget){
 const seen=new Map();let spent=0;
 for(let i=0;i<f.contract.boundaries.length;i++){
  const b=f.contract.boundaries[i];
  if(seen.size>=maxChecks)break;
  if(spent+b.cost>costBudget)continue;
  let ready=true;
  for(let p=f.parents[i];p>=0;p=f.parents[p])if(!seen.has(p))ready=false;
  if(!ready)continue;
  seen.set(i,f.check(i));spent+=b.cost;
  const hit=[...seen].find(([j,s])=>s==='fail'&&ancestorsPass(j));
  if(hit)return {found:true,spent,checks:seen.size};
 }
 function ancestorsPass(i){for(let p=f.parents[i];p>=0;p=f.parents[p])if(seen.get(p)!=='pass')return false;return true;}
 return {found:false,spent,checks:seen.size};
}
async function main(){
const rows=[];
for(const seed of seeds){
 const f=fixture(seed);
 try{
  const result=await investigateBoundaries(f.manifest,f.results,f.contract,f.observe,
   {maxChecks:3,costBudget:5,stopAfterFirst:true,timeoutMs:2000});
  const indices=result.localized.map(id=>f.contract.boundaries.findIndex(b=>b.test===id));
  const oracle=f.truth.flatMap((v,i)=>v?[i]:[]);
  const invalid=indices.filter(i=>i<0||!f.truth[i]);
  const baseline=fixed(f,3,5);
  rows.push({seed,n:f.truth.length,oracle,localized:indices,invalid,spent:result.spent,
   checks:result.observations.length,termination:result.termination,baseline});
 }finally{f.close();}
}
const faulty=rows.filter(r=>r.oracle.length);
const report={
 scope:'Generated SQLite trees with injected multiplicative defects. Fixed seeds and declared costs. This measures supported localization under a tight budget, not real operator benefit.',
 design:{seeds:'27001–27060 inclusive',maxChecks:3,costBudget:5,stopAfterFirst:true,baseline:'topological fixed order, same budgets and stopping rule'},
 metrics:{cases:rows.length,faultyCases:faulty.length,cleanCases:rows.length-faulty.length,
  adaptiveHits:faulty.filter(r=>r.localized.length).length,fixedHits:faulty.filter(r=>r.baseline.found).length,
  invalidLocalizations:rows.reduce((s,r)=>s+r.invalid.length,0),
  budgetViolations:rows.filter(r=>r.spent>5||r.checks>3).length,
  adaptiveChecks:rows.reduce((s,r)=>s+r.checks,0),fixedChecks:rows.reduce((s,r)=>s+r.baseline.checks,0),
  adaptiveCost:rows.reduce((s,r)=>s+r.spent,0),fixedCost:rows.reduce((s,r)=>s+r.baseline.spent,0),
  adaptiveOnly:faulty.filter(r=>r.localized.length&&!r.baseline.found).length,
  fixedOnly:faulty.filter(r=>!r.localized.length&&r.baseline.found).length},
 rows
};
report.sourceSha256=createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex');
report.dependencies={};
for(const file of ['boundary-investigator.mjs','contract-coverage-planner.mjs','dbt-feedback.mjs'])
 report.dependencies[file]=createHash('sha256').update(await readFile(new URL(file,import.meta.url))).digest('hex');
if(process.argv.includes('--write'))await writeFile(new URL('./GENERATED-LINEAGE-CHALLENGE.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--verify')){
 const saved=JSON.parse(await readFile(new URL('./GENERATED-LINEAGE-CHALLENGE.json',import.meta.url),'utf8'));
 if(JSON.stringify(saved)!==JSON.stringify(report))throw Error('Generated challenge receipt differs');
}
console.log(JSON.stringify(report.metrics));
if(report.metrics.invalidLocalizations||report.metrics.budgetViolations)process.exitCode=1;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))await main();
