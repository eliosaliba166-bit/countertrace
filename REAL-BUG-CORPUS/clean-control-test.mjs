import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanControls} from './clean-controls.mjs';
import {verify} from '../countertrace-api.mjs';

test('five authored clean numeric controls yield no false pass at budgets 2, 4 and 8',async()=>{
 let checked=0,falsePasses=0;
 for(const c of cleanControls)for(const budget of [2,4,8]){const r=await verify({sql:c.sql,contract:c.contract,budget});checked++;if(r.verdict!=='VERIFIED_WITHIN_BOUNDS')falsePasses++;}
 assert.equal(checked,15);assert.equal(falsePasses,0);
});
