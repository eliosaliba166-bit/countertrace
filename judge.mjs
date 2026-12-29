import {readFile} from 'node:fs/promises';
import {scoreLevels,scoreBands,officialWeights,validateEvidenceLimits} from './score.mjs';
const data=JSON.parse(await readFile(new URL('./JUDGE-EVIDENCE.json',import.meta.url),'utf8'));
const decimal=v=>(Math.round((v+1e-9)*10)/10).toFixed(1);
if(JSON.stringify(data.weights)!==JSON.stringify(officialWeights))throw Error('Weights differ from published rubric');
console.log(data.method);
console.log(data.qualityMethod);
console.log('Evidence anchors');
data.anchors.forEach((a,i)=>console.log('  '+i+' · '+a));
const projects=process.argv.includes('--last-year')?
 data.projects.filter(p=>p.award.includes('2025')||p.name==='Countertrace'):data.projects;
for(const p of projects){
 if(!p.source||!p.award||p.basis.length!==4||p.basis.some(b=>!b))throw Error('Incomplete evidence record');
 const score=scoreLevels(p.levels,data.weights);
 const band=scoreBands(p.qualityBands,data.weights);
 if(p.bandBasis?.length!==4||p.bandBasis.some(b=>!b))throw Error('Missing quality rationale');
 console.log('\n'+p.name+' · '+score.toFixed(1)+'/10 evidence support · '+p.award);
 console.log('  Provisional quality scenario '+decimal(band.low)+'–'+decimal(band.high)+
  '/10 · midpoint '+decimal(band.midpoint)+' · low confidence, not official');
 console.log('  Dimension bands '+JSON.stringify(p.qualityBands));
 if(p.name==='Countertrace'){
  const ceiling=validateEvidenceLimits(p.levels,p.qualityBands,p.independentEvidence,data.weights);
  console.log('  Evidence-anchor ceiling '+ceiling.maximum.toFixed(1)+'/10 · target shortfall '+ceiling.shortfall.toFixed(1));
 }
 data.dimensions.forEach((d,i)=>console.log('  '+d+' scenario · '+p.bandBasis[i]));
 console.log('Source: '+p.source);
 if(p.awardSource)console.log('Award: '+p.awardSource);
 for(const review of p.sourceReview??[]){
  if(!review.url.startsWith('https://github.com/')||!/^[a-f0-9]{40}$/.test(review.blob)||!review.finding)
   throw Error('Invalid source review');
  console.log('Static source '+review.blob+' · '+review.url+' · '+review.finding);
 }
 data.dimensions.forEach((d,i)=>console.log('  '+d+' '+p.levels[i]+'/5 · '+p.basis[i]));
}
