import fs from 'node:fs';
import assert from 'node:assert/strict';

const scale = JSON.parse(fs.readFileSync('SCALE-RESULTS.json', 'utf8'));
const gov = JSON.parse(fs.readFileSync('GOVERNANCE-EFFECTIVENESS-RESULTS.json', 'utf8'));
const first = JSON.parse(fs.readFileSync('FIRST-CLICK-RESULTS.json', 'utf8'));
const read = file => fs.readFileSync(file, 'utf8');
const publicText = [read('README.md'), read('submission/DEVPOST-TEXT.md'), read('submission/JUDGE-QA.md'), read('browser/index.html'), read('browser/app.mjs')].join('\n');
assert.equal(scale.results.find(x => x.engine === 'SQLite' && x.candidates === 100000).summary.p50Ms, 26.234);
assert.equal(scale.results.find(x => x.engine === 'PGlite' && x.candidates === 100000).summary.p50Ms, 2907.17);
assert.equal(gov.regimes[0].falseApprovals.count, 5); assert.equal(gov.regimes[0].falseApprovals.n, 25);
assert.equal(gov.regimes[2].falseApprovals.count, 0); assert.equal(gov.regimes[2].falseApprovals.n, 25);
// Wave 33 automatically runs the authored fixture at load, so this file now measures a repeat click.
assert.ok(Number.isFinite(first.timingsMs.clickToVerdict) && first.timingsMs.clickToVerdict > 0 && first.timingsMs.clickToVerdict < 3000); assert.equal(first.offOriginRequests, 0); assert.equal(first.consoleExceptions, 0);
for (const phrase of ['26.234 ms', '2,907.170 ms']) assert.ok(publicText.includes(phrase), `public claim ${phrase}`);
assert.doesNotMatch(publicText, /5\.52 million candidates|18\.12 ms p50/);
assert.match(read('docs/SCALE.md'), /What this does not show/);
assert.match(read('submission/DEVPOST-TEXT.md'), /No customer ROI/);
console.log('Wave 16 claims audit passed: scale, governance and first-click claims match recorded local results.');
