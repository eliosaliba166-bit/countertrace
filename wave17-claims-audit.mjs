import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const surfaces=['README.md','browser/index.html','submission/DEVPOST-TEXT.md','submission/FIVE-SENTENCE-PITCH.md','submission/JUDGE-QA.md'];
const sources=['REAL-BUG-CORPUS/RESULTS.json','JAFFLE-CONTRACT-EVIDENCE.json','EXTERNAL-AUDIT/RESULTS-V3.json','GOVERNANCE-EFFECTIVENESS-RESULTS.json','SCALE-RESULTS.json'];
const map=await readFile('docs/CLAIMS-MAP.md','utf8');
for(const path of [...surfaces,...sources]){await readFile(path);assert.ok(map.includes(path),`claims map missing ${path}`)}
const texts=Object.fromEntries(await Promise.all(surfaces.map(async p=>[p,await readFile(p,'utf8')])));
const evidence=Object.fromEntries(await Promise.all(sources.map(async p=>[p,await readFile(p,'utf8')])));
const all=Object.values(texts).join('\n');
const banned=[/proven correct/i,/100%\s*safe/i,/zero risk/i,/production-ready/i,/\bcustomers\b/i,/\bfirst\b/i,/state of the art/i,/(?<!\bnot )\boutperforms\b/i];
for(const re of banned)if(re.test(all))assert.fail(`banned overclaim: ${re}`);
for(const sentence of all.match(/[^.!?\n]*\busers\b[^.!?\n]*[.!?]?/gi)??[])
 if(!/\b(?:no|not|without)\b/i.test(sentence))assert.fail(`unnegated users claim: ${sentence.trim()}`);
const real=JSON.parse(evidence['REAL-BUG-CORPUS/RESULTS.json']);
const gov=JSON.parse(evidence['GOVERNANCE-EFFECTIVENESS-RESULTS.json']);
const scale=JSON.parse(evidence['SCALE-RESULTS.json']);
const models=JSON.parse(evidence['EXTERNAL-AUDIT/RESULTS-V3.json']);
assert.ok(real.rows.some(r=>r.detected===7&&r.total===7));
assert.equal(models.models.real,5);assert.equal(models.models.built,5);
assert.equal(models.mutations.authored,24);assert.equal(models.mutations.caught,24);
assert.deepEqual(gov.regimes.map(r=>r.falseApprovals.count),[5,5,0]);
const sqlite=scale.results.find(r=>r.engine==='SQLite'&&r.candidates===100000);
const pglite=scale.results.find(r=>r.engine==='PGlite'&&r.candidates===100000);
assert.equal(sqlite.summary.p50Ms,26.234);assert.equal(pglite.summary.p50Ms,2907.17);
const exact=['7/7','5/5','24/24','5/25','0/25','26.234','2,907.170'];
for(const token of exact)for(const p of surfaces.filter(p=>texts[p].includes(token)))
 assert.ok(map.includes(p)&&sources.some(s=>map.includes(s)),`${p}: ${token} lacks evidence mapping`);
assert.match(map,/7\/7 for each of three policies/);assert.match(map,/5\/5 models/);assert.match(map,/24\/24 authored mutations/);
console.log(`Wave 17 claims audit passed: ${surfaces.length} public surfaces, ${sources.length} evidence artifacts, ${exact.length} exact numeric checks.`);
