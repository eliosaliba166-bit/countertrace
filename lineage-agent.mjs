import {recordedClose} from './core.mjs';
import {classifyEvidence} from './fault-model.mjs';
import {auditLineage} from './lineage.mjs';

// Read-only candidate assessment. Fit on distinct input groups, validate on
// separate input groups, and never execute or apply a pipeline change.
export function assessLineage(spec,{classify=classifyEvidence,useModel=true}={}){
 if(typeof useModel!=='boolean'||(useModel&&typeof classify!=='function'))throw Error('Invalid model options');
 const audit=auditLineage(spec);
 const structural=audit.stages.some(s=>s.counts.linkMismatches||s.counts.missingSourceIds||
  s.counts.unexpectedIds||s.counts.missingPreviousIds);
 const decisions=spec.stages.map((stage,i)=>{
  const count=audit.stages[i].counts;
  const result={stage:stage.name,state:'not needed',reason:null,model:null,proposal:null};
  const decline=reason=>({...result,state:'abstain',reason});
  if(!count.localViolations)return result;
  if(structural)return decline('Resolve broken or missing lineage before reviewing corrections');
  const rows=stage.rows,inputs=[...new Set(rows.map(r=>r.input))].sort((a,b)=>a-b);
  if(inputs.length<6)return decline('At least six distinct inputs are required');
  const held=new Set(inputs.filter((_,i)=>i%3===0));
  const train=rows.filter(r=>!held.has(r.input)),test=rows.filter(r=>held.has(r.input));
  const mx=train.reduce((a,r)=>a+r.input,0)/train.length;
  const my=train.reduce((a,r)=>a+r.output,0)/train.length;
  const xx=train.reduce((a,r)=>a+(r.input-mx)**2,0);
  if(xx<=1e-12*train.length*Math.max(1,mx*mx))return decline('Training inputs are poorly separated');
  const slope=train.reduce((a,r)=>a+(r.input-mx)*(r.output-my),0)/xx;
  const intercept=my-slope*mx;
  if(!Number.isFinite(slope)||!Number.isFinite(intercept)||Math.abs(slope)<1e-12||stage.scale===0)
   return decline('Observed or target mapping cannot be safely inverted');
  const factor=stage.scale/slope,offset=stage.offset-factor*intercept;
  if(!Number.isFinite(factor)||!Number.isFinite(offset)||Math.abs(factor)>1e12||Math.abs(offset)>1e15)
   return decline('Correction exceeds supported bounds');
  const close=(a,b)=>recordedClose(a,b,1);
  const fit=r=>close(r.output,slope*r.input+intercept);
  const corrected=r=>close(factor*r.output+offset,stage.scale*r.input+stage.offset);
  const trainingMatches=train.filter(fit).length,holdoutMatches=test.filter(fit).length;
  const correctionMatches=test.filter(corrected).length;
  if(useModel){
   try{
    result.model=classify({a:stage.scale,b:stage.offset},{violations:count.localViolations,
     holdout:train.map(r=>({x:r.input,observed:r.output}))});
   }catch{result.model={state:'unavailable',label:null};}
  }else result.model={state:'disabled',label:null};
  result.validation={trainingRows:train.length,holdoutRows:test.length,trainingMatches,holdoutMatches,correctionMatches};
  if(trainingMatches!==train.length||holdoutMatches!==test.length||correctionMatches!==test.length)
   return decline('Separate inputs do not support an affine correction');
  if(result.model?.state==='advisory'&&result.model.label==='nonlinear')
   return decline('Local model flags possible nonlinear behavior');
  const modelAbstained=result.model?.state==='abstain'&&result.model.label===null;
  if(useModel&&!modelAbstained&&(result.model?.state!=='advisory'||!['offset','scale','affine'].includes(result.model.label)))
   return decline('Model failed or returned an unsupported label');
  return {...result,state:'review',reason:modelAbstained?
   'Recorded checks support review; model abstained and provides no support':
   'Recorded training and holdout rows support this candidate',
   proposal:{scale:factor,offset,requiresHumanApproval:true,validInputRange:[inputs[0],inputs.at(-1)]}};
 });
 return {scope:'Read-only stage candidates from recorded rows. Holdouts share the same dataset. No changes are applied; unseen behavior and causal root cause remain unverified.',
  structuralReviewRequired:structural,decisions};
}
