import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL(n,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const e=JSON.parse(await read('LOCAL-DBT-VISUAL.json'));
assert.deepEqual(Object.keys(e.sourceHashes).sort(),['capture-local-dbt.mjs','dbt-feedback.mjs','local-dbt-review.mjs','local-review-server.mjs'].sort());
for(const [n,h] of Object.entries(e.sourceHashes))assert.equal(hash(await read(n)),h,n);
assert.deepEqual(e.checks.map(c=>[c.width,c.state,c.overflow,c.decision]),[
 [1440,'initial',false,false],[1440,'result',false,true],[390,'initial',false,false],[390,'result',false,true]]);
assert.equal(e.images.length,4);
for(const i of e.images){
 assert.match(i.name,/^local-dbt-(initial|result)-(1440|390)\.png$/);
 const b=await read(i.name);assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),i.width);assert.equal(b.readUInt32BE(20),i.height);assert.equal(hash(b),i.sha256);
}
console.log('Verified recorded local dbt visual evidence');
