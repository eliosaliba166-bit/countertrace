import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

test('one-command demo blocks, repairs, verifies and checks a certificate',()=>{
 const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
 const result=spawnSync(process.execPath,['tools/demo.mjs'],{cwd:root,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 for(const line of ['blocked: COUNTEREXAMPLE_FOUND','repaired: floor(a*(10000-d)/10000)','re-checked: VERIFIED_WITHIN_BOUNDS','certificate written:','certificate checked: valid'])assert.ok(result.stdout.includes(line),`Missing ${line}\n${result.stdout}`);
});
