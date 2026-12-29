import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDbtLite } from './try-sql-engine.mjs';
import { readFile } from 'node:fs/promises';

test('dbt-lite renderer resolves ref and source and infers a reviewable bounded contract',()=>{
 const ref=renderDbtLite("select case when amount > 10 then floor(amount / 2) else 0 end as half from {{ ref('orders') }}");
 assert.equal(ref.ok,true,ref.error);assert.match(ref.rendered,/"orders"/);assert.equal(ref.relations[0].kind,'ref');assert.equal(ref.contract.expected,ref.expression);assert.equal(ref.label,'Inferred, review');
 const source=renderDbtLite("select amount + tax as gross from {{ source('raw','orders') }}");
 assert.equal(source.ok,true,source.error);assert.match(source.rendered,/"raw_orders"/);assert.equal(source.relations[0].kind,'source');
});
test('unsupported window functions name the construct and supported forms',()=>{
 const r=renderDbtLite('select row_number() over (order by amount) as rn from {{ ref("orders") }}');assert.equal(r.ok,false);assert.match(r.error,/unsupported construct: window function ROW_NUMBER/);assert.match(r.error,/supported forms:/);assert.match(r.error,/supported-forms list/);
 const bad=renderDbtLite("select a from {{ ref('bad-name') }}");assert.equal(bad.ok,false);assert.match(bad.error,/invalid ref\/source arguments/);
});
test('plain expressions accept only the numeric scalar grammar',()=>{
 assert.equal(renderDbtLite('case when a > 5 then a else 0 end').ok,true);
 assert.match(renderDbtLite('coalesce(a, 0)').error,/unsupported construct: function COALESCE/);
});
test('playground exposes labelled editable controls, starters and URL-hash sharing',async()=>{
 const html=await readFile(new URL('./try-sql.html',import.meta.url),'utf8'),js=await readFile(new URL('./try-sql.mjs',import.meta.url),'utf8');
 for(const id of ['sql-input','contract-min','contract-max','contract-expected'])assert.match(html,new RegExp(`for="${id}"`));
 for(const id of ['starter-expression','starter-ref','starter-source'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(html,/aria-live="polite"/);assert.match(html,/supported-forms/);assert.match(js,/location\.hash/);assert.match(js,/new Worker/);
});
