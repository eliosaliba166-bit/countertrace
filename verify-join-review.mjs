import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {renderJoinReview,joinReviewScenarios} from './build-join-review.mjs';
const read=name=>readFile(new URL(name,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const html=await read('join-review.html'),evidence=JSON.parse(await read('JOIN-REVIEW-VISUAL.json'));
assert.equal(html.toString('utf8'),await renderJoinReview());
assert.equal(hash(html),evidence.htmlSha256);
const scenarios=joinReviewScenarios();
assert.equal(evidence.checks.length,scenarios.length*2);
for(const width of [1440,390]){
 const checks=evidence.checks.filter(c=>c.width===width);
 assert.equal(checks.length,scenarios.length);
 for(const c of checks){
  assert.equal(c.overflow,false);
  assert.equal(c.state,scenarios[c.index].plan.state==='propose'?'Test proposed':'Abstained');
 }
}
assert.deepEqual(evidence.images.map(i=>i.width),[1440,390]);
for(const image of evidence.images){
 assert.match(image.name,/^join-review-(1440|390)\.png$/);
 const bytes=await read(image.name);
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(bytes.readUInt32BE(16),image.width);assert.equal(bytes.readUInt32BE(20),image.height);
 assert.equal(hash(bytes),image.sha256);
}
console.log(JSON.stringify({verified:true,scenarios:scenarios.length,viewportChecks:evidence.checks.length,
 scope:'Generated page, recorded browser checks and screenshot integrity. Browser checks are not rerun.'}));
