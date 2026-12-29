import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {buildCaseReport,renderCaseReport} from './case-report.mjs';
const root=new URL('./',import.meta.url);
const read=n=>readFile(new URL(n,root),'utf8');
const [m,o,c,j,dm,dr,json,html]=await Promise.all(['example-capture-manifest.json',
 'example-capture-orders.csv','example-capture-customers.csv','example-capture-joined.csv',
 'examples/dbt-manifest.json','examples/dbt-run-results.json','example-case-report/report.json',
 'example-case-report/report.html'].map(read));
const report=buildCaseReport(JSON.parse(m),{orders:o,customers:c,joined:j},
 {dbt:{manifest:JSON.parse(dm),results:JSON.parse(dr),declaredCaptureId:'run-17'}});
assert.deepEqual(JSON.parse(json),report);assert.equal(html,renderCaseReport(report));
console.log('Verified example JSON and HTML against current inputs and code.');
