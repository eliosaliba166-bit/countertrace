import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';

test('Wave 14 governance ablation replays paired mutation and gate controls with intervals',()=>{
 execFileSync(process.execPath,['governance-ablation-wave14.mjs'],{stdio:'pipe'});
 const result=JSON.parse(fs.readFileSync('GOVERNANCE-ABLATION-RESULTS.json','utf8'));
 assert.equal(result.rows.length,4);
 assert.equal(result.method.badCases,25);assert.equal(result.method.goodCases,25);
 for(const row of result.rows){assert.equal(row.with.falseApprovals.n>0,true);assert.equal(row.without.falseBlocks.errors,0);assert.equal(row.with.falseBlocks.errors,0);assert.equal(row.with.falseApprovals.wilson95.length,2);}
 assert.deepEqual(result.method.seedOnlyMutations,['M01','M11','M12','M15']);
 assert.equal(result.rows[0].without.falseApprovals.errors,5);assert.equal(result.rows[0].with.falseApprovals.errors,0);
 assert.equal(result.rows[1].with.falseApprovals.errors,4);
 assert.equal(result.rows[2].with.falseApprovals.errors,0);
 assert.equal(result.rows[3].without.falseApprovals.errors,4);assert.equal(result.rows[3].with.falseApprovals.errors,0);
 assert.deepEqual(result.findings.noObservedFalseBlockEffect,result.rows.map(x=>x.safeguard));
});
