import {DatabaseSync} from 'node:sqlite';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {reviewPaymentBoundary} from './payment-boundary.mjs';

// Independent SQL expression of a closed one-to-one snapshot comparison.
export function sqlDifferenceCount(expected,actual){
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table a(id text primary key,c integer);create table b(id text primary key,c integer)');
  const a=db.prepare('insert into a values(?,?)'),b=db.prepare('insert into b values(?,?)');
  for(const r of expected)a.run(r.id,r.cents);
  for(const r of actual)b.run(r.id,r.cents);
  return db.prepare(`select count(*) n from (
   select a.id from a left join b on a.id=b.id where b.id is null or a.c!=b.c
   union all select b.id from b left join a on a.id=b.id where a.id is null
  )`).get().n;
 }finally{db.close();}
}
export function runBoundaryStudy(cases=600,seed=93821){
 if(!Number.isInteger(cases)||cases<1||cases>5000||!Number.isInteger(seed)||seed<0||seed>0xffffffff)
  throw Error('Invalid study settings');
 let state=seed;
 const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n);};
 const families=['clean','source value','output value','both','source missing','output extra','no reference'];
 const counts=Object.fromEntries(families.map(f=>[f,{cases:0,matchingSql:0}]));
 const mismatches=[];
 for(let i=0;i<cases;i++){
  const family=families[i%families.length];
  const reference=Array.from({length:3+rand(30)},(_,j)=>({id:'p'+j,cents:rand(100000)}));
  const source=reference.map(r=>({...r})),output=()=>source.map(r=>({...r}));
  if(['source value','both'].includes(family))source[0].cents++;
  if(family==='source missing')source.pop();
  const out=output();
  if(['output value','both'].includes(family))out[1].cents++;
  if(family==='output extra')out.push({id:'extra',cents:7});
  const snap=rows=>({asOf:'fixture',rows});
  const packet={contract:'one-to-one-cents',source:snap(source),output:snap(out),
   reference:family==='no reference'?null:snap(reference)};
  const result=reviewPaymentBoundary(packet);
  const expected={source:packet.reference?sqlDifferenceCount(reference,source):null,
   transform:sqlDifferenceCount(source,out)};
  const match=result.counts.source===expected.source&&result.counts.transform===expected.transform;
  counts[family].cases++;counts[family].matchingSql+=Number(match);
  if(!match)mismatches.push({case:i,family,expected,actual:result.counts});
 }
 return {scope:'Seeded synthetic closed-snapshot comparison against SQLite. Does not measure real incident accuracy or reference authenticity.',
  cases,seed,counts,mismatchCount:mismatches.length,mismatches:mismatches.slice(0,20)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=runBoundaryStudy();
 if(process.argv.includes('--write'))writeFileSync(new URL('./PAYMENT-BOUNDARY-STUDY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
 if(report.mismatchCount)process.exitCode=1;
}
