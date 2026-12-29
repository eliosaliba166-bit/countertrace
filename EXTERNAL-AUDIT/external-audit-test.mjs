import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';

test('external audit freeze is integrity checked before a complete result record',()=>{
 const freeze=JSON.parse(fs.readFileSync(new URL('./FREEZE.json',import.meta.url)));
 const results=JSON.parse(fs.readFileSync(new URL('./RESULTS.json',import.meta.url)));
 const {hash,...manifest}=freeze;
 assert.equal(hash,'sha256:'+crypto.createHash('sha256').update(JSON.stringify(manifest)).digest('hex'));
 assert.equal(results.freeze_hash,hash);
 assert.equal(freeze.records.length,10);
 assert.equal(new Set(freeze.records.map(x=>x.commit)).size,10);
 assert.equal(results.audited_sample_size,10);
 assert.equal(results.runs.length,10);
 assert.equal(results.status,'COMPLETE_BOUNDED_AUDIT');
 assert.ok(results.repository_counts.jaffle_shop_history_commits===1);
});
