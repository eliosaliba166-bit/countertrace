import {createContract,diagnose,expected,verifyProposal,numericallyClose} from './core.mjs';
export const pipelineScenarios=['clean','missing offset','wrong scale','cancelled offsets','nonlinear export'];
// Trusted stage callbacks are supplied by the caller. No source code is executed from requests.
export function inspectPipeline(stages,range={min:-40,max:100}){
 if(!Array.isArray(stages)||!stages.length||stages.length>12)throw Error('Provide 1–12 stages');
 // Stage callbacks are required to be deterministic. Reuse observations
 // across diagnosis, end-to-end checks and preview within this inspection.
 const caches=stages.map(()=>new Map());
 stages=stages.map((stage,i)=>{
  if(!stage||typeof stage.name!=='string'||typeof stage.transform!=='function')throw Error('Invalid stage');
  return {...stage,transform:x=>{
   if(!caches[i].has(x)){
    const y=stage.transform(x);
    if(!Number.isFinite(y))throw Error('Non-finite observation');
    caches[i].set(x,y);
   }
   return caches[i].get(x);
  }};
 });
 let {min,max}=range;
 const results=[];
 for(const stage of stages){
  if(!stage||typeof stage.name!=='string'||typeof stage.transform!=='function')throw Error('Invalid stage');
  const c=createContract({scale:stage.scale,offset:stage.offset,min,max});
  const report=diagnose(c,stage.transform);
  const proposal=report.proposal;
  results.push({name:stage.name,contract:{scale:c.a,offset:c.b},status:report.status,
    violations:report.violations,proposal,verification:proposal?verifyProposal(c,proposal):null});
  const endpoints=[expected(c,min),expected(c,max)];
  min=Math.min(...endpoints);max=Math.max(...endpoints);
 }
 const inputs=createContract({scale:1,offset:0,min:range.min,max:range.max}).holdout;
 const observed=x=>stages.reduce((v,s)=>s.transform(v),x);
 const target=x=>stages.reduce((v,s)=>s.scale*v+s.offset,x);
 const reference=Math.max(Math.abs(target(range.min)),Math.abs(target(range.max)));
 const tolerance=(a,b)=>numericallyClose(a,b,reference);
 const endToEnd=inputs.map(x=>({input:x,observed:observed(x),expected:target(x)}));
 // Reuse the already observed first holdout to explain the local contracts.
 let traceValue=endToEnd[0].input;
 const traceExample={input:traceValue,expected:endToEnd[0].expected,observed:endToEnd[0].observed,stages:[]};
 for(const stage of stages){
  const input=traceValue,localExpected=stage.scale*input+stage.offset;
  traceValue=stage.transform(input);
  traceExample.stages.push({name:stage.name,input,expected:localExpected,observed:traceValue,
   matches:numericallyClose(traceValue,localExpected,Math.max(Math.abs(localExpected),1))});
 }
 const failed=endToEnd.filter(r=>!tolerance(r.observed,r.expected)).length;
 const suspects=results.filter(r=>r.status!=='Contract matches sampled behavior');
 const previewPossible=suspects.every(r=>r.proposal && r.verification.passed===r.verification.total);
 const preview=previewPossible?inputs.map(x=>{
  const value=stages.reduce((v,s,i)=>results[i].proposal
    ?results[i].proposal.scale*v+results[i].proposal.offset:s.transform(v),x);
  return {input:x,output:value,expected:target(x),passes:tolerance(value,target(x))};
 }):null;
 return {stages:results,endToEnd,traceExample,endToEndFailures:failed,suspectStages:suspects.map(r=>r.name),
  preview,approvalRequired:!!suspects.length,toolQueries:caches.map(c=>c.size)};
}
export function simulatedPipeline(scenario){
 if(!pipelineScenarios.includes(scenario))throw Error('Invalid pipeline scenario');
 const stages=[
  {name:'Scale Celsius',scale:1.8,offset:0,transform:x=>1.8*x},
  {name:'Apply Fahrenheit offset',scale:1,offset:32,transform:x=>x+32},
  {name:'Export value',scale:1,offset:0,transform:x=>x}
 ];
 if(scenario==='missing offset')stages[1].transform=x=>x;
 if(scenario==='wrong scale')stages[0].transform=x=>1.62*x;
 if(scenario==='cancelled offsets'){
  stages[0].transform=x=>1.8*x+5;stages[1].transform=x=>x+27;
 }
 if(scenario==='nonlinear export')stages[2].transform=x=>x+0.001*x*x;
 return inspectPipeline(stages);
}
