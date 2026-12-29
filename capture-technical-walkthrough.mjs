import {createCountertraceWorkspace} from './countertrace-workspace.mjs';
import {runProductLab} from './product-lab.mjs';
import {runLearnedPolicyLab} from './learned-policy-lab.mjs';
import {once} from 'node:events';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {renderTechnicalFrames} from './render-technical-frames.mjs';
const [ffmpeg,scratch]=process.argv.slice(2);
if(!ffmpeg||!scratch)throw Error('Pass ffmpeg and an existing scratch directory');
const root=new URL('./',import.meta.url),sha=b=>createHash('sha256').update(b).digest('hex');
const dir=await mkdtemp(join(resolve(scratch),'technical-walkthrough-'));
const server=await createCountertraceWorkspace();server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const routes=[['/','Countertrace'],['/product-lab?case=discount&budget=8','Find a product boundary.'],
 ['/product-lab?case=square&budget=8','No sampled violation'],['/sql-aware-lab?case=rare-pair&budget=8','Contract violation found'],
 ['/dbt-replay?case=compensating&step=1','test.shop.staging_matches_raw'],
 ['/policy-lab?case=only-large&budget=8','Inspect the probe decisions']];
const responses=[];
try{
 for(const [path,marker] of routes){
  const response=await fetch(origin+path),body=await response.text();
  if(!response.ok||!body.includes(marker))throw Error('Unexpected response '+path);
  responses.push({path,status:response.status,marker,bodySha256:sha(body)});
 }
}finally{server.close();await once(server,'close');}
const discount=runProductLab('discount',8),square=runProductLab('square',8);
if(!discount.v4.witness||discount.v2.witness||square.v4.witness||!square.v5.witness)throw Error('Unexpected lab results');
const w=discount.v4.witness;
const policy=runLearnedPolicyLab('only-large',8);
const scenes=[
 {kicker:'01 / 06   LOCAL WORKSPACE',title:'Investigate a silent SQL fault',subtitle:'Countertrace · Technical walkthrough',
  rows:['GET /','HTTP '+responses[0].status+' · Workspace is available on loopback','Follow the SQL-aware lab to compare probe policies.']},
 {kicker:'02 / 06   FIXED SQL',title:'A rare product boundary',subtitle:'The same SQLite expression is tested by both policies.',
  rows:[discount.sql,'GET /product-lab?case=discount&budget=8','HTTP '+responses[1].status+' · '+discount.v2.observations.length+' v2 observations, no violation found']},
 {kicker:'03 / 06   COUNTEREXAMPLE',title:'The first v4 probe exposes the fault',subtitle:'Values below come from the local SQLite execution.',
  rows:['Amount '+w.a+' cents · Discount '+w.d+' basis points','Actual '+w.actual+' cents · Expected '+w.expected+' cents',
   discount.v4.observations.length+' observation · Contract violation found']},
 {kicker:'04 / 06   SQUARE EXTENSION',title:'The next policy finds a square fault',subtitle:'A sampled match remains inconclusive.',
  rows:['GET /product-lab?case=square&budget=8','HTTP '+responses[2].status+' · '+square.v4.observations.length+' v4 observations, no violation',
   'V5: '+square.v5.observations.length+' observation · actual '+square.v5.witness.actual+' · expected '+square.v5.witness.expected]},
 {kicker:'05 / 06   POLICY COMPARISON',title:'Inspect the agent decisions',subtitle:'A trained ranking policy is compared with an auditable policy.',
  rows:['GET /policy-lab?case=only-large&budget=8 · HTTP '+responses[5].status,
   'Learned: '+policy.learned.state+' · '+policy.learned.observations.length+' observations',
   'Auditable: '+policy.audited.state+' · '+policy.audited.observations.length+' observations']},
 {kicker:'06 / 06   REPRODUCE',title:'Run the local workspace',subtitle:'The package includes the source, tests and recorded evidence.',
  rows:['node extras/countertrace-workspace.mjs','Open http://127.0.0.1:4290','Controlled local cases · No hosted deployment or production validation']}
];
const capture={scope:'Trace visualization from real loopback HTTP responses and fixed SQLite executions. Not a browser screen recording.',
 responses,results:{discount,square,policy},scenes};
await writeFile(join(dir,'trace.json'),JSON.stringify(capture,null,2)+'\n');
await renderTechnicalFrames(ffmpeg,dir,scenes);
const lines=scenes.flatMap((_,i)=>["file 'scene-"+(i+1)+".png'","duration 5"]);
lines.push("file 'scene-6.png'");await writeFile(join(dir,'frames.txt'),lines.join('\n')+'\n');
const encode=spawnSync(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','frames.txt',
 '-vf','fps=30,format=yuv420p','-t','30','-c:v','libx264','-preset','fast','-crf','20','-movflags','+faststart','technical-walkthrough.mp4'],
 {cwd:dir,encoding:'utf8',timeout:180000,windowsHide:true});
if(encode.error||encode.status!==0)throw Error('Video encode failed '+(encode.stderr||encode.error));
const video=await readFile(join(dir,'technical-walkthrough.mp4'));
const sources=['capture-technical-walkthrough.mjs','render-technical-frames.mjs','countertrace-workspace.mjs',
 'product-lab.mjs','product-lab-page.mjs','product-lab-cases.mjs','PRODUCT-LAB-PLANS.json',
 'sql-aware-page.mjs','sql-aware-scenario.mjs','SQL-AWARE-PLANS.json','dbt-evidence-replay.mjs',
 'workspace-hero.html','two-column-sql.mjs','sql-boundary-candidates-v2.py','sql-boundary-candidates-v4.py',
 'build-product-lab-plans.mjs','DBT-BRANCH-INVESTIGATION-EVIDENCE.json','learned-policy-lab.mjs',
 'learned-policy-lab-page.mjs','learned-probe-policy.mjs','LEARNED-PROBE-MODEL.json',
 'auditable-probe-agent.mjs','two-column-investigator.mjs','SQUARE-EXTENSION-PLANS.json',
 'build-square-extension.mjs','sql-boundary-candidates-v5.py'];
const sourceHashes={};for(const n of sources)sourceHashes[n]=sha(await readFile(new URL(n,root)));
const frameHashes={};await mkdir(new URL('technical-frames/',root),{recursive:true});
for(let i=1;i<=6;i++){
 const n='scene-'+i+'.png',b=await readFile(join(dir,n));frameHashes[n]=sha(b);
 await writeFile(new URL('technical-frames/'+n,root),b);
}
await writeFile(new URL('technical-walkthrough.mp4',root),video);
await writeFile(new URL('TECHNICAL-WALKTHROUGH-TRACE.json',root),JSON.stringify(capture,null,2)+'\n');
await writeFile(new URL('TECHNICAL-WALKTHROUGH-EVIDENCE.json',root),JSON.stringify({
 scope:capture.scope,sourceHashes,frameHashes,traceSha256:sha(await readFile(new URL('TECHNICAL-WALKTHROUGH-TRACE.json',root))),
 video:{file:'technical-walkthrough.mp4',sha256:sha(video),bytes:video.length,seconds:30,width:1280,height:720}
},null,2)+'\n');
console.log('Created 30-second technical trace walkthrough');
