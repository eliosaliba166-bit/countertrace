import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=name=>readFileSync(new URL('./'+name,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const report=JSON.parse(read('INVESTIGATION-VISUAL.json'));
assert.deepEqual(Object.keys(report.sourceHashes).sort(),['investigation-workspace.mjs','incremental-review.mjs',
 'incremental-study.mjs','example-incremental-issue.json','showcase-server.mjs'].sort());
for(const [name,expected] of Object.entries(report.sourceHashes)){
 if(!['investigation-workspace.mjs','incremental-review.mjs','incremental-study.mjs',
  'example-incremental-issue.json','showcase-server.mjs'].includes(name))throw Error('Unexpected source');
 assert.equal(hash(read(name)),expected,'Source changed: '+name);
}
assert.equal(report.images.length,4);assert.equal(report.checks.length,4);
for(const image of report.images){
 assert.match(image.name,/^investigate-(initial|followup)-(1440|390)\.png$/);
 const bytes=read(image.name);
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(bytes.readUInt32BE(16),image.width);assert.equal(bytes.readUInt32BE(20),image.height);
 assert.equal(hash(bytes),image.sha256);
}
for(const check of report.checks){
 assert.ok(check.width<=check.viewport+1);assert.equal(check.followup,check.label==='followup');
}
console.log('Verified investigation render hashes and four viewport checks');
