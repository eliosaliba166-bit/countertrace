import fs from 'node:fs';
import assert from 'node:assert/strict';

const result=JSON.parse(fs.readFileSync('WAVE7-RESULTS.json','utf8'));
assert.equal(result.mechanisms.O1.permittedChangeFixture,'WITHIN_INTENT_BOUNDS');
assert.equal(result.mechanisms.O1.unauthorizedChangeFixture,'PRESERVATION_VIOLATED');
assert.equal(result.mechanisms.O2.regions,3);assert.equal(result.mechanisms.O2.untouched,2);assert.equal(result.mechanisms.O2.coveragePercent,33);
assert.equal(result.mechanisms.O3.duplicateKeyFragilityDetected,true);assert.equal(result.mechanisms.O4.insufficiencyVariantFound,true);
assert.equal(result.records[0].results.riskGuided.probesToFirstWitness,2);assert.equal(result.records[0].results.constantSeeding.probesToFirstWitness,1);
assert.equal(result.corpus.status,'not applicable');assert.ok(result.freezeSha256);
const readme=fs.readFileSync('README.md','utf8');for(const phrase of ['intent violations','assumptions','untested input regions'])assert.ok(readme.includes(phrase),`missing Wave 7 scope phrase: ${phrase}`);
const architecture=fs.readFileSync('ARCHITECTURE.md','utf8');for(const term of ['property-based','boundary-value','mutation','metamorphic','differential SQL testing','explicit abstention'])assert.ok(architecture.includes(term),term);
const comparison=fs.readFileSync('COMPARISON.md','utf8');assert.ok(comparison.includes('The local implementations and fixtures are project-authored'));
const checker=fs.readFileSync('verify-certificate.mjs','utf8');assert.ok(checker.includes('Ed25519 receipt signature mismatch'));assert.ok(checker.includes('Residual-risk map does not match recorded probes'));
console.log('Wave 7 claims audit passed; fixture claims match the frozen result file and prior work is named.');
