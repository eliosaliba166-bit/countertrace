import {contextDbt} from './dbt-context.mjs';

// Recommend an unrun test for human inspection. Prediction assumes a fault
// propagates along every dependency edge. Real tests may violate that assumption.
export function planDbtProbe(manifest,results){
 const context=contextDbt(manifest,results,{usePassEvidence:true});
 if(context.state==='abstain'||context.contextTruncated||context.context.length<2)
  return {state:'abstain',reason:'Insufficient bounded candidate context',recommendation:null};
 const nodes=new Map([...Object.entries(manifest.nodes),...Object.entries(manifest.sources??{})]);
 const seenResults=new Set(results.results.map(r=>r.unique_id)),candidates=context.context.map(c=>c.node);
 let visits=0;const options=[];
 for(const [id,node] of nodes){
  if(node.resource_type!=='test'||seenResults.has(id))continue;
  const seen=new Set([id]),queue=[id];
  for(let i=0;i<queue.length;i++){
   if(++visits>50000)return {state:'abstain',reason:'Probe search budget exhausted',recommendation:null};
   for(const dep of nodes.get(queue[i])?.depends_on?.nodes??[])if(!seen.has(dep)){
    seen.add(dep);queue.push(dep);
   }
  }
  const predictedFail=candidates.filter(c=>seen.has(c)),predictedPass=candidates.filter(c=>!seen.has(c));
  if(predictedFail.length&&predictedPass.length)options.push({test:id,predictedFail,predictedPass,
   worstRemaining:Math.max(predictedFail.length,predictedPass.length)});
 }
 options.sort((a,b)=>a.worstRemaining-b.worstRemaining||a.test.localeCompare(b.test));
 return {state:options.length?'recommend':'abstain',reason:options.length?
  'Choose the test with the smallest worst-case candidate partition':'No unrun test separates the candidates',
  recommendation:options[0]??null,options:options.slice(0,10),candidateCount:candidates.length,
  scope:'Hypothetical propagation assumes every descendant test fails for the root. Selective faults can invalidate the prediction. No test is executed.'};
}
