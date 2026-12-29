import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {relationalSqlEvidence,studyKinds} from './blind-study.mjs';
import {triageRelational} from './relational-triage.mjs';

// A SQL-only policy over the independently calculated contract findings.
// This deliberately gives the baseline the same contracts as the product.
export function sqlAdvice(snapshot){
 const findings=relationalSqlEvidence(snapshot),db=new DatabaseSync(':memory:');
 try{
  db.exec('create table finding(kind text primary key, stage text, unsafe integer)');
  const insert=db.prepare('insert into finding values(?,?,?)');
  const policy=[
   ['source',0],['source',0],['source',0],['join',0],
   ['join',1],['join',1],['join',1]
  ];
  for(const f of findings){
   const [stage,unsafe]=policy[studyKinds.indexOf(f.kind)];
   insert.run(f.kind,stage,unsafe);
  }
  const row=db.prepare(`select count(*) n, coalesce(max(unsafe),0) unsafe,
   coalesce(max(stage='source'),0) source, min(kind) only_kind from finding`).get();
  return {suggestedLead:row.n===1&&!row.unsafe?row.only_kind:null,
   firstStage:row.source?'source':row.n?'join':null,
   ambiguous:row.n>1||Boolean(row.unsafe)};
 }finally{db.close();}
}

// Mixed, independently randomized mutations. Record ordering also varies.
export function mixedSnapshot(seed){
 let state=seed>>>0;
 const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n);};
 const customers=Array.from({length:3+rand(5)},(_,i)=>({id:'c'+i}));
 const orders=Array.from({length:8+rand(20)},(_,i)=>({
  rid:'r'+i,orderId:'o'+i,customerId:customers[rand(customers.length)].id
 }));
 const mask=rand(128);
 if(mask&1)orders[rand(orders.length)].customerId=null;
 if(mask&2)orders[rand(orders.length)].customerId='missing';
 if(mask&4)orders[rand(orders.length)].orderId=orders[0].orderId;
 const joined=orders.filter(o=>o.customerId!==null&&o.customerId!=='missing').map(o=>({rid:o.rid}));
 if((mask&8)&&joined.length)joined.splice(rand(joined.length),1);
 if(mask&16)joined.push({rid:'unknown'});
 if((mask&32)&&joined.length)joined.push({...joined[rand(joined.length)]});
 if(mask&64)joined.push({rid:orders[rand(orders.length)].rid});
 for(let i=orders.length-1;i>0;i--){const j=rand(i+1);[orders[i],orders[j]]=[orders[j],orders[i]];}
 return {snapshot:{orders,customers,joined},mask};
}

export function auditSqlAdvice(n=400){
 if(!Number.isInteger(n)||n<1||n>5000)throw Error('Invalid case count');
 let matches=0,abstentions=0,lead=0,clean=0;
 const mismatches=[];
 for(let i=0;i<n;i++){
  const {snapshot,mask}=mixedSnapshot(814771+i),product=triageRelational(snapshot),sql=sqlAdvice(snapshot);
  const actual={suggestedLead:product.suggestedLead,firstStage:product.firstStage,ambiguous:product.ambiguous};
  if(JSON.stringify(actual)===JSON.stringify(sql))matches++;
  else mismatches.push({seed:814771+i,mask,actual,sql});
  if(product.state==='no observed violation')clean++;
  else if(product.suggestedLead===null)abstentions++;
  else lead++;
 }
 return {scope:'Synthetic mixed snapshots, same declared contracts and explicit policy. SQL has the same evidence and policy. Agreement measures redundancy, not real incident accuracy or operator benefit.',
  seeds:'814771 + index',cases:n,matches,clean,leads:lead,reviewWithoutLead:abstentions,mismatches};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=auditSqlAdvice(),file=new URL('./SQL-ADVICE-AUDIT.json',import.meta.url);
 if(process.argv.includes('--save'))await writeFile(file,JSON.stringify(report,null,2)+'\n');
 else if(JSON.stringify(JSON.parse(await readFile(file,'utf8')))!==JSON.stringify(report))
  throw Error('Saved SQL advice audit differs');
 console.log(JSON.stringify(report,null,2));
 if(report.mismatches.length)process.exitCode=1;
}
