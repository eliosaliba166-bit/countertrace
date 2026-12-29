import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Wave 11 scale evidence includes measured CLI and browser worker outcomes at all four sizes',()=>{
 const result=JSON.parse(fs.readFileSync('WAVE11-SCALE.json','utf8'));
 assert.deepEqual(result.sizes,[100,1000,10000,100000]);assert.equal(result.trials,5);
 for(const engine of ['cli','browserWorker']){
  assert.equal(result[engine].length,4);
  for(let i=0;i<4;i++){const row=result[engine][i];assert.equal(row.domainCandidates,result.sizes[i]);assert.equal(row.samplesMs.length,5);assert.ok(row.p50Ms>0);assert.ok(row.p95Ms>=row.p50Ms);}
  assert.equal(result[engine][0].observations,100);assert.equal(result[engine][1].observations,1000);assert.equal(result[engine][2].observations,10000);assert.equal(result[engine][3].state.toLowerCase(),'abstained');
 }
});
