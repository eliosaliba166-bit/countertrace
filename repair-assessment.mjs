// Compare evidence from two explicitly selected implementations. Nothing is
// edited or applied. Holdout inputs must be distinct from calibration inputs.
export function validateRepairInputs(inputs,holdoutInputs){
 const valid=xs=>Array.isArray(xs)&&xs.length>=2&&xs.length<=12&&
  xs.every(Number.isFinite)&&new Set(xs).size===xs.length;
 if(!valid(inputs)||!valid(holdoutInputs)||holdoutInputs.some(x=>inputs.includes(x)))
  throw Error('Provide 2–12 distinct inputs in each disjoint sample');
}
export function assessRepair({original,originalHoldout,candidate,candidateHoldout}){
 const entries={original,originalHoldout,candidate,candidateHoldout};
 const states=['complete','review','abstain'];
 if(Object.values(entries).some(r=>!r||!states.includes(r.state)||
  !Number.isInteger(r.calls)||r.calls<1||!r.report||
  !['violations','conflicts','unstableRuns'].every(k=>Array.isArray(r.report[k]))||
  (r.state==='complete'&&(r.report.violations.length||r.report.conflicts.length||r.report.unstableRuns.length))))
  throw Error('Invalid assessment evidence');
 const summary=Object.fromEntries(Object.entries(entries).map(([key,r])=>[key,{
  state:r.state,calls:r.calls,status:r.report.status,violations:r.report.violations.length,
  conflicts:r.report.conflicts.length,unstableRuns:r.report.unstableRuns.length
 }]));
 let state,reason;
 if(Object.values(entries).some(r=>r.state==='abstain')){
  state='abstain';reason='An implementation produced unstable or insufficient evidence';
 }else if(candidate.state!=='complete'||candidateHoldout.state!=='complete'){
  state='abstain';reason='Candidate failed a sampled contract or context check';
 }else if(original.state==='review'||originalHoldout.state==='review'){
  state='review';reason='Candidate passed both samples. Human review is required.';
 }else{
  state='no repair needed';reason='Original matched both sampled contracts';
 }
 return {state,reason,requiresHumanApproval:state==='review',summary,
  scope:'Local samples only. Candidate code is supplied by the operator and is never applied.'};
}
