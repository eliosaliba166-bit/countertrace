import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL(n,import.meta.url)),hash=b=>createHash('sha256').update(b).digest('hex');
const e=JSON.parse(await read('DECLARED-PROBE-VISUAL.json'));
assert.deepEqual(e.checks,[1440,390].map(width=>({width,overflow:false,result:true,form:true})));
for(const [name,digest] of Object.entries(e.sourceHashes)){
 assert.ok(['declared-probe-server.mjs','declared-probe-planner.mjs','example-declared-probes.json','capture-declared-probes.mjs'].includes(name));
 assert.equal(hash(await read(name)),digest);
}
assert.equal(Object.keys(e.sourceHashes).length,4);
assert.equal(e.images.length,2);
for(const image of e.images){
 assert.ok([1440,390].includes(image.width));assert.equal(image.name,'declared-probes-'+image.width+'.png');
 const b=await read(image.name);assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),image.width);assert.equal(b.readUInt32BE(20),900);assert.equal(hash(b),image.sha256);
}
console.log('Verified local declared-probe renders');
