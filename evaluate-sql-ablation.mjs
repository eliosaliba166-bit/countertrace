// Local synthetic ablation. Compare the actual model gate, SQL guard alone,
// and direct restoration of the trusted template on unseen payment rows.
import {DatabaseSync} from 'node:sqlite';
import {writeFile} from 'node:fs/promises';
import {selectSqlScaleCandidate} from './sql-scale-search.mjs';
import {classifyEvidence} from './fault-model.mjs';
import {recordedClose} from './core.mjs';
import {assessSqlReviewPolicy} from './sql-review-policy.mjs';

const initialSeed=936127;let seed=initialSeed;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const approvedSql='select payment_id, amount / 100 as amount from raw_payments';
const families=['scale','refunds','sparse','constant','zeros','conditional','unseen conditional'];
const counts={};
for(const family of families){
 const stats={cases:0,guardReview:0,modelReview:0,modelVeto:0,policyReview:0,policyVeto:0,guardFreshFailures:0,
  modelFreshFailures:0,policyFreshFailures:0,directTemplateFreshFailures:0,modelStates:{}};
 for(let n=0;n<60;n++){
  const db=new DatabaseSync(':memory:');
  try{
   db.exec('create table raw_payments(payment_id integer primary key, amount real)');
   const put=db.prepare('insert into raw_payments values(?,?)'),expected=new Map();
   const amount=()=>family==='zeros'?0:family==='constant'?500:family==='sparse'&&random()<.9?0:
    (family==='refunds'&&random()<.5?-1:1)*(1+Math.floor(random()*100000));
   for(let id=1;id<=24;id++){const cents=amount();put.run(id,cents);expected.set(id,cents);}
   const divisor=[1,10,1000][Math.floor(random()*3)];
   const extra=family==='conditional'?' + case when payment_id % 2 = 0 then 1 else 0 end':
    family==='unseen conditional'?' + case when payment_id > 1000 then 1 else 0 end':'';
   const sql=`select payment_id, amount / ${divisor}${extra} as amount from raw_payments`;
   const guard=selectSqlScaleCandidate(db,sql,expected,{approvedSql});
   const training=db.prepare('select payment_id,amount from ('+sql+') where payment_id % 3 != 0').all();
   const model=classifyEvidence({a:.01,b:0},{violations:training.filter(r=>
    !recordedClose(r.amount,expected.get(r.payment_id)/100)).length,
    holdout:training.map(r=>({x:expected.get(r.payment_id),observed:r.amount}))});
   const permitted=model.state==='advisory'&&model.label==='scale';
   const policy=assessSqlReviewPolicy({model,selection:guard,approvedSql,
    contract:{a:.01,b:0},trainingRows:training.map(r=>({x:expected.get(r.payment_id),observed:r.amount}))});
   stats.cases++;const key=model.state+':'+(model.label??'none');
   stats.modelStates[key]=(stats.modelStates[key]??0)+1;
   if(guard.state==='review'){
    stats.guardReview++;if(permitted)stats.modelReview++;else stats.modelVeto++;
    if(policy.allowed)stats.policyReview++;else stats.policyVeto++;
   }
   // Fresh rows are unavailable during search and model classification.
   const fresh=new Map();
   for(let id=1001;id<=1012;id++){const cents=amount();put.run(id,cents);fresh.set(id,cents);}
   const passes=query=>{
    const rows=db.prepare('select payment_id,amount from ('+query+') where payment_id > 1000').all();
    return rows.length===fresh.size&&rows.every(r=>fresh.has(r.payment_id)&&recordedClose(r.amount,fresh.get(r.payment_id)/100));
   };
   if(!passes(approvedSql))stats.directTemplateFreshFailures++;
   if(guard.state==='review'&&!passes(guard.sql)){
    stats.guardFreshFailures++;if(permitted)stats.modelFreshFailures++;if(policy.allowed)stats.policyFreshFailures++;
   }
  }finally{db.close();}
 }
 counts[family]=stats;
}
const result={seed:initialSeed,scope:'Constructed SQLite fixtures, 60 per family. The trusted template is correct by construction. Fresh rows test sampled values only. Model permission mirrors the incident scale-advisory gate. No production or independent user outcomes are measured.',counts};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./SQL-ABLATION-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
