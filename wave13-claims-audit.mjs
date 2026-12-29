import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const json=async p=>JSON.parse(await readFile(p,'utf8')),txt=async p=>readFile(p,'utf8');
const fuzz=await json('CROSS-ENGINE-FUZZ-RESULTS.json'),repair=await json('REPAIR-BENCHMARK-RESULTS.json'),robust=await json('ROBUSTNESS-RESULTS.json'),a11y=await json('ACCESSIBILITY-RESULTS.json');
assert.equal(fuzz.seed,130013);assert.equal(fuzz.generatorSha256,'3ead7ef79f032412676b968be68e263810f1875341d8c3222a0ecbcc4b188d60');assert.equal(fuzz.cases,2000);
assert.equal(fuzz.counts.equal+fuzz.divergences,2000);assert.equal(fuzz.counts.knownDialectGap,1674);assert.equal(fuzz.counts.unexplained,0);assert.equal(fuzz.counts.silentlyPassed,0);assert.ok(fuzz.examples.every(x=>x.reproduction.setup&&x.reproduction.query));
assert.equal(repair.counts.fixtures,3);assert.equal(repair.counts.repairsFound,1);assert.equal(repair.counts.holdoutPass,1);assert.equal(repair.counts.overfitRejected,2);assert.equal(repair.counts.probesUsed,160);assert.equal(repair.counts.roundsUsed,4);assert.equal(repair.dbtLite.authoredMutations,0);assert.equal(repair.rows.length,repair.counts.fixtures);
assert.equal(robust.seed,13001313);assert.equal(robust.generatedTotal,5000);assert.equal(robust.outputsOutsideTemp,0);for(const s of Object.values(robust.surfaces))assert.equal((s.crash??0)+(s.timeout??0),0);
assert.equal(a11y.failures.length,0);assert.deepEqual(a11y.sizes,[320,375,768,1366,1920]);assert.ok(a11y.pages.includes('docs.html'));
const gaps=await txt('docs/DIALECT-GAPS.md'),guide=await txt('browser/docs.html'),site=await txt('browser/index.html'),tryPage=await txt('browser/try-sql-engine.mjs');
for(const phrase of ['Mixed text and numeric operators','PostgreSQL resolves a common result type'])assert.ok(gaps.includes(phrase));assert.equal((guide.match(/<details>/g)||[]).length,12);assert.doesNotMatch(guide,/href="https?:/i);assert.match(guide,/7\/7/);assert.match(tryPage,/window function ROW_NUMBER/);assert.match(site,/160 \/ 4/);
for(const file of ['CROSS-ENGINE-FUZZ-RESULTS.json','REPAIR-BENCHMARK-RESULTS.json','ROBUSTNESS-RESULTS.json','ACCESSIBILITY-RESULTS.json']){const a=await txt(file),b=await txt(`browser/evidence/${file}`);assert.equal(createHash('sha256').update(a).digest('hex'),createHash('sha256').update(b).digest('hex'),file);}
console.log('Wave 13 claims audit passed: fuzz, repair, robustness, playground, accessibility, guide links, and bundled result files agree.');
