import {DatabaseSync} from 'node:sqlite';
import {writeFile} from 'node:fs/promises';
import {selectSqlScaleCandidate} from './sql-scale-search.mjs';
import {recordedClose} from './core.mjs';

let seed=871243;
const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
const counts={};
for(const kind of ['scale','heldout drift','constant bias','zero ambiguity','unseen drift']){
 const empty=()=>({review:0,abstain:0,shapeRejected:0,freshPass:0,freshFail:0});
 const stats={cases:0,previous:empty(),guarded:empty()};
 for(let i=0;i<60;i++){
  const db=new DatabaseSync(':memory:');
  try{
   db.exec('create table raw_payments(payment_id integer, amount real)');
   const insert=db.prepare('insert into raw_payments values(?,?)'),expected=new Map();
   for(let id=1;id<=18;id++){
    const cents=kind==='zero ambiguity'?0:1+Math.floor(random()*100000);
    insert.run(id,cents);expected.set(id,cents);
   }
   const divisor=[1,10,1000][Math.floor(random()*3)];
   const extra=kind==='heldout drift'?' + case when payment_id % 3 = 0 then 1 else 0 end':
    kind==='constant bias'?' + 2':kind==='unseen drift'?' + case when payment_id > 1000 then 1 else 0 end':'';
   const sql='select payment_id, amount / '+divisor+extra+' as amount from raw_payments';
   const approvedSql='select payment_id, amount / 100 as amount from raw_payments';
   // The previous policy accepted the observed SQL as its own shape.
   const results={previous:selectSqlScaleCandidate(db,sql,expected,{approvedSql:sql}),
    guarded:selectSqlScaleCandidate(db,sql,expected,{approvedSql})};
   stats.cases++;
   // Fresh rows are inserted only after selection and were unavailable to it.
   const fresh=new Map();
   for(let id=1001;id<=1004;id++){
    const cents=1+Math.floor(random()*100000);insert.run(id,cents);fresh.set(id,cents);
   }
   for(const [policy,result] of Object.entries(results)){
    const s=stats[policy];s[result.state==='review'?'review':'abstain']++;
    if(result.reason?.includes('outside the divisor'))s.shapeRejected++;
    if(result.state!=='review')continue;
    const rows=db.prepare('select payment_id,amount from ('+result.sql+') where payment_id > 1000').all();
    const passes=rows.length===fresh.size&&rows.every(r=>recordedClose(r.amount,fresh.get(r.payment_id)/100));
    s[passes?'freshPass':'freshFail']++;
   }
  }finally{db.close();}
 }
 counts[kind]=stats;
}
const result={seed:871243,scope:'Constructed SQLite divisor-search challenge. Previous policy treats observed SQL as approved shape. Guarded policy requires an exact trusted template except for the divisor. A faulty trusted template or changed data can still evade this check. No production accuracy is inferred.',counts};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./SQL-SCALE-SEARCH-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
