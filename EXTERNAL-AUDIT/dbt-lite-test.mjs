import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {renderDbtLite} from './dbt-lite.mjs';

test('dbt-lite renders only its documented ref/source/config/comment subset',()=>{
 const out=renderDbtLite("-- note\n{{ config(materialized='table') }} select * from {{ ref('orders') }} join {{ source('app','users') }} u on 1=1 /* c */",{refs:{orders:'warehouse.orders'},sources:{'app.users':'raw.users'}});
 assert.equal(out.supported,true);assert.match(out.sql,/warehouse\.orders/);assert.match(out.sql,/raw\.users/);assert.doesNotMatch(out.sql,/config|note|\/\*/);
 const unsupported=renderDbtLite("select {{ dbt_utils.safe_divide('x','y') }}");
 assert.equal(unsupported.supported,false);assert.deepEqual(unsupported.unsupported,['dbt_utils.safe_divide']);
});

test('V2 records every frozen SQL file and discloses unavailable contracts',()=>{
 const freeze=JSON.parse(fs.readFileSync(new URL('./DBT-LITE-FREEZE.json',import.meta.url)));
 const result=JSON.parse(fs.readFileSync(new URL('./RESULTS-V2.json',import.meta.url)));
 const {hash,...manifest}=freeze;
 assert.equal(hash,'sha256:'+crypto.createHash('sha256').update(JSON.stringify(manifest)).digest('hex'));
 assert.equal(result.freezeHash,hash);assert.equal(result.models.length,freeze.records.length);
 assert.equal(result.counts.mutationsAuthored,0);assert.equal(result.counts.mutationsCaught,0);
 assert.ok(result.models.every(row=>['ABSTAINED','VERIFIED_WITHIN_BOUNDS'].includes(row.verdict)));
});
