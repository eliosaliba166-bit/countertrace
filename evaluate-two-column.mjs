import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {investigateTwoColumn,investigateTwoColumnChallenged,makePairPool} from './two-column-investigator.mjs';
import {sqlCases as cases} from './two-column-sql.mjs';

// Authored SQL mutations, separate from the planner's JS hypotheses. This is
// an exploratory controlled study, not an independently sampled incident set.
const db=new DatabaseSync(':memory:');
const prepare=expr=>db.prepare('with input(a,d) as (select cast(?1 as integer),cast(?2 as integer)) select '+expr+' as y from input');
const reference=prepare('a*(10000-d)/10000');
const value=(stmt,a,d)=>stmt.get(a,d).y;
const boundary=[[0,0],[10000,10000],[10000,0],[0,10000],[1,1],[9999,9999],[5000,5000],
 [1,10000],[10000,1],[4999,2000],[5000,2001],[100,100],[9999,100],[100,9999],[5001,5000],[2000,2000]];
function randomPairs(seed,budget){
 let state=seed>>>0;const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%10001;};
 const pairs=[],used=new Set();
 while(pairs.length<budget){const p=[next(),next()],k=p.join(',');if(!used.has(k)){used.add(k);pairs.push(p);}}
 return pairs;
}
const rows=[];
try{
 for(const [id,sql,witness] of cases){
  const stmt=prepare(sql),fault=witness!==null;
  if(fault&&value(stmt,...witness)===value(reference,...witness))throw Error('Invalid witness '+id);
  for(const budget of [4,8,16]){
   const observe=(a,d)=>value(stmt,a,d);
   const adaptive=investigateTwoColumn(observe,{budget,pool:makePairPool()});
   const challenged=investigateTwoColumnChallenged(observe,{budget,pool:makePairPool()});
   const evaluate=pairs=>pairs.some(([a,d])=>observe(a,d)!==value(reference,a,d));
   const adaptiveDetected=adaptive.observations.some(o=>o.output!==value(reference,o.amount,o.discount));
   const randomHits=Array.from({length:100},(_,i)=>evaluate(randomPairs(i+1,budget))).filter(Boolean).length;
   rows.push({id,budget,fault,witness,adaptiveDetected,adaptiveCalls:adaptive.observations.length,
    challengedDetected:challenged.observations.some(o=>o.output!==value(reference,o.amount,o.discount)),
    challengedCalls:challenged.observations.length,
    adaptiveState:adaptive.state,adaptiveCandidate:adaptive.compatible[0]??null,
    boundaryDetected:evaluate(boundary.slice(0,budget)),randomHits,randomTrials:100});
  }
 }
}finally{db.close();}
const summary=[4,8,16].map(budget=>{
 const subset=rows.filter(r=>r.budget===budget),faults=subset.filter(r=>r.fault),clean=subset.filter(r=>!r.fault);
 return {budget,faults:faults.length,adaptive:faults.filter(r=>r.adaptiveDetected).length,
  challenged:faults.filter(r=>r.challengedDetected).length,
  boundary:faults.filter(r=>r.boundaryDetected).length,randomHits:faults.reduce((s,r)=>s+r.randomHits,0),
  randomTrials:faults.length*100,cleanFalseAlarms:clean.filter(r=>r.adaptiveDetected||r.challengedDetected||r.boundaryDetected||r.randomHits).length,
  adaptiveCalls:subset.reduce((s,r)=>s+r.adaptiveCalls,0),challengedCalls:subset.reduce((s,r)=>s+r.challengedCalls,0)};
});
const sha=b=>createHash('sha256').update(b).digest('hex');
const sources=Object.fromEntries(['evaluate-two-column.mjs','two-column-investigator.mjs','two-column-sql.mjs'].map(n=>[n,sha(readFileSync(new URL(n,import.meta.url)))]));
const report={scope:'Exploratory authored SQLite integer mutations. Detection means an observed violation of the net contract, not root-cause identification. Baselines use the full budget; adaptive can stop early. Random trials are correlated replays. Rare pairs can fall outside the candidate pool. No production generalization.',sources,summary,rows};
const url=new URL('TWO-COLUMN-STUDY.json',import.meta.url),serialized=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(url,serialized);
if(process.argv.includes('--verify')&&readFileSync(url,'utf8')!==serialized)throw Error('Study differs');
console.log(JSON.stringify(summary));
