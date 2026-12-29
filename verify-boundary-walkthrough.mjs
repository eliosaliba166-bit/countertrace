import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL(n,import.meta.url)),hash=b=>createHash('sha256').update(b).digest('hex');
const e=JSON.parse(await read('BOUNDARY-WALKTHROUGH-EVIDENCE.json'));
assert.deepEqual(Object.keys(e.sourceHashes).sort(),['showcase-server.mjs','showcase.html','boundary-lab-server.mjs','boundary-investigation-lab.mjs','boundary-investigator.mjs','capture-boundary-walkthrough.mjs'].sort());
for(const [n,d] of Object.entries(e.sourceHashes))assert.equal(hash(await read(n)),d,n);
assert.equal(e.images.length,6);
for(const [i,img] of e.images.entries()){
 assert.equal(img.name,'frame-'+String(i+1).padStart(2,'0')+'.png');
 const b=await read('boundary-video-frames/'+img.name);
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),1440);assert.equal(b.readUInt32BE(20),900);assert.equal(hash(b),img.sha256);
}
const video=await read(e.video.file);assert.equal(video.length,e.video.bytes);assert.equal(hash(video),e.video.sha256);
assert.equal(video.toString('ascii',4,8),'ftyp');assert.equal(e.video.seconds,30);
console.log('Verified local boundary walkthrough files and source hashes');
