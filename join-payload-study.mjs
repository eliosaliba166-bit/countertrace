import {DatabaseSync} from 'node:sqlite';
import {auditJoinPayload} from './join-payload-audit.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export const payloadModes=['clean','amount','customer','both','structure','mixed'];
export function payloadFixture(seed){
 let state=seed>>>0;
 const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n);};
 const customers=Array.from({length:5},(_,i)=>({id:'c'+i}));
 const orders=Array.from({length:8+rand(15)},(_,i)=>({rid:'r'+i,orderId:'o'+i,
  customerId:'c'+rand(5),amountCents:String(rand(20000)-500)}));
 const joined=orders.map(({rid,customerId,amountCents})=>({rid,customerId,amountCents}));
 const mode=payloadModes[(seed>>>0)%payloadModes.length];
 const target=rand(joined.length),row=joined[target];
 if(['amount','both','mixed'].includes(mode))row.amountCents=String(Number(row.amountCents)+1+rand(100));
 if(['customer','both','mixed'].includes(mode))row.customerId='c'+((Number(row.customerId.slice(1))+1+rand(4))%5);
 if(['structure','mixed'].includes(mode)){
  joined.push({...joined[0]});joined.splice(2,1);
  joined.push({rid:'unknown',customerId:'c0',amountCents:'0'});
 }
 return {orders,customers,joined};
}
// Independent SQLite null-safe comparison of known source IDs.
export function sqlitePayloadOracle(snapshot){
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table o(rid text primary key,cid text,cents text);create table j(rid text,cid text,cents text)');
  const o=db.prepare('insert into o values(?,?,?)'),j=db.prepare('insert into j values(?,?,?)');
  for(const r of snapshot.orders)o.run(r.rid,r.customerId,BigInt(r.amountCents).toString());
  for(const r of snapshot.joined)j.run(r.rid,r.customerId,BigInt(r.amountCents).toString());
  const n=db.prepare(`select count(*) n,coalesce(sum(j.cid is not o.cid),0) c,
   coalesce(sum(j.cents is not o.cents),0) a from j join o on j.rid=o.rid
   where j.cid is not o.cid or j.cents is not o.cents`).get();
  return {mismatchedRows:n.n,customerMismatch:n.c,amountMismatch:n.a};
 }finally{db.close();}
}
export function runPayloadStudy(n=600){
 if(!Number.isInteger(n)||n<1||n>5000)throw Error('Invalid case count');
 let affected=0,structurallyCleanButCorrupt=0,rows=0;
 const modes=Object.fromEntries(payloadModes.map(m=>[m,{cases:0,payloadAffected:0,structureReview:0}]));
 for(let i=0;i<n;i++){
  const snapshot=payloadFixture(719300+i),report=auditJoinPayload(snapshot),oracle=sqlitePayloadOracle(snapshot);
  for(const k of Object.keys(oracle))if(report.payload[k]!==oracle[k])throw Error('Oracle mismatch at '+i+' '+k);
  const mode=payloadModes[((719300+i)>>>0)%payloadModes.length];
  modes[mode].cases++;if(report.structure.state==='review')modes[mode].structureReview++;
  if(oracle.mismatchedRows){modes[mode].payloadAffected++;affected++;rows+=oracle.mismatchedRows;
   if(report.structure.state==='no observed violation')structurallyCleanButCorrupt++;}
 }
 return {scope:'Locally generated snapshots and independent SQLite field comparison. No production or operator outcomes.',
  seeds:'719300 + index',cases:n,oracleMatches:n,affected,structurallyCleanButCorrupt,rows,modes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=runPayloadStudy(),path=new URL('./JOIN-PAYLOAD-EVIDENCE.json',import.meta.url);
 if(process.argv.includes('--save'))await writeFile(path,JSON.stringify(report,null,2)+'\n');
 else if(JSON.stringify(JSON.parse(await readFile(path,'utf8')))!==JSON.stringify(report))throw Error('Stale evidence');
 console.log(JSON.stringify(report,null,2));
}
