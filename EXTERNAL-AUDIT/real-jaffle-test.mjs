import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import crypto from 'node:crypto';

const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
test('real jaffle models, frozen contracts, mutations and equal-budget baselines replay',()=>{
 execFileSync(process.execPath,['EXTERNAL-AUDIT/real-jaffle.mjs'],{stdio:'pipe'});
 const result=read('./RESULTS-V3.json'),freeze=read('./JAFFLE-CONTRACTS.json');
 const frozenBody={schemaVersion:freeze.schemaVersion,source:freeze.source,models:freeze.models,contracts:freeze.contracts};
 assert.equal(freeze.sha256,crypto.createHash('sha256').update(JSON.stringify(frozenBody,null,2)+'\n').digest('hex'));
 assert.deepEqual(result.contractFreeze,{file:'EXTERNAL-AUDIT/JAFFLE-CONTRACTS.json',sha256:freeze.sha256,verifiedBeforeMutationRun:true});
 assert.equal(result.models.real,5);assert.equal(result.models.built,5);
 assert.deepEqual(result.models.sqliteRowCounts,{stg_customers:100,stg_orders:99,stg_payments:113,orders:99,customers:100});
 assert.equal(result.models.semanticDifferences.length,0);
 assert.equal(result.contractResults[0].checks.paymentsDecimal,true);
 assert.equal(result.contractResults[1].checks.paymentsDecimal,false);
 assert.equal(result.contractResults[1].paymentDecimalFailures.length,4);
 assert.equal(result.engineFindings.integerDivisionVsDecimalContract.pgliteGeneratedFailures,4);
 assert.equal(result.engineFindings.integerDivisionVsDecimalContract.generatedEngineDifferences,0);
 assert.equal(result.mutations.authored,24);assert.equal(result.mutations.caught,24);
 for(const baseline of Object.values(result.mutations.baselines)){assert.equal(baseline.total,24);assert.equal(baseline.budgetPerMutation,2);assert.equal(baseline.abstentions,0);}
 assert.equal(result.mutations.baselines.countertrace.caught,24);
 assert.equal(result.mutations.baselines.boundaryValue.caught,23);
 assert.equal(result.mutations.baselines.constantSeeding.caught,23);
 assert.equal(result.mutations.baselines.random.caught,22);
 assert.equal(result.supportGaps.modelFiles,5);assert.equal(result.supportGaps.windowFunctions,6);assert.equal(result.supportGaps.lateralJoins,0);assert.equal(result.supportGaps.dialectFunctionInvocations,7);
});
