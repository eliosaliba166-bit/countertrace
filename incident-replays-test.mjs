import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('eight incident-class reconstructions record their bounded outcomes and sources',()=>{
 const report=JSON.parse(fs.readFileSync('U4-INCIDENT-RESULTS.json','utf8'));
 assert.equal(report.replayed,8);assert.equal(report.records.length,8);assert.equal(report.counts.counterexamples,8);assert.equal(report.counts.abstentions,0);assert.equal(report.counts.unsupportedConstructs,0);
 for(const item of report.records){assert.match(item.classification,/not the original code/);assert.ok(item.sourceUrls.length);assert.equal(item.status,'COUNTEREXAMPLE_FOUND');}
});
