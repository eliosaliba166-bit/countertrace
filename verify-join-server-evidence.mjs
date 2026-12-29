import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=name=>readFile(new URL(name,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const evidence=JSON.parse(await read('JOIN-SERVER-BROWSER-EVIDENCE.json'));
assert.equal(hash(await read('join-review.html')),evidence.htmlSha256);
for(const file of evidence.sourceHashes)assert.equal(hash(await read(file.name)),file.sha256);
assert.deepEqual(evidence.uploads.map(x=>[x.width,x.title,x.state,x.overflow]),[
 [1440,'Imported snapshot','Test proposed',false],[390,'Imported snapshot','Test proposed',false]]);
assert.equal(evidence.checks.length,10);
for(const image of evidence.images){
 const bytes=await read(image.name);
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(bytes.readUInt32BE(16),image.width);assert.equal(bytes.readUInt32BE(20),image.height);
 assert.equal(hash(bytes),image.sha256);
}
console.log(JSON.stringify({verified:true,uploads:evidence.uploads.length,
 scope:'Recorded local browser upload checks and sealed source and image hashes. Browser not rerun.'}));
