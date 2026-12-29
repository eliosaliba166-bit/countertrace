import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const python=process.argv[2];
if(!python)throw Error('Pass a trusted Python executable');
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const run=(original,candidate)=>{
 const child=spawnSync(process.execPath,[path('inspect-python-repair.mjs'),python,path(original),
  path(candidate),path('python-repair-spec.json')],{encoding:'utf8',timeout:70000,maxBuffer:1024*1024,windowsHide:true});
 assert.equal(child.status,0,child.stderr||child.error?.message);return JSON.parse(child.stdout);
};
assert.equal(run('python-batch-test-fixture.py','python-batch-clean-fixture.py').state,'review');
const failed=run('python-batch-test-fixture.py','python-batch-bad-holdout.py');
assert.equal(failed.summary.candidate.state,'complete');
assert.equal(failed.summary.candidateHoldout.state,'review');
assert.equal(failed.state,'abstain');
assert.equal(run('python-batch-clean-fixture.py','python-batch-clean-fixture.py').state,'no repair needed');
console.log('Python repair checks passed for valid, holdout-failing and unnecessary candidates.');
