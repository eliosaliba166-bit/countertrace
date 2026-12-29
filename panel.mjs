import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {scoreBands,officialWeights} from './score.mjs';
const evidence=JSON.parse(await readFile(new URL('./JUDGE-EVIDENCE.json',import.meta.url),'utf8'));
const positions=[
 {name:'Conservative',fraction:0,question:'What does the accessible evidence support under the least favorable plausible interpretation?'},
 {name:'Central',fraction:.5,question:'What is the midpoint of the declared scenario range?'},
 {name:'Conditional upper',fraction:1,question:'What would the score be if the unresolved claims held?'}
];
export function evaluatePanel(projects,weights=officialWeights){
 return positions.map(({name,fraction,question})=>({
  name,question,
  projects:projects.map(p=>{
   const band=scoreBands(p.qualityBands,weights);
   const dimensions=p.qualityBands.map(([lo,hi])=>lo+(hi-lo)*fraction);
   const score=band.low+(band.high-band.low)*fraction;
   return {name:p.name,score,dimensions,award:p.award,source:p.source,
    rationale:p.bandBasis,limitations:'Subjective scenario from the same evidence record; not an independent judge ballot.'};
  })
 }));
}
if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 if(JSON.stringify(evidence.weights)!==JSON.stringify(officialWeights))throw Error('Rubric weights differ');
 const projects=evidence.projects.filter(p=>p.name==='Countertrace'||p.award.includes('TiDB AgentX Hackathon 2025'));
 const panel=evaluatePanel(projects,evidence.weights);
 console.log(JSON.stringify({scope:'Sensitivity analysis using three fixed interpretations of the same evidence. No official scores or independent judges.',weights:evidence.weights,panel},null,2));
}
