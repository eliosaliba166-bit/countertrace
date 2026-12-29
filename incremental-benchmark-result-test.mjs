import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('incremental re-verification benchmark records a measured speedup and exact reuse counts',()=>{
 const result=JSON.parse(fs.readFileSync('WAVE11-INCREMENTAL-RESULTS.json','utf8'));
 assert.equal(result.method.models,100);assert.equal(result.method.trials,20);assert.equal(result.baseline.checks,100);assert.equal(result.incremental.checks,1);assert.equal(result.incremental.reused,99);assert.ok(result.speedup.median>1);assert.equal(result.speedup.checkReductionPercent,99);
});
