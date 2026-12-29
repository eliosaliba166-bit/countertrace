import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {runProductLab} from './product-lab.mjs';
import {runLearnedPolicyLab} from './learned-policy-lab.mjs';
import {createCountertraceWorkspace} from './countertrace-workspace.mjs';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const evidence=JSON.parse(read('TECHNICAL-WALKTHROUGH-EVIDENCE.json'));
const trace=JSON.parse(read('TECHNICAL-WALKTHROUGH-TRACE.json'));
assert.equal(sha(read('TECHNICAL-WALKTHROUGH-TRACE.json')),evidence.traceSha256);
for(const [name,hash] of Object.entries(evidence.sourceHashes))assert.equal(sha(read(name)),hash,name);
assert.equal(Object.keys(evidence.frameHashes).length,6);
for(const [name,hash] of Object.entries(evidence.frameHashes)){
 assert.match(name,/^scene-[1-6]\.png$/);
 const image=read('technical-frames/'+name);
 assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(image.readUInt32BE(16),1280);assert.equal(image.readUInt32BE(20),720);assert.equal(sha(image),hash);
}
const video=read('technical-walkthrough.mp4');
assert.equal(video.subarray(4,8).toString(),'ftyp');assert.equal(video.length,evidence.video.bytes);assert.equal(sha(video),evidence.video.sha256);
assert.deepEqual(runProductLab('discount',8),trace.results.discount);
assert.deepEqual(runProductLab('square',8),trace.results.square);
assert.deepEqual(runLearnedPolicyLab('only-large',8),trace.results.policy);
if(process.argv[2]){
 const p=spawnSync(process.argv[2],['-v','error','-show_streams','-show_format','-of','json',
  fileURLToPath(new URL('technical-walkthrough.mp4',import.meta.url))],
  {encoding:'utf8',timeout:30000,windowsHide:true});
 if(p.error||p.status!==0)throw Error('ffprobe failed');
 const info=JSON.parse(p.stdout),stream=info.streams.find(s=>s.codec_type==='video');
 assert.equal(stream.width,1280);assert.equal(stream.height,720);assert.ok(Math.abs(Number(info.format.duration)-30)<0.1);
}
const server=await createCountertraceWorkspace();server.listen(0,'127.0.0.1');await once(server,'listening');
try{
 const origin='http://127.0.0.1:'+server.address().port;
 for(const r of trace.responses){
  const response=await fetch(origin+r.path),body=await response.text();
  assert.equal(response.status,r.status);assert.ok(body.includes(r.marker));assert.equal(sha(body),r.bodySha256,r.path);
 }
}finally{server.close();await once(server,'close');}
console.log('Verified current trace, HTTP responses, frame hashes and video integrity');
