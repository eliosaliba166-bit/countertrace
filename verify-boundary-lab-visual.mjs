import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL(n,import.meta.url)),hash=b=>createHash('sha256').update(b).digest('hex');
const e=JSON.parse(await read('BOUNDARY-LAB-VISUAL.json'));
assert.deepEqual(e.checks,[{width:1440,overflow:false,localized:true,form:true},{width:390,overflow:false,localized:true,form:true}]);
assert.deepEqual(Object.keys(e.sourceHashes).sort(),['boundary-lab-server.mjs','boundary-investigation-lab.mjs','boundary-investigator.mjs','capture-boundary-lab.mjs'].sort());
for(const [name,digest] of Object.entries(e.sourceHashes))assert.equal(hash(await read(name)),digest);
assert.equal(e.images.length,2);
for(const image of e.images){assert.match(image.name,/^boundary-lab-(1440|390)\.png$/);const bytes=await read(image.name);
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(bytes.readUInt32BE(16),image.width);
 assert.equal(bytes.readUInt32BE(20),image.height);assert.equal(hash(bytes),image.sha256);}
console.log('Verified recorded boundary lab renders');
