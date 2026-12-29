import {auditBatchRuns} from './batch.mjs';
import {numericallyClose} from './core.mjs';
const close=(a,b)=>numericallyClose(a,b,Math.max(Math.abs(a),Math.abs(b)));

// Three bounded roles exchange structured evidence. They are deterministic
// software agents, not independent human reviewers or language models.
export function reviewBatchEvidence(runs,contract){
 const report=auditBatchRuns(runs,contract);
 const investigator={status:report.status,violations:report.violations.length,
  conflictingInputs:report.conflicts.length};
 const batches=new Map(),inputs=new Map(),unstable=[];
 let repeats=0;const repeatedKeys=new Set();
 for(const [index,run] of runs.entries()){
  const key=JSON.stringify(run.inputs),prior=batches.get(key);
  if(prior){
   repeats++;repeatedKeys.add(key);
   if(run.outputs.some((y,i)=>!close(y,prior.outputs[i])))unstable.push([prior.index,index]);
  }else batches.set(key,{index,outputs:run.outputs});
  for(const [position,input] of run.inputs.entries()){
   if(!inputs.has(input))inputs.set(input,[]);
   inputs.get(input).push({key,index,position,output:run.outputs[position]});
  }
 }
 let crossContext=null;
 for(const [input,rows] of inputs){
  for(let i=0;i<rows.length&&!crossContext;i++)for(let j=i+1;j<rows.length;j++){
   if(rows[i].key!==rows[j].key&&!close(rows[i].output,rows[j].output)){
    crossContext={input,firstRun:rows[i].index,secondRun:rows[j].index,
     outputs:[rows[i].output,rows[j].output]};break;
   }
  }
  if(crossContext)break;
 }
 const skeptic={repeatedBatches:repeats,unstable,crossContext,
  investigatorAgrees:report.unstableRuns.length===unstable.length};
 let state,reason;
 if(!skeptic.investigatorAgrees||unstable.length){
  state='abstain';reason='Repeated identical batches disagree';
 }else if(!repeats){
  state='abstain';reason='No repeated batch to check stability';
 }else if(investigator.conflictingInputs&&!crossContext){
  state='abstain';reason='Conflict lacks a distinct batch context';
 }else if(crossContext&&!repeatedKeys.has(JSON.stringify(runs[crossContext.firstRun].inputs))&&
  !repeatedKeys.has(JSON.stringify(runs[crossContext.secondRun].inputs))){
  state='abstain';reason='Neither conflicting batch was repeated';
 }else if(!crossContext&&investigator.violations&&
  !report.violations.some(row=>repeatedKeys.has(JSON.stringify(runs[row.runIndex].inputs)))){
  state='abstain';reason='No violating batch was repeated';
 }else if(crossContext||investigator.violations){
  state='review';reason='Stable sampled discrepancy needs human review';
 }else{
  state='complete';reason='Repeated sampled outputs match the contract';
 }
 return {report,roles:{investigator,skeptic,arbiter:{state,reason,requiresHumanApproval:state!=='complete'}},
  scope:'Deterministic local evidence review. Stability is checked only for repeated batches.'};
}
