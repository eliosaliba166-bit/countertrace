import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('./',import.meta.url));
const dir=resolve(process.argv[2]??root),html=resolve(process.argv[3]??join(root,'showcase.html'));
const video=resolve(process.argv[4]??join(dir,'showcase-current-walkthrough.mp4'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=n=>readFile(join(dir,n));
const captureBytes=await read('SHOWCASE-WALKTHROUGH-CAPTURE.json'),capture=JSON.parse(captureBytes);
const responses=JSON.parse(await read('SHOWCASE-WALKTHROUGH-RESPONSES.json'));
const sourceSha256=hash(await readFile(html)),responseSha256=hash(JSON.stringify(responses));
assert.equal(capture.sourceSha256,sourceSha256);assert.equal(capture.responseSha256,responseSha256);
assert.equal(responses['/incident-story?scenario=scale'].rollback.restored,true);
assert.equal(responses['/incident-story?scenario=conditional'].state,'abstain');
assert.equal(responses['/incident-story?scenario=downstream'].state,'abstain');
assert.equal(responses['/incident-story?scenario=healthy'].state,'complete');
assert.equal(capture.scenes.length,7);
const frames=[];
for(let i=1;i<=7;i++){
 const file='showcase-frames/frame-'+String(i).padStart(2,'0')+'.png',b=await read(file);
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),1440);assert.equal(b.readUInt32BE(20),1000);
 frames.push({file,sha256:hash(b),caption:capture.scenes[i-1].caption});
}
function atoms(b,start,end){
 const list=[];
 for(let p=start;p+8<=end;){
  let size=b.readUInt32BE(p),header=8;const type=b.toString('ascii',p+4,p+8);
  if(size===1){assert.ok(p+16<=end);size=Number(b.readBigUInt64BE(p+8));header=16;}
  if(size===0)size=end-p;
  assert.ok(Number.isSafeInteger(size)&&size>=header&&p+size<=end);
  list.push({type,start:p+header,end:p+size});p+=size;
 }
 return list;
}
const bytes=await readFile(video),top=atoms(bytes,0,bytes.length);
assert.equal(top[0].type,'ftyp');
const moov=top.find(a=>a.type==='moov');assert.ok(moov);
const mvhd=atoms(bytes,moov.start,moov.end).find(a=>a.type==='mvhd');assert.ok(mvhd);
const p=mvhd.start,version=bytes[p];assert.ok(version===0||version===1);
const timescale=bytes.readUInt32BE(p+(version?20:12));
const duration=version?Number(bytes.readBigUInt64BE(p+24)):bytes.readUInt32BE(p+16);
const seconds=duration/timescale;assert.ok(seconds>=34&&seconds<=36);
const report={scope:'Captioned, focused browser renders replay captured local HTTP responses through the current UI. Silent walkthrough. No public deployment or continuous live recording.',
 sourceSha256,responseSha256,captureSha256:hash(captureBytes),video:{file:'showcase-current-walkthrough.mp4',
  sha256:hash(bytes),bytes:bytes.length,seconds},frames};
const manifest=join(dir,'SHOWCASE-WALKTHROUGH-EVIDENCE.json');
if(process.argv.includes('--write'))await writeFile(manifest,JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(JSON.parse(await readFile(manifest,'utf8')),report);
console.log(JSON.stringify({verified:true,seconds,frames:frames.length,videoSha256:report.video.sha256},null,2));
