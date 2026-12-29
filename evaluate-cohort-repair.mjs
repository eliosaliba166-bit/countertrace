import {auditCohorts,previewCorrection} from './cohort-audit.mjs';
import {numericallyClose} from './core.mjs';
import {writeFile} from 'node:fs/promises';
let seed=912873;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const counts={};
for(const kind of ['affine','quadratic','constant','hidden outside range']){
 const stats={cases:100,previews:0,abstentions:0,freshInRangeFailures:0,
  outsideRangeBlocked:0,unguardedOutsideRangeFailures:0};
 for(let i=0;i<stats.cases;i++){
  const scale=.5+random()*3,offset=random()*5,a=.5+random()*4,b=1+random()*5;
  const observed=x=>kind==='constant'?b:a*x+b+
   (kind==='quadratic'?.2*x*x:kind==='hidden outside range'&&x>30?7:0);
  const rows=Array.from({length:20},(_,j)=>({group:'A',input:j-10,output:observed(j-10)}));
  const p=auditCohorts(rows,{scale,offset}).groups[0].repairPreview;
  if(p.state!=='review'){stats.abstentions++;continue;}
  stats.previews++;
  for(const x of [-8.5,-2.5,3.5,8.5]){
   let value;
   try{value=previewCorrection(p,{input:x,observed:observed(x)});}catch{stats.freshInRangeFailures++;continue;}
   if(!numericallyClose(value,scale*x+offset,Math.max(1,Math.abs(scale*x+offset))))stats.freshInRangeFailures++;
  }
  const x=50;
  try{previewCorrection(p,{input:x,observed:observed(x)});}catch{stats.outsideRangeBlocked++;}
  const naive=p.correction.scale*observed(x)+p.correction.offset;
  if(!numericallyClose(naive,scale*x+offset,Math.max(1,Math.abs(scale*x+offset))))stats.unguardedOutsideRangeFailures++;
 }
 counts[kind]=stats;
}
const result={scope:'Synthetic deterministic transformations and fresh in-range points. Hidden out-of-range changes are deliberately unobservable during fitting. Counts are not production accuracy.',
 seed:912873,counts};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./COHORT-REPAIR-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
