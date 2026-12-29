import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL(n,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const evidence=JSON.parse(await read('CONTRACT-REVIEW-VISUAL.json'));
assert.deepEqual(evidence.checks.map(c=>[c.width,c.state,c.overflow,c.table,c.form]),[
 [1440,'initial',false,false,true],[1440,'result',false,true,true],[1440,'columns',false,true,true],
 [390,'initial',false,false,true],[390,'result',false,true,true],[390,'columns',false,true,true]]);
assert.deepEqual(Object.keys(evidence.sourceHashes).sort(),[
 'contract-review-server.mjs','contract-coverage-planner.mjs','capture-contract-review.mjs','dbt-column-review.mjs',
 'examples/column-context/manifest.json','examples/column-context/results.json','examples/column-context/context.json'].sort());
for(const [name,digest] of Object.entries(evidence.sourceHashes))assert.equal(hash(await read(name)),digest);
assert.equal(evidence.images.length,6);
for(const image of evidence.images){
 assert.match(image.name,/^contract-review-(initial|result|columns)-(1440|390)\.png$/);
 const bytes=await read(image.name);
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(bytes.readUInt32BE(16),image.width);assert.equal(bytes.readUInt32BE(20),image.height);
 assert.equal(hash(bytes),image.sha256);
}
console.log('Verified recorded local contract review renders');
