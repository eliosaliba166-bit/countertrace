import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {runDemo} from './agent-demo-server.mjs';
import {auditSurrogateKeys} from './surrogate-key-audit.mjs';
const [ffmpeg,ffprobe,font,output]=process.argv.slice(2);
if(!output)throw Error('Pass ffmpeg, ffprobe, font and a new output directory');
const dir=resolve(output);await mkdir(dir);
const run=promisify(execFile),hash=b=>createHash('sha256').update(b).digest('hex');
await copyFile(font,join(dir,'font.ttf'));
const normal=await runDemo('normal'),retry=await runDemo('retry'),unknown=await runDemo('unknown'),budget=await runDemo('budget');
const source=await runDemo('source'),conflict=await runDemo('source-conflict');
const keys=JSON.parse(await readFile(new URL('./example-surrogate-keys.json',import.meta.url)));
const preflight=auditSurrogateKeys(keys.rows);
const scenes=[
 ['Countertrace','Autonomous incremental investigation\n\nLocal SQLite tool  /  bounded symbolic planner\n\nReconstructed public report. Simulated follow-up.'],
 ['Plan and validate','Outcome: '+normal.state+'  /  '+normal.calls+' tool calls\n\nCandidate: '+normal.compatible[0]+'\n\n'+
  normal.events.filter(e=>['plan','probe','validate','review'].includes(e.stage)).map(e=>e.stage+'  ·  '+e.calls+' calls').join('\n')],
 ['Recover from failure','Outcome: '+retry.state+'  /  '+retry.calls+' tool calls\n\nA simulated transient failure triggers a bounded retry.\n\n'+
  retry.events.filter(e=>['tool failure','probe','validate'].includes(e.stage)).map(e=>e.stage+'  ·  '+e.calls+' calls').join('\n')],
 ['Abstain on surprise','Outcome: '+unknown.state+'  /  '+unknown.calls+' tool calls\n\n'+unknown.reason+'\n\nBudget scenario: '+budget.state+' after '+budget.calls+' call.'],
 ['Check compiled SQL','Hand-authored MERGE fixture  /  '+source.sourceEvidence.shape.behavior+
  '\n\nMatching tool output: '+source.state+' after '+source.calls+' calls.\n'+
  'Conflicting tool output: '+conflict.state+' after '+conflict.calls+' call.\n\nVerify source provenance independently.'],
 ['Check the workaround','The public report mentions a surrogate key.\n\n'+
  'Synthetic key preflight  /  '+preflight.rows+' rows\n'+preflight.collisionGroups+' distinct preimage collision groups\n\n'+
  'Inspect delimiter and null-marker witnesses.\nThe historical data is not available for this check.'],
 ['Evidence and limits','Evidence fingerprint\n'+normal.fingerprint+'\n\nA matching behavior requires human confirmation.\n\nControlled simulation. No production deployment.']
];
for(const [i,[heading,body]] of scenes.entries()){
 await writeFile(join(dir,'heading.txt'),heading);await writeFile(join(dir,'body.txt'),body);
 await writeFile(join(dir,'caption.txt'),'COUNTERTRACE    /    LOCAL AGENT TRACE    /    '+String(i+1).padStart(2,'0'));
 const draw=(file,size,x,y,color)=>'drawtext=fontfile=font.ttf:textfile='+file+':expansion=none:fontsize='+size+
  ':fontcolor='+color+':line_spacing=12:x='+x+':y='+y;
 const filter=['drawbox=x=28:y=55:w=1224:h=600:color=0x152637:t=fill',draw('heading.txt',44,65,95,'0x82e0cc'),
  draw('body.txt',25,65,205,'0xe8f1fa'),draw('caption.txt',18,30,680,'0xa6d7d1')].join(',');
 await run(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=0x0a1420:s=1280x720:r=25',
  '-vf',filter,'-t','7','-pix_fmt','yuv420p','-c:v','libx264','-preset','fast','-crf','20','segment-'+i+'.mp4'],
  {cwd:dir,timeout:120000});
}
await writeFile(join(dir,'concat.txt'),scenes.map((_,i)=>"file 'segment-"+i+".mp4'").join('\n')+'\n');
const video='AGENT-TRACE-WALKTHROUGH.mp4';
await run(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','concat.txt',
 '-c','copy','-movflags','+faststart',video],{cwd:dir,timeout:120000});
const probe=JSON.parse((await run(ffprobe,['-v','error','-show_entries','format=duration:stream=codec_name,width,height','-of','json',join(dir,video)])).stdout);
const sources=['build-agent-video.mjs','INCREMENTAL-AGENT-EVIDENCE.json','agent-demo-server.mjs','incremental-agent.mjs',
 'surrogate-key-audit.mjs','example-surrogate-keys.json'];
const sourceHashes=Object.fromEntries(await Promise.all(sources.map(async n=>[n,hash(await readFile(new URL(n,import.meta.url)))])));
await writeFile(join(dir,'AGENT-VIDEO-EVIDENCE.json'),JSON.stringify({
 scope:'Silent captioned visualization of executed local trace records. No live browser recording.',
 video,sha256:hash(await readFile(join(dir,video))),duration:Number(probe.format.duration),streams:probe.streams,sourceHashes},null,2)+'\n');
console.log(JSON.stringify({video,duration:probe.format.duration}));
