import {DatabaseSync} from 'node:sqlite';
import {auditSumProvenance} from './sum-provenance.mjs';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

// Independent relational expression of the declared one-contribution contract.
export function sqlProvenanceCounts({sources,edges,outputs}){
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table s(id text primary key,g text,c integer);create table e(sid text,oid text,c integer);create table o(id text primary key,c integer)');
  const s=db.prepare('insert into s values(?,?,?)'),e=db.prepare('insert into e values(?,?,?)'),
   o=db.prepare('insert into o values(?,?)');
  for(const r of sources)s.run(r.id,r.group,r.cents);
  for(const r of edges)e.run(r.sourceId,r.outputId,r.cents);
  for(const r of outputs)o.run(r.id,r.cents);
  const count=sql=>db.prepare('select count(*) n from ('+sql+')').get().n;
  return {
   unknownSources:count('select 1 from e left join s on s.id=e.sid where s.id is null'),
   unknownOutputs:count('select 1 from e left join o on o.id=e.oid where o.id is null'),
   duplicateContributions:db.prepare('select coalesce(sum(n-1),0) n from (select count(*) n from e group by sid)').get().n,
   wrongGroup:count('select 1 from e join s on s.id=e.sid where s.g!=e.oid'),
   wrongContribution:count('select 1 from e join s on s.id=e.sid where s.c!=e.c'),
   missingSources:count('select 1 from s where not exists(select 1 from e where sid=s.id)'),
   missingOutputs:count('select distinct g from s where not exists(select 1 from o where id=s.g)'),
   unexpectedOutputs:count('select 1 from o where not exists(select 1 from s where g=o.id)'),
   wrongTotals:count('select g from s join o on o.id=s.g group by g having sum(s.c)!=o.c'),
   edgeTotalMismatches:count('select 1 from o where o.c!=coalesce((select sum(c) from e where oid=o.id),0)')
  };
 }finally{db.close();}
}
export function runProvenanceChallenge({cases=600,seed=89341}={}){
 if(!Number.isInteger(cases)||cases<1||cases>10000||!Number.isInteger(seed)||seed<0||seed>0xffffffff)
  throw Error('Invalid challenge settings');
 let state=seed;
 const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n);};
 const families=['clean','offset','duplicate','misroute','unknown source','unknown output','missing output','wrong total','extra output','omit'];
 const results=Object.fromEntries(families.map(f=>[f,{cases:0,flagged:0,totalsMasked:0}]));
 const mismatches=[];
 for(let i=0;i<cases;i++){
  const family=families[i%families.length],n=4+rand(37),groups=2+rand(Math.min(5,n-2));
  const sources=Array.from({length:n},(_,j)=>({id:'s'+j,group:'g'+(j%groups),cents:rand(20001)-10000}));
  const edges=sources.map(s=>({sourceId:s.id,outputId:s.group,cents:s.cents}));
  const totals=new Map();
  for(const s of sources)totals.set(s.group,(totals.get(s.group)??0)+s.cents);
  const outputs=[...totals].map(([id,cents])=>({id,cents}));
  if(family==='offset'){const delta=1+rand(1000);edges[0].cents+=delta;edges[groups].cents-=delta;}
  if(family==='duplicate')edges.push({...edges[0]});
  if(family==='misroute')edges[0].outputId=outputs.find(o=>o.id!==edges[0].outputId)?.id??'other';
  if(family==='unknown source')edges[0].sourceId='unknown';
  if(family==='unknown output')edges[0].outputId='unknown';
  if(family==='missing output')outputs.pop();
  if(family==='wrong total')outputs[0].cents++;
  if(family==='extra output')outputs.push({id:'extra',cents:0});
  if(family==='omit')edges.shift();
  const input={sources,edges,outputs},product=auditSumProvenance(input),sql=sqlProvenanceCounts(input);
  if(JSON.stringify(product.counts)!==JSON.stringify(sql)&&
   Object.keys(sql).some(k=>product.counts[k]!==sql[k]))
   mismatches.push({case:i,family,product:product.counts,sql});
  results[family].cases++;results[family].flagged+=Number(product.requiresHumanReview);
  results[family].totalsMasked+=Number(product.totalsMaskLineageIssues);
 }
 return {scope:'Seeded synthetic differential check against independently expressed SQLite counts. No production outcomes.',seed,cases,results,
  mismatches:mismatches.slice(0,20),mismatchCount:mismatches.length};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const result=runProvenanceChallenge();
 if(process.argv.includes('--save'))await writeFile(new URL('./PROVENANCE-DIFFERENTIAL-EVIDENCE.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result,null,2));if(result.mismatchCount)process.exitCode=1;
}
