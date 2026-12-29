import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {auditBatchRuns} from './batch.mjs';
const python=process.argv[2];
if(!python)throw Error('Pass a trusted Python executable');
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const invoke=module=>spawnSync(process.execPath,[path('inspect-python-batch.mjs'),python,
 path(module),path('python-batch-spec.json')],{encoding:'utf8',timeout:20000,maxBuffer:1024*1024,windowsHide:true});
const good=invoke('python-batch-test-fixture.py');
assert.equal(good.status,0,good.stderr);
const report=JSON.parse(good.stdout);
assert.equal(report.state,'review');
assert.equal(report.report.status,'Context-dependent behavior observed');
assert.equal(report.report.conflicts[0].input,2);
const bad=invoke('python-batch-worker.py');
assert.notEqual(bad.status,0);
assert.match(bad.stderr,/Python worker failed/);
const reduced=spawnSync(process.execPath,[path('inspect-python-batch.mjs'),python,
 path('python-batch-test-fixture.py'),path('python-batch-long-spec.json'),'--minimize'],
 {encoding:'utf8',timeout:20000,maxBuffer:1024*1024,windowsHide:true});
assert.equal(reduced.status,0,reduced.stderr);
const witness=JSON.parse(reduced.stdout).reduction.witness;
assert.equal(witness.inputs.length,2);assert.equal(witness.singleDeletionMinimal,true);
assert.equal(witness.target,2);
const unstable=spawnSync(process.execPath,[path('inspect-python-batch.mjs'),python,
 path('python-batch-unstable-fixture.py'),path('python-batch-long-spec.json'),'--minimize'],
 {encoding:'utf8',timeout:20000,maxBuffer:1024*1024,windowsHide:true});
assert.equal(unstable.status,0,unstable.stderr);
assert.equal(JSON.parse(unstable.stdout).state,'abstain');
assert.equal(JSON.parse(unstable.stdout).reduction.state,'abstain');
const exported=spawnSync(process.execPath,[path('inspect-python-batch.mjs'),python,
 path('python-batch-test-fixture.py'),path('python-batch-spec.json'),'--runs-only'],
 {encoding:'utf8',timeout:20000,maxBuffer:1024*1024,windowsHide:true});
assert.equal(exported.status,0,exported.stderr);
assert.ok(Array.isArray(JSON.parse(exported.stdout)));
assert.equal(auditBatchRuns(JSON.parse(exported.stdout),{scale:60}).status,'Context-dependent behavior observed');
console.log('Python connector checks passed for context drift and invalid modules.');
