import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {siteFiles} from './browser/site-files.mjs';

test('front-page Wave 14 evidence links resolve to matching local results',()=>{
 const html=fs.readFileSync('browser/index.html','utf8');
 for(const file of ['evidence/real-bug-results.json','evidence/EXTERNAL-AUDIT-RESULTS-V3.json','evidence/governance-ablation-results.json','evidence/scale-results.json','evidence/ci-blocked-run.json']){
  assert.ok(html.includes(`href="./${file}"`));assert.ok(siteFiles.includes(file));assert.ok(fs.existsSync(`browser/${file}`));
 }
 const real=JSON.parse(fs.readFileSync('browser/evidence/EXTERNAL-AUDIT-RESULTS-V3.json','utf8'));
 const scale=JSON.parse(fs.readFileSync('browser/evidence/scale-results.json','utf8'));
 const governance=JSON.parse(fs.readFileSync('browser/evidence/governance-ablation-results.json','utf8'));
 assert.equal(real.models.real,5);assert.equal(real.models.built,5);assert.equal(real.mutations.caught,24);
 assert.equal(scale.results.find(row=>row.engine==='SQLite'&&row.candidates===100000).summary.completed,5);
 assert.equal(governance.rows.find(row=>row.safeguard==='hold-out check').with.falseApprovals.errors,0);
 assert.ok(html.includes('5/5</strong> real jaffle models built'));assert.ok(html.includes('24/24</strong> authored mutations caught'));assert.ok(html.includes('26.234 ms p50'));
 const app=fs.readFileSync('browser/app.mjs','utf8');assert.match(app,/Open real-model evidence/);assert.match(app,/Open effectiveness results/);assert.match(app,/not a live recording/);assert.ok(siteFiles.includes('agent-trace-recorded.mp4'));
});
