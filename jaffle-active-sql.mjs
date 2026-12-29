import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {diagnoseCents,hypotheses,optimalFixedSchedule,predictCents} from './active-sql-diagnosis.mjs';

// Fixed local mutations of a pinned upstream query. No caller SQL is accepted.
const expressions={
 identity:'amount / 100.0',tenfold:'amount / 10.0',hundredth:'amount / 10000.0',
 tenth:'amount / 1000.0',plus100:'amount / 100.0 + 1',minus100:'amount / 100.0 - 1',
 round_dollar:'round(amount / 100.0)',floor_dollar:'cast(amount / 100.0 as integer)',
 cap1000:'min(amount, 1000) / 100.0',zero:'0',double:'amount * 2 / 100.0',
 threshold:'case when amount >= 1500 then amount / 100.0 else 0 end',
 unknown_validation:'case when amount = 1777 then 0 else amount / 100.0 end',
 unknown_holdout:'case when amount = 1234 then 0 else amount / 100.0 end',
 unknown_offset:'amount / 100.0 + 0.37',unknown_curve:'cast(amount * amount / 100.0 as integer) / 100.0'
};
for(const threshold of [500,1000,1500,2000,2500])for(const factor of [0,2,3])
 expressions['gate_'+threshold+'_'+factor]=
  'case when amount >= '+threshold+' then amount * '+factor+' / 100.0 else amount / 100.0 end';
const bytes=readFileSync(new URL('./vendor/jaffle-shop/models-staging-stg_payments.sql',import.meta.url));
const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if(sha!=='700cf7f4f657b7c42c679699d0005f97cec52f4b')throw Error('Pinned SQL changed');
const source=bytes.toString('utf8').replace(/\{#-?[\s\S]*?-?#\}/g,'')
 .replace("{{ ref('raw_payments') }}",'raw_payments');
if(/[{}]/.test(source)||source.split('amount / 100').length!==2)throw Error('Unsupported pinned SQL');
export function withJaffleScenario(id,run){
 if(!Object.hasOwn(expressions,id)||typeof run!=='function')throw Error('Unknown Jaffle scenario');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table raw_payments(id integer primary key,order_id integer,payment_method text,amount real)');
  const insert=db.prepare('insert into raw_payments values(1,1,\'test\',?)');
  const stage=source.replace('amount / 100',expressions[id]);
  const query=db.prepare('select cast(round(amount * 100) as integer) cents from ('+stage+')');
  const observe=input=>{
   if(!Number.isSafeInteger(input)||input<0||input>3000)throw Error('Invalid cents input');
   db.exec('delete from raw_payments');insert.run(input);
   const cents=query.get()?.cents;
   if(!Number.isSafeInteger(cents))throw Error('Invalid cents output');
   return cents;
  };
  // One read-only SQL statement per bounded batch. The same pinned stage
  // expression runs against a generated relation with one row per input.
  const batchStage=stage.replace('from raw_payments',
   "from (select x as id,x as order_id,'test' as payment_method,cast(x as real) as amount from inputs)");
  if(batchStage===stage)throw Error('Missing batch source');
  const batch=db.prepare('with recursive inputs(x) as (select ? union all select x+1 from inputs where x<?) '+
   'select payment_id as input,cast(round(amount * 100) as integer) as cents from ('+batchStage+') order by payment_id');
  observe.batch=(lo,hi)=>{
   if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<0||hi>3000||hi<lo||hi-lo>=128)
    throw Error('Invalid batch range');
   const rows=batch.all(lo,hi);
   if(rows.length!==hi-lo+1||rows.some((r,i)=>r.input!==lo+i||!Number.isSafeInteger(r.cents)))
    throw Error('Invalid batch output');
   return rows.map(r=>r.cents);
  };
  return run(observe);
 }finally{db.close();}
}
export function runJaffleActiveStudy(){
 const rows=[];
 for(const budget of [1,2,3]){
  const fixedInputs=optimalFixedSchedule(budget).inputs;
  for(const id of Object.keys(expressions))for(const policy of ['adaptive','fixed']){
   const result=withJaffleScenario(id,observe=>diagnoseCents(observe,{budget,policy,fixedInputs}));
   const known=hypotheses.includes(id);
   rows.push({budget,id,policy,known,state:result.state,candidate:result.candidate??null,
    correct:known&&result.state==='candidate'&&result.candidate===id,
    calls:result.trace.length});
  }
 }
 const summary=[];
 for(const budget of [1,2,3])for(const policy of ['adaptive','fixed']){
  const all=rows.filter(r=>r.budget===budget&&r.policy===policy),known=all.filter(r=>r.known),
   unknown=all.filter(r=>!r.known);
  summary.push({budget,policy,knownCorrect:known.filter(r=>r.correct).length,knownTotal:known.length,
   knownMeanCalls:known.reduce((s,r)=>s+r.calls,0)/known.length,
   unknownAbstained:unknown.filter(r=>r.state==='abstain').length,unknownTotal:unknown.length,
   unsupportedCandidates:unknown.filter(r=>r.state==='candidate').map(r=>r.id)});
 }
 return {scope:'Transfer check through pinned Jaffle staging SQL executed in SQLite with REAL source amounts and fixed local mutations. A wrapper rounds dollar output to integer cents. The mutation family is shared with the declared hypotheses. No dbt or DuckDB execution and no independent incident labels.',
  summary,rows};
}
export function verifyJaffleHypotheses(){
 let checked=0,mismatchCount=0;const examples=[];
 for(const id of hypotheses)withJaffleScenario(id,observe=>{
  for(let input=0;input<=3000;input++){
   const actual=observe(input),expected=predictCents(id,input);checked++;
   if(actual!==expected){
    mismatchCount++;
    if(examples.length<20)examples.push({id,input,actual,expected});
   }
  }
 });
 return {scope:'Exhaustive comparison of declared predictions to fixed Jaffle SQL mutations for integer inputs 0 through 3000. The SQL wrapper rounds output to cents. This does not cover unlisted transformations.',
  hypotheses:hypotheses.length,checked,mismatchCount,examples};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=runJaffleActiveStudy();
 if(process.argv.includes('--write'))writeFileSync(new URL('./JAFFLE-ACTIVE-STUDY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
 if(process.argv.includes('--verify-domain')){
  const domain=verifyJaffleHypotheses();
  if(process.argv.includes('--write'))writeFileSync(new URL('./JAFFLE-ACTIVE-DOMAIN.json',import.meta.url),JSON.stringify(domain,null,2)+'\n');
  console.log(JSON.stringify(domain,null,2));if(domain.mismatchCount)process.exitCode=1;
 }else console.log(JSON.stringify(report.summary,null,2));
}
