import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {relationalFixture,families} from './relational-fixture.mjs';
import {triageRelational} from './relational-triage.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
export const studyKinds=['upstream null reference','upstream orphan reference','duplicate business key',
 'valid source absent after join','unknown output record','duplicate output record','invalid source included after join'];
const expected={clean:[],null:[studyKinds[0]],orphan:[studyKinds[1]],duplicate:[studyKinds[2]],
 'join dropout':[studyKinds[3]],mixed:[studyKinds[0],studyKinds[3]]};

// Independent SQL baseline. It receives snapshots only, without injection labels.
export function relationalSqlEvidence({orders,customers,joined}){
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table o(rid text primary key,oid text,cid text);create table c(id text primary key);create table j(rid text);');
  const o=db.prepare('insert into o values(?,?,?)'),c=db.prepare('insert into c values(?)'),j=db.prepare('insert into j values(?)');
  db.exec('begin');
  for(const r of orders)o.run(r.rid,r.orderId,r.customerId);
  for(const r of customers)c.run(r.id);
  for(const r of joined)j.run(r.rid);
  db.exec('commit;create index joined_rid on j(rid);create index order_oid on o(oid)');
  const queries=[
   'select rid from o where cid is null order by rid',
   'select o.rid from o left join c on c.id=o.cid where o.cid is not null and c.id is null order by o.rid',
   'select min(rid) rid from o group by oid having count(*)>1 order by rid',
   'select o.rid from o join c on c.id=o.cid where not exists(select 1 from j where j.rid=o.rid) order by o.rid',
   'select distinct j.rid from j left join o on o.rid=j.rid where o.rid is null order by j.rid',
   'select rid from j group by rid having count(*)>1 order by rid',
   'select distinct j.rid from j join o on o.rid=j.rid left join c on c.id=o.cid where c.id is null order by j.rid'
  ];
  return queries.flatMap((sql,i)=>{
   const rows=db.prepare(sql).all();return rows.length?[{kind:studyKinds[i],count:rows.length,
    witnesses:rows.slice(0,12).map(r=>r.rid)}]:[];
  });
 }finally{db.close();}
}
export function makeBlindStudy(seed=492731){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid study seed');
 const studyId=hash('countertrace-relational-study-v1:'+seed).slice(0,20);
 const tasks=[];
 for(const [familyIndex,family] of families.entries())for(let variant=0;variant<3;variant++){
  const caseSeed=(seed+familyIndex*1009+variant*7919)>>>0;
  const {snapshot}=relationalFixture(family,caseSeed),product=triageRelational(snapshot);
  const sql=relationalSqlEvidence(snapshot);
  const normalized=product.findings.map(({kind,count,witnesses})=>({kind,count,witnesses}));
  if(JSON.stringify(sql)!==JSON.stringify(normalized)||
   JSON.stringify(sql.map(f=>f.kind))!==JSON.stringify(expected[family]))
   throw Error('Study fixture or SQL parity failed');
  tasks.push({id:hash(studyId+':'+familyIndex+':'+variant).slice(0,16),variant,family,snapshot,product,sql});
 }
 let state=seed;
 for(let i=tasks.length-1;i>0;i--){
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  const j=Math.floor(state/4294967296*(i+1));[tasks[i],tasks[j]]=[tasks[j],tasks[i]];
 }
 const conditions=['raw','sql','countertrace'],packets=[],slots=[];
 for(let slot=0;slot<3;slot++){
  const key=[],view=[];
  for(const task of tasks){
   const condition=conditions[(families.indexOf(task.family)+task.variant+slot)%3];
   key.push({id:task.id,condition,kinds:expected[task.family],decision:task.family==='clean'?'complete':'review'});
   const evidence=condition==='raw'?{type:'records',snapshot:task.snapshot}:
    condition==='sql'?{type:'summary',findings:task.sql}:
     {type:'summary',findings:task.product.findings,advice:{
      ambiguous:task.product.ambiguous,lead:task.product.suggestedLead,stage:task.product.firstStage}};
   view.push({id:task.id,evidence});
  }
  slots.push(key);packets.push({schemaVersion:1,studyId,slot,kinds:studyKinds,tasks:view});
 }
 return {packets,key:{schemaVersion:1,studyId,seed,slots}};
}
const median=xs=>{const s=[...xs].sort((a,b)=>a-b),n=s.length;return n?(n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2):null;};
export function scoreBlindStudy(key,sessions){
 if(key?.schemaVersion!==1||!Array.isArray(key.slots)||key.slots.length!==3||
  !Array.isArray(sessions)||!sessions.length||sessions.length>1000)throw Error('Invalid study or sessions');
 const seen=new Set(),rows=[],perSession=[];
 for(const session of sessions){
  if(session?.schemaVersion!==1||session.studyId!==key.studyId||![0,1,2].includes(session.slot)||
   typeof session.sessionId!=='string'||!session.sessionId.length||session.sessionId.length>100||
   seen.has(session.sessionId)||!Array.isArray(session.answers)||session.answers.length!==18)
   throw Error('Invalid or duplicate session');
  seen.add(session.sessionId);
  const sessionRows=[];
  for(const [i,task] of key.slots[session.slot].entries()){
   const a=session.answers[i];
   if(!a||a.id!==task.id||!Array.isArray(a.kinds)||a.kinds.length>studyKinds.length||
    new Set(a.kinds).size!==a.kinds.length||a.kinds.some(k=>!studyKinds.includes(k))||
    !['review','complete'].includes(a.decision)||!Number.isFinite(a.elapsedMs)||a.elapsedMs<0||a.elapsedMs>86400000)
    throw Error('Invalid study answer');
   const correct=a.decision===task.decision&&JSON.stringify([...a.kinds].sort())===JSON.stringify([...task.kinds].sort());
   const row={id:task.id,condition:task.condition,correct,elapsedMs:a.elapsedMs};
   rows.push(row);sessionRows.push(row);
  }
  perSession.push({slot:session.slot,rows:sessionRows});
 }
 const conditions=Object.fromEntries(['raw','sql','countertrace'].map(c=>{
  const r=rows.filter(a=>a.condition===c),correct=r.filter(a=>a.correct);
  return [c,{attempts:r.length,correct:correct.length,accuracy:correct.length/r.length,
   medianCorrectMs:median(correct.map(a=>a.elapsedMs))}];
 }));
 const matched=Object.fromEntries(['raw','sql'].map(c=>{
  const differences=[];
  for(const id of new Set(rows.map(r=>r.id))){
   const b=rows.filter(r=>r.id===id&&r.condition===c&&r.correct).map(r=>r.elapsedMs);
   const p=rows.filter(r=>r.id===id&&r.condition==='countertrace'&&r.correct).map(r=>r.elapsedMs);
   if(b.length&&p.length)differences.push(median(b)-median(p));
  }
  return [c,{eligibleTasks:differences.length,totalTasks:18,medianTimeSavedMs:median(differences)}];
 }));
 const slots=[0,1,2].map(s=>perSession.filter(x=>x.slot===s));
 const accuracyDifference=Object.fromEntries(['raw','sql'].map(c=>[c,conditions.countertrace.accuracy-conditions[c].accuracy]));
 let uncertainty=null;
 if(slots.every(s=>s.length>=2)){
  let seed=key.seed>>>0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const draws={raw:[],sql:[]};
  for(let i=0;i<1000;i++){
   const sample=slots.flatMap(group=>group.map(()=>group[Math.floor(random()*group.length)]));
   const correct={raw:0,sql:0,countertrace:0},count={raw:0,sql:0,countertrace:0};
   for(const s of sample)for(const r of s.rows){count[r.condition]++;correct[r.condition]+=Number(r.correct);}
   for(const c of ['raw','sql'])draws[c].push(correct.countertrace/count.countertrace-correct[c]/count[c]);
  }
  uncertainty=Object.fromEntries(['raw','sql'].map(c=>{
   const values=draws[c].sort((a,b)=>a-b);
   return [c,[values[Math.floor(.025*(values.length-1))],values[Math.floor(.975*(values.length-1))]]];
  }));
 }
 return {scope:'Self-reported synthetic task study. Correctness is recomputed. Timing, independence and assignment are unverified. No production inference.',
  sessions:sessions.length,slots:slots.map(s=>s.length),conditions,accuracyDifference,matched,
  exploratoryAccuracyIntervals:uncertainty,intervalNote:'Whole-session bootstrap within slot, 1000 replicates. Requires two sessions per slot. Independence is unverified.'};
}
