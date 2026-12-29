import {withSqlScenario} from './active-sql-study.mjs';
import {hypotheses,probeCatalog,predictCents,diagnoseCents,validationInputs} from './active-sql-diagnosis.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const boundary=[0,3000,1,99,100,101,499,500,999,1000,1001,1499,1500,1999,2000,2500,2999,9,10,49,50];
const random=seed=>{let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};};
function external(observe,policy,seed){
 const rng=random(seed),used=new Set(),trace=[];let ids=[...hypotheses];
 function sample(x,phase){
  const y=observe(x);used.add(x);trace.push({phase,input:x,observed:y});
  ids=ids.filter(id=>predictCents(id,x)===y);
 }
 for(let i=0;i<3&&ids.length>1;i++){
  const available=probeCatalog.filter(x=>!used.has(x));
  const x=policy==='random'?available[Math.floor(rng()*available.length)]:
   policy==='boundary'?boundary.find(x=>available.includes(x)):available[Math.floor((available.length-1)/2)];
  if(x===undefined)break;
  sample(x,'selection');
 }
 const candidate=ids.length===1?ids[0]:null;
 if(candidate)for(const x of validationInputs){sample(x,'validation');if(!ids.length)break;}
 return {candidate:ids.length===1?candidate:null,trace};
}
export function compareCentsBaselines(){
 const cases=[...hypotheses,'unknown_validation','unknown_holdout','unknown_offset','unknown_curve'],rows=[];
 for(const id of cases)withSqlScenario(id,observe=>{
  for(const policy of ['adaptive','random','boundary','bisect'])
   for(const seed of policy==='random'?Array.from({length:100},(_,i)=>i+1):[1]){
    const result=policy==='adaptive'?diagnoseCents(observe,{budget:3}):external(observe,policy,seed);
    const candidate=result.candidate??null;
    rows.push({id,policy,seed,candidate,selectionCalls:result.trace.filter(t=>t.phase==='selection').length,
     validationCalls:result.trace.filter(t=>t.phase==='validation').length});
   }
 });
 const metrics=Object.fromEntries(['adaptive','random','boundary','bisect'].map(p=>{
  const group=rows.filter(r=>r.policy===p),known=group.filter(r=>hypotheses.includes(r.id));
  return [p,{runs:group.length,knownRuns:known.length,correct:known.filter(r=>r.candidate===r.id).length,
   wrong:group.filter(r=>r.candidate&&r.candidate!==r.id).length,
   selectionCalls:group.reduce((n,r)=>n+r.selectionCalls,0),validationCalls:group.reduce((n,r)=>n+r.validationCalls,0)}];
 }));
 const sources=Object.fromEntries(['compare-cents-baselines.mjs','active-sql-study.mjs','active-sql-diagnosis.mjs']
  .map(n=>[n,createHash('sha256').update(readFileSync(new URL(n,import.meta.url))).digest('hex')]));
 return {scope:'Same 27 declared SQL behaviors and four unknowns as the cents headline. Three selection calls and up to two identical validation calls. Random repeats each case 100 times. Catalog bisection has no monotonicity guarantee.',sources,metrics,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const r=compareCentsBaselines(),file=new URL('CENTS-EXTERNAL-BASELINES.json',import.meta.url),text=JSON.stringify(r,null,2)+'\n';
 if(process.argv.includes('--write'))writeFileSync(file,text);
 if(process.argv.includes('--verify')&&readFileSync(file,'utf8')!==text)throw Error('Cents baseline differs');
 console.log(JSON.stringify(r.metrics));
}
