import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {investigationRecord} from './investigation-workspace.mjs';
const [ffmpeg,ffprobe,font,output]=process.argv.slice(2);
if(!output)throw Error('Pass ffmpeg, ffprobe, a local font file and a new output directory');
const dir=resolve(output);await mkdir(dir);
const run=promisify(execFile),read=n=>readFile(new URL('./'+n,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
// The font is used only in the scratch directory. It is never packaged.
await copyFile(font,join(dir,'font.ttf'));
const visual=JSON.parse(await read('INVESTIGATION-VISUAL.json'));
const record=investigationRecord('sql-equals-add');
const study=JSON.parse(await read('JAFFLE-ACTIVE-STUDY.json'));
const adaptive=study.summary.find(s=>s.budget===3&&s.policy==='adaptive');
const fixed=study.summary.find(s=>s.budget===3&&s.policy==='fixed');
const scenes=[
 {heading:'Investigate a\nnull-key duplicate',body:'A public dbt report\ncontains repeated rows.\n\nThree behaviors fit\nthe reconstructed data.',
  image:'investigate-initial-1440.png',caption:'01 / Start with the observed rows and compatible behaviors.'},
 {heading:'Run a\ndiscriminating canary',body:'Repeat a non-null key.\n\nThe local simulation\nretains one candidate:\n'+record.review.compatible[0]+'.',
  image:'investigate-followup-1440.png',caption:'02 / The simulated canary narrows the candidate set.'},
 {heading:'Preserve the evidence',body:'Observation 1  Public report reconstruction\nObservation 2  Local SQLite simulation\n\nSHA-256 of the second observation\n'+record.review.history[1].sha256,
  caption:'03 / Export the observation history and its fingerprints.'},
 {heading:'Compare probe policies',body:'Pinned Jaffle SQL mutations  /  3 selection probes\n\nAdaptive  '+adaptive.knownCorrect+'/'+adaptive.knownTotal+' correct  |  '+adaptive.knownMeanCalls.toFixed(2)+' mean calls\nFixed       '+fixed.knownCorrect+'/'+fixed.knownTotal+' correct  |  '+fixed.knownMeanCalls.toFixed(2)+' mean calls\n\nControlled model family. Higher call cost for adaptive.',
  caption:'04 / The controlled study measures identification and call cost.'},
 {heading:'Know the limits',body:'A surviving behavior is a candidate.\n\nSQLite simulations cannot verify Redshift or dbt behavior.\n\nAn unseen fault can pass sampled checks.\nIndependent operator outcomes remain unmeasured.',
  caption:'05 / Review the evidence before attributing a root cause.'}
];
const frames=[];
for(const [i,s] of scenes.entries()){
 const prefix=String(i+1).padStart(2,'0');
 await writeFile(join(dir,'heading.txt'),s.heading);
 await writeFile(join(dir,'body.txt'),s.body);
 await writeFile(join(dir,'caption.txt'),s.caption);
 const draw=(file,size,x,y,color='0xe8f1fa')=>
  'drawtext=fontfile=font.ttf:textfile='+file+':expansion=none:fontsize='+size+
   ':fontcolor='+color+':line_spacing=10:x='+x+':y='+y;
 let args=['-y','-hide_banner','-loglevel','error','-filter_complex_threads','1',
  '-f','lavfi','-i','color=c=0x0a1420:s=1280x720:r=25'];
 let filter;
 if(s.image){
  const bytes=await read(s.image);
  const expected=visual.images.find(x=>x.name===s.image)?.sha256;
  if(hash(bytes)!==expected)throw Error('Visual source hash mismatch');
  await writeFile(join(dir,'shot.png'),bytes);
  args.push('-loop','1','-i','shot.png');
  filter='[1:v]scale=864:600[shot];[0:v][shot]overlay=24:64,'+
   'drawbox=x=912:y=64:w=344:h=600:color=0x142334:t=fill,'+
   draw('heading.txt',28,930,95,'0x82e0cc')+','+draw('body.txt',21,930,210);
 }else{
  filter='[0:v]drawbox=x=24:y=64:w=1232:h=600:color=0x142334:t=fill,'+
   draw('heading.txt',44,60,100,'0x82e0cc')+','+draw('body.txt',25,60,220);
 }
 filter+=','+draw('caption.txt',20,24,682,'0xa6d7d1')+'[out]';
 const segment='segment-'+prefix+'.mp4';
 args.push('-filter_complex',filter,'-map','[out]','-t','6','-r','25','-pix_fmt','yuv420p',
  '-c:v','libx264','-preset','fast','-crf','20',segment);
 await run(ffmpeg,args,{cwd:dir,timeout:120000,maxBuffer:1024*1024});
 frames.push({segment,caption:s.caption,image:s.image??null});
}
await writeFile(join(dir,'concat.txt'),frames.map(f=>"file '"+f.segment+"'").join('\n')+'\n');
const video='INVESTIGATION-WALKTHROUGH.mp4';
await run(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','concat','-safe','0','-i','concat.txt',
 '-c','copy','-movflags','+faststart',video],{cwd:dir,timeout:120000});
const probe=await run(ffprobe,['-v','error','-show_entries','format=duration:stream=codec_name,width,height',
 '-of','json',join(dir,video)]);
const media=JSON.parse(probe.stdout);
const sources=['INVESTIGATION-VISUAL.json','investigate-initial-1440.png','investigate-followup-1440.png',
 'investigation-workspace.mjs','incremental-review.mjs','JAFFLE-ACTIVE-STUDY.json','build-investigation-video.mjs'];
const sourceHashes=Object.fromEntries(await Promise.all(sources.map(async n=>[n,hash(await read(n))])));
const evidence={scope:'Silent captioned presentation of generated local screenshots and controlled study results.',
 video,videoSha256:hash(await readFile(join(dir,video))),duration:Number(media.format.duration),
 streams:media.streams,sourceHashes,scenes:frames};
await writeFile(join(dir,'INVESTIGATION-VIDEO-EVIDENCE.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify({duration:evidence.duration,scenes:frames.length,video},null,2));
