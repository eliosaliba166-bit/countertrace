import {models,joinCanaryCatalog,planAutonomousJoin,runAutonomousJoin} from './autonomous-join-agent.mjs';
import {executeJoinCanary,localJoinObserver} from './sqlite-join-tool.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const catalog=joinCanaryCatalog();
function snapshots(heldout){
 const p=heldout?'h':'t',row=(rid,orderId,customerId)=>({rid:p+rid,orderId:p+orderId,customerId});
 const a=row('1','one','c1'),b=row('2','one','c1'),c=row('3','two',null),d=row('4','three','missing'),
  e=row('5','four','c2');
 const sets=heldout?[[e,a],[c,e],[b,e,a],[d,b,c,a],[e,d,c],[b,a,d,e]]:
  [[a,e],[a,c],[a,b],[a,b,c],[a,b,d]];
 return sets.map(orders=>({orders,customers:[{id:'c1'},{id:'c2'}]}));
}
function cases(heldout){
 return snapshots(heldout).flatMap((s,i)=>models.map(model=>({name:i+'-'+model,model,
  snapshot:{...s,joined:executeJoinCanary(model,s).map(rid=>({rid}))}})));
}
function fixedRun(c,schedule,budget=2){
 let observations=[],plan=planAutonomousJoin(c.snapshot,observations,budget),rows=0;
 for(const check of schedule){
  if(plan.state!=='propose')break;
  observations.push({caseHash:plan.caseHash,checkId:check.checkId,ids:executeJoinCanary(c.model,check)});
  rows+=check.orders.length;plan=planAutonomousJoin(c.snapshot,observations,budget);
 }
 return {state:plan.state,candidate:plan.state==='candidate'?plan.compatible[0]:null,calls:observations.length,rows};
}
function summarize(rows){
 return {cases:rows.length,correct:rows.filter(r=>r.candidate===r.model).length,
  wrong:rows.filter(r=>r.candidate&&r.candidate!==r.model).length,
  abstained:rows.filter(r=>!r.candidate).length,
  calls:rows.reduce((s,r)=>s+r.calls,0),inputRows:rows.reduce((s,r)=>s+r.rows,0)};
}
export async function evaluateAutonomousJoin(){
 const training=cases(false);let best=null;
 // Exhaustively choose a fixed two-check schedule on the training cases.
 for(const a of catalog)for(const b of catalog){
  if(a.checkId===b.checkId)continue;
  const s=summarize(training.map(c=>({...fixedRun(c,[a,b]),model:c.model})));
  if(!best||s.correct>best.summary.correct||s.correct===best.summary.correct&&
   (s.inputRows<best.summary.inputRows||s.inputRows===best.summary.inputRows&&s.calls<best.summary.calls))
   best={schedule:[a,b],summary:s};
 }
 const rows=[];
 for(const c of cases(true)){
  const result=await runAutonomousJoin(c.snapshot,localJoinObserver(c.model),{budget:2});
  const adaptive={state:result.state,candidate:result.state==='candidate'?result.compatible[0]:null,
   calls:result.observations.length,rows:result.observations.reduce((s,o)=>s+catalog.find(x=>x.checkId===o.checkId).orders.length,0)};
  rows.push({name:c.name,model:c.model,adaptive,fixed:fixedRun(c,best.schedule)});
 }
 const unknown=[];
 for(const s of snapshots(true))for(const model of ['drop-on-duplicate','nonnull-only']){
  const snapshot={...s,joined:executeJoinCanary(model,s).map(rid=>({rid}))};
  const r=await runAutonomousJoin(snapshot,localJoinObserver(model),{budget:2});
  unknown.push({model,state:r.state,compatible:r.compatible,calls:r.observations.length});
 }
 return {scope:'Controlled local SQLite behaviors. Fixed schedule optimized on separate initial snapshots. Both policies use two checks including confirmation. Input rows are a cost proxy. The finite behavior catalog and synthetic cases cannot establish production accuracy.',
  trainingCases:training.length,fixedSchedule:best.schedule.map(c=>c.checkId),
  summary:{adaptive:summarize(rows.map(r=>({...r.adaptive,model:r.model}))),
   fixed:summarize(rows.map(r=>({...r.fixed,model:r.model}))),
   unknown:{cases:unknown.length,abstained:unknown.filter(r=>r.state!=='candidate').length,
    compatibleButUnlisted:unknown.filter(r=>r.state==='candidate').length}},unknown,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const r=await evaluateAutonomousJoin(),path=new URL('./AUTONOMOUS-JOIN-EVIDENCE.json',import.meta.url);
 if(process.argv.includes('--save'))await writeFile(path,JSON.stringify(r,null,2)+'\n');
 else if(JSON.stringify(JSON.parse(await readFile(path,'utf8')))!==JSON.stringify(r))throw Error('Stale evidence');
 console.log(JSON.stringify(r.summary,null,2));
}
