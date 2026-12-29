// Reproduce local support for the curated score. This cannot establish novelty,
// independent utility or competition outcomes. It never promotes a score.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {validateEvidenceLimits,scoreLevels,scoreBands} from './score.mjs';
const root=fileURLToPath(new URL('./',import.meta.url));
const dimensions=[
 {name:'architecture',tests:['verify-dbt-duckdb-evidence.mjs','external-probes-test.mjs','sql-oracles-test.mjs','selective-risk-test.mjs','jaffle-batch-test.mjs','workspace-csv-audit-test.mjs','boundary-investigator-test.mjs','dbt-column-review-test.mjs','datatrace-paired-test.mjs','contract-coverage-test.mjs','dbt-coverage-test.mjs','dbt-bundle-test.mjs','autonomous-join-test.mjs','repair-coverage-test.mjs','lineage-agent-test.mjs','incident-test.mjs','dbt-context-test.mjs','dbt-probe-plan-test.mjs','dbt-projection-test.mjs','dbt-learned-rank-test.mjs','dbt-robust-probe-test.mjs','dbt-learned-probe-test.mjs','probe-stress-test.mjs','dbt-open-set-guard-test.mjs','datatrace-test.mjs','source-probes-test.mjs','active-sql-test.mjs','jaffle-active-test.mjs','dbt-sqlite-agent-test.mjs','verify-real-dbt.mjs'],
  files:['evaluate-jaffle-batches.mjs','JAFFLE-BATCH-EVIDENCE.json','workspace-csv-audit.mjs','dbt-column-review.mjs','inspect-dbt-columns.mjs','extract-dbt-column-context.py','extract-datatrace-columns.py','sql-predicate-context.py',
   'capture-column-artifacts.mjs','column-evidence.mjs','datatrace-column-study.mjs','DATATRACE-COLUMN-LINEAGE.json',
   'DATATRACE-COLUMN-STUDY.json','DBT-COLUMN-GUIDE.md','examples/column-context/manifest.json',
   'examples/column-context/results.json','examples/column-context/context.json','examples/column-context/receipt.json',
   'datatrace-paired-study.mjs','dbt-issue-ranker.mjs','dbt-issue-review.mjs','inspect-dbt-issues.mjs',
   'extract-datatrace-static.py','DATATRACE-STATIC-FIXTURE.json','DATATRACE-PAIRED-STUDY.json','DATATRACE-PAIRED-GUIDE.md',
   'contract-coverage-planner.mjs','inspect-boundary-contract.mjs','example-boundary-contract.json','capture-jaffle-contract.mjs','JAFFLE-CONTRACT-EVIDENCE.json','dbt-boundary-study.mjs','dbt-coverage-agent.mjs','DBT-BOUNDARY-COVERAGE.json','DBT-BOUNDARY-GUIDE.md','capture-dbt-agent-bundle.mjs','verify-dbt-bundle.mjs','render-dbt-bundle.mjs','DBT-AGENT-REPLAY-BUNDLE.json',
   'DBT-AGENT-REPLAY.html','DBT-BUNDLE-GUIDE.md','autonomous-join-agent.mjs','sqlite-join-tool.mjs','demo-autonomous-join.mjs','evaluate-autonomous-join.mjs',
   'AUTONOMOUS-JOIN-EVIDENCE.json','AUTONOMOUS-JOIN-GUIDE.md','agent.mjs','core.mjs','lineage-agent.mjs','incident-demo.mjs','dbt-triage.mjs','dbt-context.mjs','dbt-probe-plan.mjs',
   'dbt-projection-demo.mjs','examples/dbt-expectations-manifest-projection.json','examples/dbt-expectations-results-projection.json',
   'dbt-learned-rank.mjs','DBT-RANK-MODEL-V2.json','DBT-RANK-STUDY-V2.json','dbt-rank-study.mjs',
   'dbt-robust-probe.mjs','DBT-ROBUST-PROBE-STUDY.json','evaluate-robust-probe.mjs',
   'dbt-learned-probe.mjs','evaluate-learned-probe.mjs','DBT-LEARNED-PROBE-STUDY.json',
   'evaluate-probe-stress.mjs','DBT-PROBE-STRESS.json','dbt-open-set-guard.mjs','evaluate-open-set.mjs','DBT-OPEN-SET-STUDY.json',
   'dbt-source-review.mjs','evaluate-datatrace.mjs','DATATRACE-FIXTURE.json','DATATRACE-EVALUATION.json',
   'dbt-source-probes.mjs','evaluate-source-probes.mjs','SOURCE-PROBE-EVALUATION.json',
   'active-sql-diagnosis.mjs','active-sql-study.mjs','ACTIVE-SQL-STUDY.json','inspect-active-sql.mjs','active-sql-page.mjs',
   'jaffle-active-sql.mjs','JAFFLE-ACTIVE-STUDY.json','JAFFLE-ACTIVE-DOMAIN.json',
   'dbt-real-agent.mjs','run-dbt-lab.mjs','evaluate-real-dbt.mjs','REAL-DBT-AGENT-EVIDENCE.json','DBT-LAB-REQUIREMENTS.txt'],
  limit:'Local behavior checks. Production reliability and model advantage remain unverified.'},
 {name:'originality',tests:['provenance-challenge-test.mjs','sum-provenance-test.mjs','stripe-conversion-test.mjs'],
  files:['provenance-challenge.mjs','sum-provenance.mjs','stripe-conversion-replay.mjs','ALTERNATIVES.md'],
  limit:'Reproduces constructed comparisons. These do not establish novelty or superiority.'},
 {name:'utility',tests:['report-retrieval-test.mjs','case-report-test.mjs','group-count-audit-test.mjs','pandas-join-test.mjs','capture-gate-test.mjs','join-payload-test.mjs','audit-csv-test.mjs','lineage-csv-test.mjs','study-uncertainty-test.mjs','relational-triage-test.mjs','relational-csv-test.mjs','blind-study-test.mjs','relational-scale-test.mjs','sql-advice-audit-test.mjs','join-canary-test.mjs','payment-boundary-test.mjs','jaffle-boundary-test.mjs','incremental-test.mjs'],
  files:['report-retrieval.mjs','evaluate-incident-retrieval.mjs','audit-report-contract.py','report-contract-study.py',
   'example-report-contract.json','example-report-contract.sql','REPORT-CONTRACT-STUDY.json',
   'DATATRACE-INCIDENT-RETRIEVAL.json','REPORT-INTENT-GUIDE.md','case-report.mjs','investigate-case.mjs','verify-case-report.mjs','CASE-REPORT-GUIDE.md','example-case-report/report.html',
   'example-case-report/report.json','group-count-audit.mjs','inspect-group-counts.mjs','replay-equal-rowcount.mjs','audit-equal-rowcount.mjs',
   'EQUAL-ROWCOUNT-REPLAY.json','EQUAL-ROWCOUNT-AUDIT.json','EQUAL-ROWCOUNT-GUIDE.md',
   'pandas-join-observations.py','pandas-join-check.mjs','verify-pandas-join.mjs','PANDAS-JOIN-EVIDENCE.json','PANDAS-JOIN-GUIDE.md',
   'capture-gate.mjs','inspect-capture.mjs','capture-study.mjs','CAPTURE-GATE-EVIDENCE.json','CAPTURE-GATE-GUIDE.md',
   'join-payload-audit.mjs','inspect-join-payload.mjs','join-payload-study.mjs','JOIN-PAYLOAD-EVIDENCE.json','JOIN-PAYLOAD-GUIDE.md',
   'audit-csv.mjs','lineage.mjs','analyze-study-uncertainty.mjs','relational-triage.mjs','relational-fixture.mjs','RELATIONAL-TRIAGE-STUDY.json',
   'relational-csv.mjs','EXAMPLE-RELATIONAL-PACKET.json','inspect-relational-csv.mjs','verify-relational-csv.mjs',
   'blind-study.mjs','blind-study.html','blind-study-cli.mjs','BLIND-STUDY-DESIGN-CHECK.json',
   'csv-records.mjs','relational-csv-buffered.mjs','benchmark-relational-scale.mjs','RELATIONAL-SCALE-EVIDENCE.json',
   'sql-advice-audit.mjs','SQL-ADVICE-AUDIT.json','join-canary.mjs','inspect-join-canary.mjs',
   'evaluate-join-canary.mjs','JOIN-CANARY-EVALUATION.json','JOIN-CANARY-GUIDE.md','join-canary-sql.mjs','EXAMPLE-JOIN-CANARY.sql',
   'payment-boundary.mjs','payment-boundary-study.mjs','PAYMENT-BOUNDARY-STUDY.json','payment-review-page.mjs',
   'jaffle-boundary-replay.mjs','JAFFLE-BOUNDARY-REPLAY.json','incremental-review.mjs','incremental-study.mjs',
   'INCREMENTAL-STUDY.json','incremental-page.mjs','example-incremental-issue.json'],
  limit:'Checks workflows and study calculations. No independent operator outcomes are established.'},
 {name:'execution',tests:['verify-contract-visual.mjs','contract-review-server-test.mjs','case-visual-test.mjs','payload-review-server-test.mjs','showcase-test.mjs','incident-cache-test.mjs','readiness-test.mjs','showcase-layout-test.mjs','current-walkthrough-test.mjs','join-review-test.mjs','export-join-review-test.mjs','join-review-server-test.mjs','join-canary-sql-test.mjs','dbt-ai-review-test.mjs','investigation-workspace-test.mjs'],
  files:['contract-review-server.mjs','capture-contract-review.mjs','verify-contract-visual.mjs','CONTRACT-REVIEW-VISUAL.json',
   'contract-review-initial-1440.png','contract-review-initial-390.png','contract-review-result-1440.png','contract-review-result-390.png',
   'contract-review-columns-1440.png','contract-review-columns-390.png',
   'verify-case-visual.mjs','capture-case-report.mjs','CASE-REPORT-VISUAL.json','case-report-1440.png','case-report-390.png',
   'payload-review-server.mjs','showcase-server.mjs','showcase.html','SHOWCASE-CDP-EVIDENCE.json','SHOWCASE-VISUAL-EVIDENCE.json',
   'showcase-desktop.png','showcase-mobile.png','verify-showcase-visual.mjs','SHOWCASE-WALKTHROUGH-EVIDENCE.json',
   'SHOWCASE-WALKTHROUGH-CAPTURE.json','SHOWCASE-WALKTHROUGH-RESPONSES.json','showcase-current-walkthrough.mp4',
   'build-join-review.mjs','join-review.template.html','join-review.html','render-join-review.mjs',
   'verify-join-review.mjs','export-join-review.mjs','JOIN-REVIEW-VISUAL.json','join-review-1440.png','join-review-390.png',
   'join-review-server.mjs','verify-join-server-evidence.mjs','JOIN-SERVER-BROWSER-EVIDENCE.json','join-server-1440.png','join-server-390.png',
   'dbt-ai-review.mjs','build-dbt-ai-review.mjs','dbt-ai-review.html','dbt-ai-review.template.html',
   'investigation-workspace.mjs','INVESTIGATION-VISUAL.json','verify-investigation-visual.mjs',
   'investigate-initial-1440.png','investigate-initial-390.png','investigate-followup-1440.png','investigate-followup-390.png',
   'INVESTIGATION-WALKTHROUGH.mp4','INVESTIGATION-VIDEO-EVIDENCE.json','verify-investigation-video.mjs'],
  limit:'Local HTTP and readiness checks. Public access and deployment remain unverified.'}
];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=name=>readFile(join(root,name));
const rubric=JSON.parse(await read('JUDGE-EVIDENCE.json'));
const product=rubric.projects.find(p=>p.name==='Countertrace');
if(!product)throw Error('Missing Countertrace rubric');
const ceiling=validateEvidenceLimits(product.levels,product.qualityBands,product.independentEvidence,rubric.weights);
const results=[];
for(const d of dimensions){
 const run=spawnSync(process.execPath,['--test','--test-reporter=tap',...d.tests],
  {cwd:root,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024,windowsHide:true});
 const count=Number(run.stdout?.match(/^# tests (\d+)$/m)?.[1]??0);
 const passed=Number(run.stdout?.match(/^# pass (\d+)$/m)?.[1]??0);
 if(run.error||run.status!==0||!count||count!==passed)
  throw Error(d.name+' checks failed: '+(run.error?.message||run.stderr||run.stdout));
 const files=[];
 for(const path of [...d.tests,...d.files])files.push({path,sha256:digest(await read(path))});
 results.push({dimension:d.name,tests:count,passed,files,limit:d.limit});
}
const report={scope:'Reproduced local checks supporting a human-curated assessment. No automatic score promotion.',
 rubricHash:digest(await read('JUDGE-EVIDENCE.json')),evidenceScore:scoreLevels(product.levels,rubric.weights),
 qualityScenario:scoreBands(product.qualityBands,rubric.weights),evidenceCeiling:ceiling.maximum,dimensions:results};
const snapshot=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--write'))await writeFile(join(root,'JUDGE-LOCAL-AUDIT.json'),snapshot);
else if((await read('JUDGE-LOCAL-AUDIT.json')).toString('utf8')!==snapshot)
 throw Error('Judge audit snapshot is stale. Review changes before using --write.');
console.log(JSON.stringify({evidenceScore:report.evidenceScore,qualityScenario:report.qualityScenario,
 evidenceCeiling:report.evidenceCeiling,checks:results.map(r=>({dimension:r.dimension,passed:r.passed}))},null,2));




