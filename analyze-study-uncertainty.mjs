import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {summarizeStudies} from './analyze-study.mjs';
import {scoreStudyAnswer} from './study.mjs';

const median=xs=>{
 const s=[...xs].sort((a,b)=>a-b),n=s.length;
 return n?(n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2):null;
};
function contrast(sessions,baseline){
 const tasks=new Map();
 let bCorrect=0,pCorrect=0,bCount=0,pCount=0;
 for(const session of sessions)for(const a of session.answers){
  if(a.condition!==baseline&&a.condition!=='countertrace')continue;
  if(!tasks.has(a.id))tasks.set(a.id,{b:[],p:[]});
  const t=tasks.get(a.id),correct=a.correct;
  if(a.condition===baseline){bCount++;if(correct){bCorrect++;t.b.push(a.elapsedMs);}}
  else{pCount++;if(correct){pCorrect++;t.p.push(a.elapsedMs);}}
 }
 const times=[];
 for(const t of tasks.values())if(t.b.length&&t.p.length)times.push(median(t.b)-median(t.p));
 return {accuracyGain:pCount&&bCount?pCorrect/pCount-bCorrect/bCount:null,
  medianMatchedTimeSavedMs:median(times),eligibleTasks:times.length};
}
function interval(values){
 const s=values.filter(Number.isFinite).sort((a,b)=>a-b);
 const quantile=q=>s[Math.floor(q*(s.length-1))];
 return {validReplicates:s.length,percentile95:s.length?[quantile(.025),quantile(.975)]:null};
}
// Resample whole sessions within assignment order. This is descriptive and
// assumes independent participants, which result files cannot establish.
export function studyUncertainty(sessions,{replicates=1000,seed=73129}={}){
 const summary=summarizeStudies(sessions);
 if(!Number.isInteger(replicates)||replicates<100||replicates>2000||
  !Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid bootstrap settings');
 const normalized=sessions.map(s=>({order:s.order,answers:s.answers.map(a=>({
  id:a.id,condition:a.condition,elapsedMs:a.elapsedMs,correct:scoreStudyAnswer(a).correct}))}));
 const strata=[0,1,2].map(o=>normalized.filter(s=>s.order===o));
 const point=Object.fromEntries(['raw','sql'].map(c=>[c,contrast(normalized,c)]));
 const scope='Descriptive order-stratified session bootstrap on synthetic tasks. Independence and timing are unverified. Timing includes correct responses only. No causal or production inference.';
 if(strata.some(s=>s.length<2))return {scope,orders:summary.orders,point,intervals:null,
  reason:'At least two sessions per order are required for resampling.'};
 let state=seed;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const draws={raw:{accuracy:[],time:[],coverage:[]},sql:{accuracy:[],time:[],coverage:[]}};
 for(let i=0;i<replicates;i++){
  const sample=strata.flatMap(group=>group.map(()=>group[Math.floor(random()*group.length)]));
  for(const c of ['raw','sql']){
   const result=contrast(sample,c),d=draws[c];
   d.accuracy.push(result.accuracyGain);d.time.push(result.medianMatchedTimeSavedMs);d.coverage.push(result.eligibleTasks);
  }
 }
 const intervals=Object.fromEntries(['raw','sql'].map(c=>[c,{
  accuracyGain:interval(draws[c].accuracy),medianMatchedTimeSavedMs:interval(draws[c].time),
  eligibleTasks:interval(draws[c].coverage)}]));
 return {scope,orders:summary.orders,seed,replicates,point,intervals};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 try{
  const files=process.argv.slice(2);
  if(!files.length||files.length>1000)throw Error('Pass 1–1000 local study-result JSON files');
  const sessions=await Promise.all(files.map(async f=>JSON.parse(await readFile(resolve(f),'utf8'))));
  console.log(JSON.stringify(studyUncertainty(sessions),null,2));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
