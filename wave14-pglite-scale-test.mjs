import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('Wave 14 PGlite scale reports latency, throughput, peak RSS and failure counts at four sizes',()=>{
 const report=JSON.parse(fs.readFileSync('WAVE14-PGLITE-SCALE.json','utf8'));
 assert.deepEqual(report.method.sizes,[100,1000,10000,100000]);assert.equal(report.method.trialsPerSize,5);
 assert.equal(report.rows.length,4);
 for(let i=0;i<4;i++){const row=report.rows[i];assert.equal(row.candidateCount,report.method.sizes[i]);assert.equal(row.trialsCompleted,5);assert.equal(row.failures.length,0);assert.equal(row.samples.length,5);assert.ok(row.latencyMs.p50>0);assert.ok(row.latencyMs.p95>=row.latencyMs.p50);assert.ok(row.throughputPerSecond.median>0);assert.ok(row.peakRssDeltaBytes>0);assert.ok(row.samples.every(x=>x.candidates===row.candidateCount&&x.mismatches===0));}
});
