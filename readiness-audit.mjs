// Evidence checks for the published submission requirements. Local success
// cannot establish public accessibility, eligibility or independent impact.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {runIncidentDemo} from './incident-demo.mjs';

// Structural checks only. A human still needs to review accuracy and clarity.
export function inspectSubmissionDraft(text){
 const s=typeof text==='string'?text:'';
 return {
  sections:['Short description','The problem','What we built','Architecture and setup','Submission assets','Build disclosure']
   .every(h=>new RegExp('^## '+h+'\\s*$','m').test(s)),
  setup:['node runtime-verify.mjs','node showcase-server.mjs','http://127.0.0.1:4282'].every(v=>s.includes(v)),
  limitations:['Pending owner authorization','Pending owner publication','unvalidated'].every(v=>s.includes(v)),
  disclosure:s.includes('AI coding assistance')&&s.includes('THIRD-PARTY.md')
 };
}
export function assessReadiness(e){
 const gates=[
  {requirement:'Working build',local:e.scale?.state==='review'&&e.scale?.rollback?.restored===true&&
    e.scale?.candidate?.totalViolations===0&&e.scale?.candidate?.methodViolations===0&&
    e.conditional?.state==='abstain'&&e.downstream?.state==='abstain'&&e.healthy?.state==='complete',
   external:null,remaining:'Owner-authorized inspectable deployment and access check'},
  {requirement:'Source or architecture access',local:e.sourcePresent===true,
   external:null,remaining:'Owner-authorized repository or reviewer access'},
  {requirement:'Technical walkthrough',local:e.videoHashMatches===true,
   external:null,remaining:'Owner review of walkthrough quality and submission access'},
  {requirement:'Architecture and setup summary',local:e.summaryPresent===true&&
    ['sections','setup','limitations','disclosure'].every(k=>e.summaryChecks?.[k]===true),
   external:null,remaining:'Owner review of final submission text'}
 ];
 return {scope:'Local execution, file presence, video integrity and draft structure checks only. Content quality, external access and submission are unverified.',
  locallyVerified:gates.filter(g=>g.local).length,total:gates.length,
  submissionVerified:gates.every(g=>g.local&&g.external===true),gates};
}

export async function collectReadiness(){
 const read=name=>readFile(new URL(name,import.meta.url));
 const present=async names=>{try{return (await Promise.all(names.map(read))).every(b=>b.length>0);}catch{return false;}};
 let videoHashMatches=false;
 try{
  const meta=JSON.parse(await read('SHOWCASE-WALKTHROUGH-EVIDENCE.json'));
  const hash=b=>createHash('sha256').update(b).digest('hex');
  videoHashMatches=hash(await read('showcase-current-walkthrough.mp4'))===meta.video?.sha256&&
   hash(await read('showcase.html'))===meta.sourceSha256;
 }catch{}
 const [scale,conditional,downstream,healthy]=await Promise.all(['scale','conditional','downstream','healthy'].map(s=>runIncidentDemo(s)));
 let summary='';
 try{summary=(await read('SUBMISSION-DRAFT.md')).toString('utf8');}catch{}
 return {scale,conditional,downstream,healthy,videoHashMatches,summaryChecks:inspectSubmissionDraft(summary),
  sourcePresent:await present(['showcase-server.mjs','aggregate-jaffle.mjs','sql-scale-search.mjs']),
  summaryPresent:await present(['SUBMISSION-DRAFT.md','SHOWCASE-DEPLOYMENT.md'])};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const result=assessReadiness(await collectReadiness());
 console.log(JSON.stringify(result,null,2));
 if(result.locallyVerified!==result.total)process.exitCode=1;
}
