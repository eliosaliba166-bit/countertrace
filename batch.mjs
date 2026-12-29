// Batch checks require a pointwise contract. Aggregations and order-dependent
// transforms are outside this contract.
import {numericallyClose} from './core.mjs';
// Match the scalar diagnostic policy. Relative tolerances on large values can
// hide meaningful batch-dependent errors, and a fixed floor hides tiny units.
const close=(a,b)=>numericallyClose(a,b,Math.max(Math.abs(a),Math.abs(b)));
export function auditBatchRuns(runs,{scale,offset=0}){
 if(!Number.isFinite(scale)||!Number.isFinite(offset)||!Array.isArray(runs)||runs.length<2||runs.length>50)
  throw Error('Provide a finite affine contract and 2–50 runs');
 const groups=new Map(),batches=new Map(),unstableRuns=[],violations=[];let count=0;
 for(const [runIndex,run] of runs.entries()){
  if(!run||!Array.isArray(run.inputs)||!Array.isArray(run.outputs)||
   run.inputs.length!==run.outputs.length||!run.inputs.length||run.inputs.length>100)
   throw Error('Batch output cardinality mismatch');
  const key=JSON.stringify(run.inputs),previous=batches.get(key);
  if(previous){
   if(run.outputs.some((y,i)=>!close(y,previous.outputs[i])))unstableRuns.push({firstRun:previous.index,repeatRun:runIndex});
  }else batches.set(key,{index:runIndex,outputs:run.outputs});
  for(const [i,input] of run.inputs.entries()){
   const output=run.outputs[i],expected=scale*input+offset;
   if(!Number.isFinite(input)||!Number.isFinite(output)||!Number.isFinite(expected))throw Error('Non-finite batch value');
   const row={runIndex,index:i,input,output,expected};count++;
   if(!numericallyClose(output,expected,Math.max(Math.abs(scale*input),Math.abs(offset))))violations.push(row);
   if(!groups.has(input))groups.set(input,[]);
   groups.get(input).push(row);
  }
 }
 const conflicts=[];
 for(const [input,rows] of groups){
  if(rows.length>1&&rows.some(r=>!close(r.output,rows[0].output)))conflicts.push({input,observations:rows});
 }
 return {status:unstableRuns.length?'Unstable repeated batch observed':
  conflicts.length?'Context-dependent behavior observed':violations.length?
  'Pointwise contract violated':'Sampled behavior matches contract',count,violations,conflicts,unstableRuns};
}
export function probeBatch(transform,inputs,contract,{maxCalls=20}={}){
 if(typeof transform!=='function'||!Array.isArray(inputs)||inputs.length<2||inputs.length>12||
  inputs.some(x=>!Number.isFinite(x))||!Number.isInteger(maxCalls)||maxCalls<1||maxCalls>50)
  throw Error('Invalid batch probe');
 const runs=[];let calls=0;
 const query=(label,xs)=>{
  if(calls>=maxCalls)throw Error('Batch query budget exhausted');
  calls++;
  const outputs=transform([...xs]);
  if(!Array.isArray(outputs)||outputs.length!==xs.length||outputs.some(y=>!Number.isFinite(y)))
   throw Error('Invalid batch tool output');
  runs.push({label,inputs:[...xs],outputs:[...outputs]});
 };
 try{
  query('whole',inputs);
  for(const x of inputs)query('singleton',[x]);
  query('reversed',[...inputs].reverse());
  query('repeat',inputs);
  const report=auditBatchRuns(runs,contract);
  return {state:report.unstableRuns.length?'abstain':report.status==='Sampled behavior matches contract'?'complete':'review',
   calls,runs,report,requiresHumanApproval:report.status!=='Sampled behavior matches contract'};
 }catch(error){return {state:'abstain',calls,runs,error:String(error.message||error),requiresHumanApproval:true};}
}

// Reduce a context-dependent discrepancy while preserving the target input's
// original position relative to the remaining inputs. Minimality is local to
// single deletions, not a claim of globally smallest counterexample.
export function minimizeBatchWitness(transform,inputs,{maxCalls=64,strategy='chunked'}={}){
 if(typeof transform!=='function'||!Array.isArray(inputs)||inputs.length<2||inputs.length>32||
  inputs.some(x=>!Number.isFinite(x))||!Number.isInteger(maxCalls)||maxCalls<1||maxCalls>128||
  !['chunked','greedy'].includes(strategy))
  throw Error('Invalid witness request');
 let calls=0;const trace=[];
 const query=(indices,label)=>{
  if(calls>=maxCalls)throw Error('Witness query budget exhausted');
  calls++;
  const outputs=transform(indices.map(i=>inputs[i]));
  if(!Array.isArray(outputs)||outputs.length!==indices.length||outputs.some(v=>!Number.isFinite(v)))
   throw Error('Invalid batch tool output');
  trace.push({label,size:indices.length});
  return [...outputs];
 };
 try{
  const all=inputs.map((_,i)=>i),whole=query(all,'initial whole');
  let target=-1,single;
  for(const i of all){
   const y=query([i],'find singleton')[0];
   if(!close(whole[i],y)){target=i;single=y;break;}
  }
  if(target<0)return {state:'complete',calls,trace,witness:null,reason:'No sampled context discrepancy'};
  const repeat=query(all,'repeat whole')[target],singleRepeat=query([target],'repeat singleton')[0];
  if(!close(whole[target],repeat)||!close(single,singleRepeat))
   return {state:'abstain',calls,trace,witness:null,reason:'Initial discrepancy is unstable'};
  let context=[...all];
  const value=(indices,label)=>query(indices,label)[indices.indexOf(target)];
  // Try removing groups first. The single-deletion pass below still checks
  // the local minimality condition for either strategy.
  if(strategy==='chunked'){
   let granularity=2;
   while(context.length>2){
    const removable=context.filter(i=>i!==target);
    const size=Math.ceil(removable.length/granularity);
    if(size<=1)break;
    let removed=false;
    for(let start=0;start<removable.length;start+=size){
     const chunk=new Set(removable.slice(start,start+size));
     const smaller=context.filter(i=>!chunk.has(i));
     if(smaller.length>=2&&!close(value(smaller,'try chunk deletion'),single)){
      context=smaller;granularity=Math.max(2,granularity-1);removed=true;break;
     }
    }
    if(!removed){
     if(granularity>=removable.length)break;
     granularity=Math.min(removable.length,granularity*2);
    }
   }
  }
  let changed=true;
  while(changed){
   changed=false;
   for(const i of [...context]){
    if(i===target||context.length<=2)continue;
    const smaller=context.filter(j=>j!==i);
    if(!close(value(smaller,'try deletion'),single)){
     context=smaller;changed=true;break;
    }
   }
  }
  const observed=value(context,'verify reduced'),again=value(context,'repeat reduced');
  const finalSingle=query([target],'verify singleton')[0];
  if(!close(observed,again)||!close(single,finalSingle)||close(observed,finalSingle))
   return {state:'abstain',calls,trace,witness:null,reason:'Reduced discrepancy is unstable'};
  return {state:'review',calls,trace,witness:{inputs:context.map(i=>inputs[i]),
   targetIndex:context.indexOf(target),target:inputs[target],batchOutput:observed,
   singletonOutput:finalSingle,singleDeletionMinimal:true}};
 }catch(error){return {state:'abstain',calls,trace,witness:null,reason:String(error.message||error)};}
}
export function batchScenario(name){
 const transforms={
  clean:xs=>xs.map(x=>60*x),
  'mixed-unit fixture':xs=>xs.map(x=>60*x*(xs.some(v=>!Number.isInteger(v))&&Number.isInteger(x)?1e-9:1)),
  'rounding fixture':xs=>xs.map(x=>60*Math.round(x))
 };
 if(!Object.hasOwn(transforms,name))throw Error('Unknown batch scenario');
 const result=probeBatch(transforms[name],[.5,2],{scale:60});
 if(name==='mixed-unit fixture')result.witnessReview=minimizeBatchWitness(transforms[name],[0,1,.5,2,4,5]);
 return result;
}
// Numeric observations reported in pandas issue #64044, converted to seconds.
// This is a replay of the report, not a local execution of pandas.
export function reportedPandasExample(){
 return auditBatchRuns([
  {inputs:[.5,2],outputs:[30,120e-9]},
  {inputs:[.5],outputs:[30]},
  {inputs:[2],outputs:[120]}
 ],{scale:60});
}
