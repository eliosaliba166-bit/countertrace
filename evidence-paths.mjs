import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {scoreLevels,evidenceCeiling,officialWeights} from './score.mjs';

// Enumerate the smallest sets of additional independent evidence dimensions
// that could reach the internal evidence-anchor target under ideal local scores.
export function evidencePaths(records,target=9.5,weights=officialWeights){
 if(!Number.isFinite(target)||target<0||target>10)throw Error('Invalid target');
 const ceiling=evidenceCeiling(records,weights,target);
 const missing=ceiling.maximumLevels.flatMap((v,i)=>v===4?[i]:[]);
 const candidates=[];
 for(let mask=0;mask<(1<<missing.length);mask++){
  const dimensions=missing.filter((_,i)=>mask&(1<<i));
  const levels=ceiling.maximumLevels.map((v,i)=>dimensions.includes(i)?5:v);
  const maximum=scoreLevels(levels,weights);
  if(maximum+1e-9>=target)candidates.push({dimensions,maximum:Math.round(maximum*1000)/1000});
 }
 const min=candidates.length?Math.min(...candidates.map(c=>c.dimensions.length)):null;
 return {target,currentCeiling:ceiling.maximum,minimumAdditionalDimensions:min,
  paths:candidates.filter(c=>c.dimensions.length===min),
  scope:'Conditional evidence-anchor arithmetic. All other dimensions must reach level 4 and selected dimensions level 5. This does not predict product quality or official scores.'};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const data=JSON.parse(await readFile(new URL('./JUDGE-EVIDENCE.json',import.meta.url),'utf8'));
 const product=data.projects.find(p=>p.name==='Countertrace');
 const result={dimensions:data.dimensions,...evidencePaths(product.independentEvidence,9.5,data.weights)};
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--save'))await writeFile(new URL('./EVIDENCE-PATHS.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
}
