import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtures} from './authored-adversarial.mjs';
import {verify} from '../countertrace-api.mjs';

test('five authored adversarial fixtures retain their golden verdicts',async()=>{
 assert.equal(fixtures.length,5);
 for(const f of fixtures){let verdict;try{verdict=(await verify({sql:f.sql,contract:f.contract,budget:8})).verdict;}catch{verdict='ABSTAINED';}assert.equal(verdict,f.expectedVerdict,f.id);}
});
