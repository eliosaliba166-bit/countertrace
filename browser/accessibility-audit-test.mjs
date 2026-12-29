import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

test('computed accessibility audit passes contrast, semantics, focus, motion, viewports and tap targets',async()=>{
 const run=spawnSync(process.execPath,['browser/accessibility-audit.mjs'],{encoding:'utf8',timeout:180000});assert.equal(run.status,0,run.stderr);
 const r=JSON.parse(await readFile('ACCESSIBILITY-RESULTS.json','utf8'));
 assert.deepEqual(r.sizes,[320,375,768,1366,1920]);assert.equal(r.failures.length,0);
 assert.ok(r.contrast.some(x=>x.scheme==='dark')&&r.contrast.some(x=>x.scheme==='light'));
 assert.ok(r.keyboard.length>0);assert.ok(r.reducedMotion.every(x=>x.pass));assert.ok(r.tapTargets.every(x=>x.failures.length===0));
});
