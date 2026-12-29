import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function read(name){
 try{return await readFile(new URL(name,import.meta.url));}
 catch(e){if(e.code!=='ENOENT')throw e;return readFile(new URL('../app/'+name,import.meta.url));}
}
const e=JSON.parse(await read('GUIDED-WALKTHROUGH-EVIDENCE.json'));
assert.equal(e.video.file,'guided-walkthrough.mp4');assert.equal(e.video.seconds,30);
const video=await read(e.video.file);
assert.equal(video.subarray(4,8).toString(),'ftyp');assert.equal(video.length,e.video.bytes);assert.equal(hash(video),e.video.sha256);
assert.equal(e.images.length,6);
for(const [i,image] of e.images.entries()){
 assert.equal(image.name,'frame-'+String(i+1).padStart(2,'0')+'.png');
 const b=await read('guided-video-frames/'+image.name);
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),1440);assert.equal(b.readUInt32BE(20),900);assert.equal(hash(b),image.sha256);
}
const changed=[];
for(const [name,digest] of Object.entries(e.sourceHashes)){
 try{if(hash(await read(name))!==digest)changed.push(name);}
 catch(error){if(error.code!=='ENOENT')throw error;changed.push(name);}
}
console.log('Verified historical walkthrough integrity. Source drift: '+(changed.join(', ')||'none')+'.');
if(changed.length)console.log('Video predates current source changes.');
