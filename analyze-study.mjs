import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {studyPlan,scoreStudyAnswer} from './study.mjs';
const median=xs=>{
 const s=[...xs].sort((a,b)=>a-b),n=s.length;
 return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2;
};
export function summarizeStudies(sessions){
 if(!Array.isArray(sessions)||!sessions.length||sessions.length>1000)throw Error('Provide 1–1000 sessions');
 const normalized=sessions.map(session=>{
  if(!session||session.schemaVersion!==2||![0,1,2].includes(session.order)||!Array.isArray(session.answers)||session.answers.length!==12)
   throw Error('Invalid study session');
  const plan=studyPlan(session.order);
  return plan.map((item,i)=>{
   const a=session.answers[i];
   if(!a||a.id!==item.id||a.condition!==item.condition||!Number.isFinite(a.elapsedMs)||a.elapsedMs<0)
    throw Error('Invalid study answer');
   const {correct}=scoreStudyAnswer(a);
   return {id:item.id,condition:item.condition,correct,elapsedMs:a.elapsedMs};
  });
 });
 const conditions={};
 for(const condition of ['raw','sql','countertrace']){
  const tasks=normalized.flat().filter(a=>a.condition===condition);
  const totals=normalized.map(s=>s.filter(a=>a.condition===condition).reduce((n,a)=>n+a.elapsedMs,0));
  conditions[condition]={tasks:tasks.length,correct:tasks.filter(a=>a.correct).length,
   medianSessionMs:median(totals)};
 }
 const total=(s,c)=>s.filter(a=>a.condition===c).reduce((n,a)=>n+a.elapsedMs,0);
 const differences=Object.fromEntries(['raw','sql'].map(c=>[c,
  median(normalized.map(s=>total(s,c)-total(s,'countertrace')))]));
 // Compare the same task across orders. Exclude incorrect responses from timing
 // contrasts so fast mistakes cannot improve the apparent speed of a workflow.
 const all=normalized.flat();
 const matchedTasks=Object.fromEntries(['raw','sql'].map(condition=>{
  const tasks=[];
  for(const id of new Set(all.map(a=>a.id))){
   const baseline=all.filter(a=>a.id===id&&a.condition===condition);
   const product=all.filter(a=>a.id===id&&a.condition==='countertrace');
   const b=baseline.filter(a=>a.correct).map(a=>a.elapsedMs);
   const p=product.filter(a=>a.correct).map(a=>a.elapsedMs);
   tasks.push({id,baselineAttempts:baseline.length,productAttempts:product.length,
    baselineCorrect:b.length,productCorrect:p.length,
    medianTimeSavedMs:b.length&&p.length?median(b)-median(p):null});
  }
  const differences=tasks.map(t=>t.medianTimeSavedMs).filter(v=>v!==null);
  return [condition,{eligibleTasks:differences.length,totalTasks:tasks.length,
   medianTaskTimeSavedMs:differences.length?median(differences):null,tasks}];
 }));
 return {scope:'Self-reported local sessions on synthetic tasks. Independence, timing and participant identity are unverified. No causal or production claim.',
  sessions:normalized.length,orders:[0,1,2].map(order=>sessions.filter(s=>s.order===order).length),
  conditions,medianPairedTimeSavedMs:differences,matchedTasks};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 try{
  const files=process.argv.slice(2);if(!files.length)throw Error('Pass local study-result JSON files');
  const sessions=await Promise.all(files.map(async f=>JSON.parse(await readFile(resolve(f),'utf8'))));
  console.log(JSON.stringify(summarizeStudies(sessions),null,2));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
