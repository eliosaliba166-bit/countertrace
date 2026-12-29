export const officialWeights=[.35,.25,.25,.15];
export function scoreLevels(levels,weights=officialWeights){
 if(!Array.isArray(levels)||levels.length!==4||levels.some(v=>!Number.isInteger(v)||v<0||v>5))
  throw Error('Provide four integer evidence levels from 0 to 5');
 if(!Array.isArray(weights)||weights.length!==4||weights.some(v=>!Number.isFinite(v)||v<0)||
    Math.abs(weights.reduce((a,b)=>a+b,0)-1)>1e-9)throw Error('Invalid weights');
 return 2*levels.reduce((s,v,i)=>s+v*weights[i],0);
}
// Scenario bands are analyst judgments, not statistical confidence intervals.
export function scoreBands(bands,weights=officialWeights){
 if(!Array.isArray(bands)||bands.length!==4||bands.some(b=>!Array.isArray(b)||b.length!==2||
  b.some(v=>!Number.isFinite(v)||v<0||v>5)||b[0]>b[1]))throw Error('Invalid quality bands');
 scoreLevels([0,0,0,0],weights);
 const score=values=>2*values.reduce((s,v,i)=>s+v*weights[i],0);
 const low=score(bands.map(b=>b[0])),high=score(bands.map(b=>b[1]));
 return {low,high,midpoint:(low+high)/2};
}

// This checks the structure of a human-curated evidence record. It cannot
// verify the reviewer, independence, artifact contents or truth of the finding.
export function validateIndependentRecord(record,dimension){
 const text=(s,max)=>typeof s==='string'&&s.trim().length>=3&&s.length<=max;
 const date=record?.reviewedAt;
 if(!record||record.dimension!==dimension||record.status!=='reviewed'||
  record.independent!==true||!text(record.reviewer,160)||!text(record.artifact,1000)||
  !text(record.finding,2000)||typeof record.sha256!=='string'||!/^[a-f0-9]{64}$/.test(record.sha256)||
  typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||
  !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
  throw Error('Invalid dimension-specific reviewed evidence record');
 return true;
}
// The level-5 anchor requires a reviewed record for that dimension.
export function evidenceCeiling(independentEvidence,weights=officialWeights,target=9.5){
 scoreLevels([0,0,0,0],weights);
 if(!Number.isFinite(target)||target<0||target>10||!Array.isArray(independentEvidence)||
  independentEvidence.length!==4||independentEvidence.some(refs=>!Array.isArray(refs)||
   refs.some(ref=>!ref||typeof ref!=='object')))throw Error('Invalid evidence register');
 independentEvidence.forEach((refs,i)=>refs.forEach(ref=>validateIndependentRecord(ref,i)));
 const maximumLevels=independentEvidence.map(refs=>refs.length?5:4);
 const maximum=scoreLevels(maximumLevels,weights);
 return {maximumLevels,maximum,shortfall:Math.max(0,target-maximum),
  scope:'Internal evidence-anchor ceiling. Structured records require human verification of independence, artifacts and findings.'};
}

export function validateEvidenceLimits(levels,bands,independentEvidence,weights=officialWeights){
 scoreLevels(levels,weights);scoreBands(bands,weights);
 const ceiling=evidenceCeiling(independentEvidence,weights);
 if(levels.some((level,i)=>level>ceiling.maximumLevels[i])||
  bands.some((band,i)=>band[1]>ceiling.maximumLevels[i]))
  throw Error('Level 5 requires independently validated evidence for that dimension');
 return ceiling;
}
