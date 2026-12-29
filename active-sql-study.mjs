import {DatabaseSync} from 'node:sqlite';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {diagnoseCents,hypotheses,optimalFixedSchedule} from './active-sql-diagnosis.mjs';

// Independent SQL implementations. Only these fixed expressions are executed.
const expressions={
 identity:'x',tenfold:'10*x',hundredth:'round((x/10000.0)*100)',tenth:'round((x/1000.0)*100)',
 plus100:'x+100',minus100:'x-100',round_dollar:'round(x/100.0)*100',
 floor_dollar:'cast(x/100.0 as integer)*100',cap1000:'min(x,1000)',zero:'0',double:'2*x',
 threshold:'case when x>=1500 then x else 0 end',
 unknown_validation:'case when x=1777 then 0 else x end',
 unknown_holdout:'case when x=1234 then 0 else x end',
 unknown_offset:'x+37',unknown_curve:'(x*x)/100'
};
for(const boundary of [500,1000,1500,2000,2500])for(const multiplier of [0,2,3])
 expressions['gate_'+boundary+'_'+multiplier]=
  'case when x >= '+boundary+' then x * '+multiplier+' else x end';
export function withSqlScenario(id,run){
 if(!Object.hasOwn(expressions,id)||typeof run!=='function')throw Error('Unknown SQL scenario');
 const db=new DatabaseSync(':memory:');
 try{
  const statement=db.prepare('select cast(('+expressions[id]+') as integer) y from (select ? as x)');
  return run(input=>{
   if(!Number.isSafeInteger(input)||input<0||input>3000)throw Error('Invalid probe input');
   return statement.get(input).y;
  });
 }finally{db.close();}
}
export function runActiveSqlStudy(){
 const db=new DatabaseSync(':memory:');
 try{
  const statements=Object.fromEntries(Object.entries(expressions).map(([id,expr])=>
   [id,db.prepare('select cast(('+expr+') as integer) y from (select ? as x)')]));
  const rows=[];
  for(const budget of [1,2,3]){
   const schedule=optimalFixedSchedule(budget);
   for(const id of Object.keys(expressions)){
    for(const policy of ['adaptive','fixed']){
     const result=diagnoseCents(x=>statements[id].get(x).y,{budget,policy,fixedInputs:schedule.inputs});
     const known=hypotheses.includes(id);
     rows.push({budget,id,known,policy,state:result.state,candidate:result.candidate??null,
      correct:known&&result.state==='candidate'&&result.candidate===id,
      unsupportedCandidate:!known&&result.state==='candidate',
      selectionCalls:result.trace.filter(t=>t.phase==='selection').length,
      validationCalls:result.trace.filter(t=>t.phase==='validation').length,
      trace:result.trace});
    }
   }
  }
  const summary=[];
  for(const budget of [1,2,3])for(const policy of ['adaptive','fixed']){
   const all=rows.filter(r=>r.budget===budget&&r.policy===policy);
   const known=all.filter(r=>r.known),unknown=all.filter(r=>!r.known);
   const calls=r=>r.selectionCalls+r.validationCalls;
   summary.push({budget,policy,knownCorrect:known.filter(r=>r.correct).length,knownTotal:known.length,
    knownMeanCalls:known.reduce((s,r)=>s+calls(r),0)/known.length,
    unknownAbstained:unknown.filter(r=>r.state==='abstain').length,unknownTotal:unknown.length,
    unsupportedCandidates:unknown.filter(r=>r.unsupportedCandidate).map(r=>r.id)});
  }
  return {scope:'Controlled SQLite expressions over integer cents 0–3000. The finite hypotheses and uniform prior are declared in advance. Both policies use the same validation inputs and selection budget. Fixed schedules exhaustively maximize singleton identification, then minimize selection calls and remaining log-cardinality. Adaptive selection uses a finite-horizon decision tree. Unknown expressions test limited coverage. No production accuracy or universal correctness is established.',
   hypotheses,summary,rows};
 }finally{db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=runActiveSqlStudy();
 if(process.argv.includes('--write'))writeFileSync(new URL('./ACTIVE-SQL-STUDY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report.summary,null,2));
}
