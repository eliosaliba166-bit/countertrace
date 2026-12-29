import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL(n,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const evidence=JSON.parse(await read('REPORT-REVIEW-VISUAL.json'));
assert.deepEqual(evidence.checks.map(c=>[c.width,c.state,c.overflow,c.form,c.result]),[
 [1440,'control',false,true,'Declared shape observed'],[1440,'review',false,true,'Review required'],[1440,'snapshot',false,true,'Changes require review'],
 [390,'control',false,true,'Declared shape observed'],[390,'review',false,true,'Review required'],[390,'snapshot',false,true,'Changes require review']]);
assert.deepEqual(Object.keys(evidence.sourceHashes).sort(),[
 'report-review-server.py','audit-report-contract.py','example-report-contract.sql',
 'example-report-contract.json','capture-report-review.mjs','sql-snapshot-review.py','JAFFLE-SNAPSHOT-BEHAVIOR.json'].sort());
for(const [name,digest] of Object.entries(evidence.sourceHashes))assert.equal(hash(await read(name)),digest);
assert.equal(evidence.images.length,6);
for(const image of evidence.images){
 assert.match(image.name,/^report-review-(control|review|snapshot)-(1440|390)\.png$/);
 const bytes=await read(image.name);
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(bytes.readUInt32BE(16),image.width);assert.equal(bytes.readUInt32BE(20),image.height);
 assert.equal(hash(bytes),image.sha256);
}
console.log('Verified recorded local report review renders');
