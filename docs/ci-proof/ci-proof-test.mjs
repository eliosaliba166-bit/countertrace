import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('replay the local composite-action CLI flow and verify saved transcripts',()=>{
 const script=fileURLToPath(new URL('../../ci-proof-run.mjs',import.meta.url));
 const run=spawnSync(process.execPath,[script],{encoding:'utf8',timeout:30000,windowsHide:true});
 assert.equal(run.status,0,run.stderr);
 const blocked=JSON.parse(fs.readFileSync(new URL('./blocked-run.json',import.meta.url)));
 const passing=JSON.parse(fs.readFileSync(new URL('./passing-run.json',import.meta.url)));
 assert.equal(blocked.ranLocally,true);assert.equal(blocked.githubRun,false);
 assert.equal(blocked.exitCode,1);assert.equal(blocked.sarif.version,'2.1.0');assert.ok(blocked.markdown.includes('COUNTEREXAMPLE_FOUND'));
 assert.equal(passing.exitCode,0);assert.ok(passing.markdown.includes('VERIFIED_WITHIN_BOUNDS'));
 assert.ok(passing.receipt.runs);assert.notEqual(blocked.baseCommit,blocked.badCommit);assert.notEqual(blocked.badCommit,blocked.fixedCommit);
});
