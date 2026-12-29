import test from 'node:test';
import assert from 'node:assert/strict';
import {reverifyIncrementally} from './incremental-reverification.mjs';

const model=(id,dependsOn=[])=>({id,dependsOn,sql:'select amount from payments',expectedSql:'select amount from payments',fixtures:{payments:{columns:[{name:'amount',type:'INTEGER'}],rows:[[10]]}}});
test('incremental re-verification reuses unchanged results and invalidates changed descendants',()=>{
 const models=[model('a'),model('b',['a']),model('c',['b']),model('independent')],evaluate=m=>({verdict:m.sql.includes('+ 1')?'COUNTEREXAMPLE_FOUND':'VERIFIED_WITHIN_BOUNDS',observations:1});
 const first=reverifyIncrementally({models,evaluate});assert.equal(first.checked,4);assert.equal(first.reused,0);
 const second=reverifyIncrementally({models,evaluate,cache:first.cache});assert.equal(second.checked,0);assert.equal(second.reused,4);
 const changed=models.map(x=>({...x}));changed[0].sql+=' + 1';const third=reverifyIncrementally({models:changed,evaluate,cache:first.cache});assert.equal(third.checked,3);assert.equal(third.reused,1);assert.deepEqual(third.invalidated,['a','b','c']);assert.equal(third.state,'COUNTEREXAMPLE_FOUND');
});
test('incremental cache refuses missing dependencies and cycles',()=>{
 const evaluate=()=>({verdict:'VERIFIED_WITHIN_BOUNDS'});
 assert.throws(()=>reverifyIncrementally({models:[model('a',['missing'])],evaluate}),/Unknown dependency/);
 assert.throws(()=>reverifyIncrementally({models:[model('a',['b']),model('b',['a'])],evaluate}),/Dependency cycle/);
});
