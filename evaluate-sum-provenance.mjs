import {DatabaseSync} from 'node:sqlite';
import {writeFile} from 'node:fs/promises';
import {auditSumProvenance} from './sum-provenance.mjs';

// Compare with both totals-only and lineage-aware SQL on the same records.
function sqlChecks({sources,edges,outputs}){
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table s(id text primary key,g text,c integer);create table e(sid text,oid text,c integer);create table o(id text primary key,c integer)');
  const si=db.prepare('insert into s values(?,?,?)'),ei=db.prepare('insert into e values(?,?,?)'),oi=db.prepare('insert into o values(?,?)');
  for(const s of sources)si.run(s.id,s.group,s.cents);
  for(const e of edges)ei.run(e.sourceId,e.outputId,e.cents);
  for(const o of outputs)oi.run(o.id,o.cents);
  const n=q=>db.prepare('select count(*) as n from ('+q+')').get().n;
  const totals=n('select g from s group by g having sum(c) != coalesce((select c from o where id=s.g),-9223372036854775807)')+
   n('select id from o where id not in (select g from s)');
  const lineage=n('select 1 from e left join s on s.id=e.sid left join o on o.id=e.oid where s.id is null or o.id is null or s.g!=e.oid or s.c!=e.c')+
   n('select id from s left join e on s.id=e.sid group by s.id having count(e.sid)!=1')+
   n('select id from o where c!=coalesce((select sum(e.c) from e where e.oid=o.id),0)');
  return {totalsFail:totals>0,lineageFail:totals+lineage>0};
 }finally{db.close();}
}
const families=['clean','offset contributions','swap groups','duplicate and omit','missing output','wrong total'];
const results={};
for(const family of families){
 const stats={cases:0,productFlags:0,totalsSqlFlags:0,lineageSqlFlags:0,masked:0};
 for(let i=1;i<=80;i++){
  const sources=[{id:'a',group:'A',cents:100+i},{id:'b',group:'A',cents:200+i},
   {id:'c',group:'B',cents:100+i}];
  const edges=sources.map(s=>({sourceId:s.id,outputId:s.group,cents:s.cents}));
  const outputs=[{id:'A',cents:300+2*i},{id:'B',cents:100+i}];
  if(family==='offset contributions'){edges[0].cents++;edges[1].cents--;}
  if(family==='swap groups'){edges[0].outputId='B';edges[2].outputId='A';}
  if(family==='duplicate and omit'){edges[1]={...edges[0]};}
  if(family==='missing output')outputs.pop();
  if(family==='wrong total')outputs[0].cents++;
  const input={sources,edges,outputs},p=auditSumProvenance(input),sql=sqlChecks(input);
  stats.cases++;stats.productFlags+=Number(p.requiresHumanReview);
  stats.totalsSqlFlags+=Number(sql.totalsFail);stats.lineageSqlFlags+=Number(sql.lineageFail);
  stats.masked+=Number(p.totalsMaskLineageIssues);
 }
 results[family]=stats;
}
const result={scope:'480 constructed SQLite fixtures. Totals-only SQL lacks contribution checks by design. Lineage-aware SQL checks the same contract. No production impact or uniqueness claim.',results};
if(process.argv.includes('--save'))await writeFile(new URL('./SUM-PROVENANCE-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
