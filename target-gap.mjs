import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {officialWeights,scoreBands,evidenceCeiling} from './score.mjs';

export function targetGap(bands,target=9.5,weights=officialWeights){
 if(!Number.isFinite(target)||target<0||target>10)throw Error('Invalid target');
 const score=scoreBands(bands,weights),upper=bands.map(b=>b[1]);
 const dimensions=upper.map((level,i)=>{
  const weight=weights[i],gain=2*weight*(5-level);
  const others=score.high-2*weight*level;
  return {level,maximumGain:gain,requiredLevelIfOthersStayAtUpper:weight?(target-others)/(2*weight):null,
   requiredLevelIfOthersArePerfect:weight?Math.max(0,(target-(10-10*weight))/(2*weight)):null};
 });
 return {target,currentScenario:score,remainingFromUpper:Math.max(0,target-score.high),dimensions};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const data=JSON.parse(await readFile(new URL('./JUDGE-EVIDENCE.json',import.meta.url),'utf8'));
 const product=data.projects.find(p=>p.name==='Countertrace');
 const comparisons=data.projects.filter(p=>p.award.includes('TiDB AgentX Hackathon 2025')).map(p=>{
  const band=scoreBands(p.qualityBands,data.weights),ours=scoreBands(product.qualityBands,data.weights);
  return {name:p.name,award:p.award,scenario:band,midpointDifference:ours.midpoint-band.midpoint,
   possibleDifferenceRange:[ours.low-band.high,ours.high-band.low],source:p.source};
 });
 const result={scope:'Arithmetic sensitivity of subjective scenarios. Differences do not estimate win probability or official scores.',
  dimensions:data.dimensions,gap:targetGap(product.qualityBands,9.5,data.weights),
  evidenceCeiling:evidenceCeiling(product.independentEvidence,data.weights),comparisons};
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--save'))await writeFile(new URL('./SCORE-GAP-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
}
