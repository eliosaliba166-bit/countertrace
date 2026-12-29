import {readFile,writeFile,mkdir,copyFile,stat,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,relative,sep,extname,join,isAbsolute} from 'node:path';
const root=fileURLToPath(new URL('./',import.meta.url));
if(!process.argv[2])throw Error('Pass a new runtime directory as the first argument');
const target=resolve(process.argv[2]);
const inside=relative(root,target);
if(!inside||(!inside.startsWith('..'+sep)&&inside!=='..'&&!isAbsolute(inside)))
 throw Error('Build outside the source directory');
const files=new Set(),queue=[...['build-dbt-browser-example.mjs','test-dbt-browser.mjs','DBT-BROWSER-GUIDE.md','browser/dbt-artifact-review.mjs','browser/dbt-worker.js','browser/dbt.html','browser/dbt-page.mjs','browser/dbt-example.json'],...['browser-mutation-corpus.mjs','evaluate-browser-mutations.mjs','BROWSER-MUTATION-FREEZE.json','BROWSER-MUTATION-STUDY.json','public-fix-search.mjs','evaluate-public-fix-search.mjs','PUBLIC-FIX-PATCHES.json','PUBLIC-FIX-SEARCH-FREEZE.json','PUBLIC-FIX-SEARCH-STUDY.json','PUBLIC-FIX-LICENSES.md','REVIEW-FIXES-GUIDE.md','browser/branch-planner.mjs','browser/contracts-engine.mjs','browser/contracts.html','browser/contracts-page.mjs','browser/public-fix-search.mjs','browser/public-search-engine.mjs','browser/public-search.html','browser/public-search-page.mjs'],...['sql-boundary-candidates-v8.py','sql-boundary-candidates-v9.py','browser/planner-v2.mjs','shifted-probe-corpus.mjs','evaluate-shifted-probes.mjs','evaluate-shifted-probes-v2.mjs','SHIFTED-PROBE-FREEZE.json','SHIFTED-PROBE-STUDY.json','SHIFTED-PROBE-V2-FREEZE.json','SHIFTED-PROBE-V2-STUDY.json'],...['sql-boundary-candidates-v6.py','sql-boundary-candidates-v7.py','power-probe-corpus.mjs','evaluate-power-probes.mjs','evaluate-power-probes-v2.mjs','POWER-PROBE-FREEZE.json','POWER-PROBE-STUDY.json','POWER-PROBE-V2-FREEZE.json','POWER-PROBE-V2-STUDY.json','POWER-PROBE-GUIDE.md'],'CASE-STUDY.md',...['sql-boundary-candidates-v5.py','square-probe-corpus.mjs','evaluate-square-probes.mjs','build-square-extension.mjs','SQUARE-EXTENSION-PLANS.json','SQUARE-PROBE-FREEZE.json','SQUARE-PROBE-STUDY.json','constant-seed-baseline.py','evaluate-constant-baseline.mjs','CONSTANT-BASELINE-FREEZE.json','CONSTANT-BASELINE-STUDY.json','audit-sql-expression.py','audit-sql-expression.mjs','audit-sql-expression-test.mjs','example-duckdb-expression.sql','sql-expression-handler.mjs','sql-expression-handler-test.mjs','LOCAL-SQL-AUDIT.md','BROWSER-BUILD-GUIDE.md','STRIPE-FIX-SOURCES.json','STRIPE-APACHE-LICENSE.txt','stripe-fix-fixtures.mjs','evaluate-stripe-fixes.mjs','STRIPE-FIX-FREEZE.json','STRIPE-FIX-STUDY.json','spike-pyodide.mjs','PYODIDE-SPIKE.json','build-browser-site.mjs','verify-browser-site.mjs','browser/app.mjs','browser/BROWSER-ASSETS.json','browser/browser-test.mjs','browser/engine.mjs','browser/expression.mjs','browser/index.html','browser/NOTICE.md','browser/planner.mjs','browser/serve.mjs','browser/site-files.mjs','browser/source-cases.html','browser/source-cases.mjs','browser/source-fixture-engine.mjs','browser/stripe-fix-fixtures.mjs','browser/style.css','browser/worker-integration-test.mjs','browser/worker.js','browser/write-asset-manifest.mjs','browser/vendor/fivetran/LICENSE','browser/vendor/sqljs/LICENSE','browser/vendor/sqljs/package.json','browser/vendor/sqljs/sql-wasm.js','browser/vendor/sqljs/sql-wasm.wasm'],'learned-policy-lab.mjs','learned-policy-lab-page.mjs','learned-policy-lab-test.mjs','learned-probe-policy.mjs','generated-probe-corpus.mjs','generated-probe-sql.mjs','train-probe-policy.mjs','evaluate-learned-probes.mjs','LEARNED-PROBE-MODEL.json','LEARNED-PROBE-HOLDOUT.json','stress-product-corpus.mjs','evaluate-stress-product.mjs','STRESS-PRODUCT-FREEZE.json','STRESS-PRODUCT-STUDY.json','EVENT-RULES-AUDIT.md','product-lab-cases.mjs','build-product-lab-plans.mjs','PRODUCT-LAB-PLANS.json','product-lab.mjs','product-lab-page.mjs','product-lab-test.mjs','sql-boundary-candidates-v3.py','sql-boundary-candidates-v4.py','whitebox-v3-corpus.mjs','evaluate-whitebox-v3.mjs','WHITEBOX-V3-FREEZE.json','WHITEBOX-V3-STUDY.json','whitebox-v4-corpus.mjs','evaluate-whitebox-v4.mjs','WHITEBOX-V4-FREEZE.json','WHITEBOX-V4-STUDY.json','suggest-sql-probes-v4.mjs','example-product-expression.sql','sql-boundary-candidates.py','sql-boundary-candidates-v2.py','whitebox-probe-corpus.mjs','evaluate-whitebox-probes.mjs','WHITEBOX-PROBE-FREEZE.json','WHITEBOX-PROBE-STUDY.json','whitebox-v2-corpus.mjs','evaluate-whitebox-v2.mjs','WHITEBOX-V2-FREEZE.json','WHITEBOX-V2-STUDY.json','suggest-sql-probes.mjs','example-price-expression.sql','PROBE-POLICY-STUDIES.md','build-sql-aware-plans.mjs','SQL-AWARE-PLANS.json','sql-aware-scenario.mjs','sql-aware-page.mjs','sql-aware-scenario-test.mjs','server.mjs','smoke.mjs','headless-check.mjs',
 'README.md','TECHNICAL-REFERENCE.md','REVIEW-RESPONSE.md',
 'evaluate-jaffle-batches.mjs','jaffle-batch-test.mjs','JAFFLE-BATCH-EVIDENCE.json','duckdb-jaffle-study.mjs',
 'dbt-duckdb-jaffle-study.py','verify-dbt-duckdb-evidence.mjs','replay-dbt-duckdb-probes.mjs','compare-dbt-detection.mjs','DBT-DETECTION-COMPARISON.json','DBT-DUCKDB-JAFFLE-EVIDENCE.json','DBT-DUCKDB-PROBE-REPLAY.json',
 ...['identity','tenfold','unknown_holdout'].flatMap(c=>['manifest.json','run_results.json','domain.json'].map(n=>'evidence/dbt-duckdb/'+c+'/'+n)),'START-HERE.md','ORDERS-STATUS.md','TOOL-COMPARISON.md','build-judge-package.mjs',
 'compare-headline-baselines.mjs','HEADLINE-EXTERNAL-BASELINES.json','compare-cents-baselines.mjs','CENTS-EXTERNAL-BASELINES.json',
 'compare-external-style-probes.mjs','external-probes-test.mjs','EXTERNAL-STYLE-PROBE-BASELINES.json',
 'sql-oracles.mjs','sql-oracles-test.mjs','SQL-ORACLE-EVIDENCE.json',
 'compare-sqlglot-relations.py','SQLGLOT-RELATION-COMPARISON.json','compare-sqlglot-ranks.mjs','SQLGLOT-RANK-COMPARISON.json',
 'evaluate-incident-holdout.mjs','fetch-incident-holdout.ps1','DATA-INCIDENT-HOLDOUT-FREEZE.json','DATA-INCIDENT-HOLDOUT-RESULT.json',
 'evaluate-selective-risk.mjs','selective-risk-test.mjs','SELECTIVE-RISK-EVIDENCE.json',
 'dbt-static-policy.mjs','evaluate-dbt-static-baseline.mjs','verify-dbt-static-baseline.mjs','DBT-STATIC-BASELINE-EVIDENCE.json',
 'dbt-structural-guard.mjs','dbt-structural-guard-test.mjs','structural-guard-lab.mjs',
 'evaluate-structural-guard.mjs','STRUCTURAL-GUARD-EVIDENCE.json',
 'capture-technical-walkthrough.mjs','render-technical-frames.mjs','verify-technical-walkthrough.mjs','TECHNICAL-WALKTHROUGH-EVIDENCE.json','TECHNICAL-WALKTHROUGH-TRACE.json','technical-walkthrough.mp4', ...Array.from({length:6},(_,i)=>'technical-frames/scene-'+(i+1)+'.png'),'capture-guided-walkthrough.mjs','verify-guided-walkthrough.mjs','GUIDED-WALKTHROUGH-EVIDENCE.json','guided-walkthrough.mp4',
 ...Array.from({length:6},(_,i)=>'guided-video-frames/frame-'+String(i+1).padStart(2,'0')+'.png'),
 'project-heldout-ranker.mjs','project-heldout-ranker-test.mjs','evaluate-project-heldout.mjs',
 'PROJECT-HELDOUT-RANKER.json','PROJECT-HELDOUT-GUIDE.md',
 'countertrace-workspace.mjs','countertrace-workspace-test.mjs','capture-workspace.mjs',
 'workspace-hero.html','workspace-csv-audit.mjs','workspace-csv-audit-test.mjs','example-orders.csv','example-payments.csv','example-outputs.csv',
 'verify-workspace-visual.mjs','WORKSPACE-VISUAL.json','workspace-home-1440.png','workspace-home-390.png',
 'workspace-planner-1440.png','workspace-planner-390.png','WORKSPACE-GUIDE.md',
 'jaffle-declared-workflow.mjs','jaffle-declared-workflow-test.mjs','evaluate-jaffle-declared-workflow.mjs',
 'JAFFLE-DECLARED-WORKFLOW.json','workspace-canary-1440.png','workspace-canary-390.png',
 'workspace-audit-1440.png','workspace-audit-390.png','workspace-replay-1440.png','workspace-replay-390.png','workspace-two-column-1440.png','workspace-two-column-390.png','workspace-export-1440.png','workspace-export-390.png',
 'declared-probe-planner.mjs','declared-probe-server.mjs','declared-probe-planner-test.mjs',
 'plan-declared-probes.mjs','example-declared-probes.json','evaluate-declared-probes.mjs',
 'DECLARED-PROBE-EVIDENCE.json','DECLARED-PROBE-GUIDE.md',
 'capture-declared-probes.mjs','verify-declared-probe-visual.mjs','DECLARED-PROBE-VISUAL.json',
 'declared-probes-1440.png','declared-probes-390.png',
 'compare-declared-probe-policies.mjs','DECLARED-PROBE-POLICIES.json',
 'boundary-investigator-experimental.mjs','generated-lineage-challenge.mjs','lineage-policy-holdout.mjs',
 'GENERATED-LINEAGE-CHALLENGE.json','LINEAGE-POLICY-HOLDOUT.json',
 'auditable-probe-agent.mjs','auditable-probe-agent-test.mjs','evaluate-auditable-agent.mjs','AUDITABLE-AGENT-STUDY.json','verify-two-column-export.mjs','CURRENT-RUBRIC-ASSESSMENT.md','two-column-export-audit.mjs','two-column-export-page.mjs','two-column-export-test.mjs','audit-two-column-export.mjs','example-pricing.csv','two-column-investigator.mjs','two-column-sql.mjs','two-column-page.mjs','two-column-test.mjs','evaluate-two-column.mjs','TWO-COLUMN-STUDY.json',
 'two-column-probe-bridge.mjs','compare-default-dbt-two-column.py','verify-default-dbt-two-column.mjs','DEFAULT-DBT-TWO-COLUMN.json',
 'benchmark-duckdb-scale.py','DUCKDB-SCALE-MEASUREMENTS.json','INDEPENDENT-REVIEW-RESPONSE.md','THIRD-PARTY.md',
 'dbt-evidence-replay.mjs','dbt-evidence-replay-test.mjs','boundary-investigator.mjs','boundary-investigation-lab.mjs','boundary-lab-server.mjs','boundary-investigator-test.mjs',
 'evaluate-boundary-investigation.mjs','BOUNDARY-INVESTIGATION-STUDY.json','BOUNDARY-INVESTIGATION-GUIDE.md',
 'capture-boundary-lab.mjs','verify-boundary-lab-visual.mjs','BOUNDARY-LAB-VISUAL.json','boundary-lab-1440.png','boundary-lab-390.png',
 'capture-boundary-walkthrough.mjs','verify-boundary-walkthrough.mjs','BOUNDARY-WALKTHROUGH-EVIDENCE.json','boundary-walkthrough.mp4',
 ...Array.from({length:6},(_,i)=>'boundary-video-frames/frame-'+String(i+1).padStart(2,'0')+'.png'),
 'dbt-boundary-investigation.mjs','evaluate-dbt-boundary-investigation.mjs','verify-dbt-boundary-investigation.mjs',
 'DBT-BRANCH-INVESTIGATION-EVIDENCE.json','DBT-BRANCH-INVESTIGATION-30S.json',
 'evidence/timeout-30s-source/boundary-investigator.mjs.txt','evidence/timeout-30s-source/dbt-boundary-investigation.mjs.txt',
 'report-retrieval.mjs','evaluate-incident-retrieval.mjs','report-retrieval-test.mjs','audit-report-contract.py',
 'report-contract-study.py','report-review-server.py','test-report-review-server.py','example-report-contract.json','example-report-contract.sql',
 'capture-report-review.mjs','verify-report-visual.mjs','REPORT-REVIEW-VISUAL.json',
 ...['control','review','snapshot'].flatMap(s=>[1440,390].map(w=>'report-review-'+s+'-'+w+'.png')),
 'sql-snapshot-review.py','test-sql-snapshot.py','test-snapshot-behavior.py','JAFFLE-DUCKDB-SNAPSHOT.json','JAFFLE-SNAPSHOT-STUDY.json','JAFFLE-SNAPSHOT-BEHAVIOR.json',
 ...['LICENSE','models_customers.sql','models_orders.sql','models_staging_stg_customers.sql',
  'models_staging_stg_orders.sql','models_staging_stg_payments.sql'].map(n=>'vendor/jaffle-duckdb/'+n),
 'REPORT-CONTRACT-STUDY.json','DATATRACE-INCIDENT-RETRIEVAL.json','REPORT-INTENT-GUIDE.md',
 'dbt-column-review.mjs','inspect-dbt-columns.mjs','extract-dbt-column-context.py','extract-datatrace-columns.py','sql-predicate-context.py',
 'capture-column-artifacts.mjs','column-evidence.mjs','datatrace-column-study.mjs','dbt-column-review-test.mjs','test-dbt-column-extractor.py',
 'DATATRACE-COLUMN-LINEAGE.json','DATATRACE-COLUMN-STUDY.json','DBT-COLUMN-GUIDE.md',
 ...['manifest.json','results.json','context.json','receipt.json'].map(n=>'examples/column-context/'+n),
 'datatrace-paired-study.mjs','datatrace-paired-test.mjs','dbt-issue-ranker.mjs','dbt-issue-review.mjs','inspect-dbt-issues.mjs',
 'extract-datatrace-static.py','DATATRACE-STATIC-FIXTURE.json','DATATRACE-PAIRED-STUDY.json','DATATRACE-PAIRED-GUIDE.md',
 ...['LICENSE','project_ecom.py','project_retails.py','project_warehouse.py','tasks.jsonl'].map(n=>'vendor/datatrace-static/'+n),
 'contract-review-server.mjs','contract-review-server-test.mjs','capture-contract-review.mjs',
 'verify-contract-visual.mjs','CONTRACT-REVIEW-VISUAL.json',
 ...['initial','result','columns'].flatMap(s=>[1440,390].map(w=>'contract-review-'+s+'-'+w+'.png')),
 'contract-coverage-planner.mjs','inspect-boundary-contract.mjs','contract-coverage-test.mjs',
 'example-boundary-contract.json','capture-jaffle-contract.mjs','JAFFLE-CONTRACT-EVIDENCE.json',
 'dbt-boundary-study.mjs','dbt-coverage-agent.mjs','dbt-coverage-test.mjs','DBT-BOUNDARY-COVERAGE.json','DBT-BOUNDARY-GUIDE.md',
 'capture-dbt-agent-bundle.mjs','verify-dbt-bundle.mjs','render-dbt-bundle.mjs','dbt-bundle-test.mjs',
 'DBT-AGENT-REPLAY-BUNDLE.json','DBT-AGENT-REPLAY.html','DBT-BUNDLE-GUIDE.md',
 'autonomous-join-agent.mjs','sqlite-join-tool.mjs','inspect-autonomous-join.mjs','demo-autonomous-join.mjs',
 'evaluate-autonomous-join.mjs','verify-autonomous-join.mjs','autonomous-join-test.mjs',
 'AUTONOMOUS-JOIN-EVIDENCE.json','AUTONOMOUS-JOIN-GUIDE.md','example-autonomous-join.json','example-autonomous-join.html',
 'capture-case-report.mjs','verify-case-visual.mjs','case-visual-test.mjs','CASE-REPORT-VISUAL.json','case-report-1440.png','case-report-390.png',
 'case-report.mjs','investigate-case.mjs','case-report-test.mjs','verify-case-report.mjs','CASE-REPORT-GUIDE.md',
 'example-case-report/report.json','example-case-report/report.html','examples/dbt-manifest.json','examples/dbt-run-results.json',
 'replay-equal-rowcount.mjs','audit-equal-rowcount.mjs','group-count-audit.mjs','inspect-group-counts.mjs',
 'group-count-audit-test.mjs','example-group-counts.json','EQUAL-ROWCOUNT-REPLAY.json','EQUAL-ROWCOUNT-AUDIT.json',
 'EQUAL-ROWCOUNT-GUIDE.md','vendor/dbt-utils-equal-rowcount/equal_rowcount.sql','vendor/dbt-utils-equal-rowcount/LICENSE',
 'pandas-join-observations.py','pandas-join-check.mjs','verify-pandas-join.mjs','pandas-join-test.mjs',
 'PANDAS-JOIN-EVIDENCE.json','PANDAS-JOIN-REQUIREMENTS.txt','PANDAS-JOIN-GUIDE.md',
 'capture-gate.mjs','inspect-capture.mjs','capture-gate-test.mjs','CAPTURE-GATE-GUIDE.md',
 'capture-study.mjs','CAPTURE-GATE-EVIDENCE.json',
 'example-capture-manifest.json','example-capture-orders.csv','example-capture-customers.csv','example-capture-joined.csv',
 'payload-review-server.mjs','payload-review-server-test.mjs',
 'join-payload-audit.mjs','inspect-join-payload.mjs','join-payload-study.mjs','join-payload-test.mjs','JOIN-PAYLOAD-EVIDENCE.json',
 'example-payload-orders.csv','example-payload-customers.csv','example-payload-joined.csv','JOIN-PAYLOAD-GUIDE.md',
 'order-multiset.mjs','order-multiset-test.mjs','dbt-extensions/orders_match_raw_multiset.sql',
 'run-jaffle-dbt.mjs','evaluate-jaffle-dbt.mjs','verify-jaffle-dbt.mjs','JAFFLE-DBT-EVIDENCE.json',
 'dbt-jaffle-lab/dbt_project.yml',...['raw_valid','staging_matches_raw','orders_match_raw','orders_match_stage'].map(n=>'dbt-jaffle-lab/tests/'+n+'.sql'),
 'run-dbt-lab.mjs','dbt-real-agent.mjs','evaluate-real-dbt.mjs','verify-real-dbt.mjs','REAL-DBT-AGENT-EVIDENCE.json','DBT-LAB-REQUIREMENTS.txt',
 ...['dbt_project.yml','profiles.yml','seeds/raw_payments.csv','models/stg_payments.sql','models/orders.sql',
  'macros/multiset_diff.sql',...['orders_match_raw','staging_matches_raw','orders_match_stage','raw_valid'].map(n=>'tests/'+n+'.sql')]
  .map(n=>'dbt-lab/'+n),
 'ZYRELYX-JUDGES-SPONSORS.md','value-model.mjs','estimate-value.mjs','value-model-test.mjs','example-value-assumptions.json',
 'local-review-server.mjs','local-review-server-test.mjs','local-key-review.mjs','local-key-review-test.mjs',
 'local-dbt-review.mjs','local-dbt-review-test.mjs','dbt-feedback.mjs','dbt-feedback-test.mjs',
 'dbt-sqlite-agent.mjs','local-dbt-agent-page.mjs','dbt-agent-demo-server.mjs','dbt-sqlite-agent-test.mjs','evaluate-dbt-sqlite-agent.mjs','DBT-SQLITE-AGENT-EVIDENCE.json',
 'evaluate-sequential-dbt.mjs','sequential-dbt-test.mjs','DBT-SEQUENTIAL-STUDY.json','LOCAL-REVIEW-GUIDE.md',
 'incremental-agent.mjs','run-incremental-agent.mjs','incremental-agent-test.mjs','agent-demo-server.mjs',
 'agent-container.mjs','Dockerfile.agent','agent-deployment-test.mjs','verify-agent-deployment.mjs','AGENT-DEPLOYMENT-EVIDENCE.json',
 'agent-trace-view.mjs','agent-trace-view-test.mjs',
 'sqlite-key-encoding.mjs','render-sqlite-key.mjs','sqlite-key-encoding-test.mjs','evaluate-sqlite-key.mjs','SQLITE-KEY-EVIDENCE.json',
 'surrogate-key-audit.mjs','surrogate-view.mjs','inspect-surrogate-keys.mjs','example-surrogate-keys.json',
 'evaluate-surrogate-key.mjs','surrogate-key-audit-test.mjs','SURROGATE-KEY-EVIDENCE.json','PUBLIC-CASE-CONTEXT.md',
 'agent-demo-server-test.mjs','evaluate-incremental-agent.mjs','INCREMENTAL-AGENT-EVIDENCE.json','INCREMENTAL-AGENT-GUIDE.md',
 'example-incremental-issue.json',
 'dbt-merge-evidence.mjs','inspect-dbt-merge.mjs','dbt-merge-evidence-test.mjs','source-agent-test.mjs',
 'example-compiled-merge.sql','evaluate-source-agent.mjs','SOURCE-AGENT-EVIDENCE.json','DBT-MERGE-SOURCE-GUIDE.md',
 'incremental-csv.mjs','incremental-csv-test.mjs','example-incremental-initial.csv',
 'example-incremental-incoming.csv','example-incremental-observed.csv',
 'incremental-report.mjs','render-incremental-report.mjs','incremental-report-test.mjs','example-incremental-report.html',
 'example-incremental-followup.json',
 'minimax-canary.mjs','inspect-minimax-canary.mjs','evaluate-minimax-canary.mjs',
 'minimax-canary-test.mjs','MINIMAX-CANARY-STUDY.json','MINIMAX-CANARY-GUIDE.md',
 'example-payment-boundary.json',
 'join-review-server.mjs','JOIN-CANARY-GUIDE.md','render-join-review.mjs','join-canary-sql.mjs','EXAMPLE-JOIN-CANARY.sql',
 'inspect-dbt-learned-probe.mjs','build-dbt-ai-review.mjs','dbt-ai-review.html','dbt-ai-review.template.html',
 'DBT-LEARNED-PROBE-STUDY.json','evaluate-learned-probe.mjs','DBT-PROBE-STRESS.json','evaluate-probe-stress.mjs',
 'DBT-OPEN-SET-STUDY.json','evaluate-open-set.mjs',
 'examples/dbt-probe-costs.json',
 'verify-join-server-evidence.mjs','JOIN-SERVER-BROWSER-EVIDENCE.json','join-server-1440.png','join-server-390.png',
 'inspect-relational-snapshot.mjs','examples/relational-duplicate.json','evaluate-relational-triage.mjs',
 'inspect-relational-csv.mjs','verify-relational-csv.mjs','RELATIONAL-CSV-GUIDE.md','EXAMPLE-RELATIONAL-PACKET.json',
 'example-relational-orders.csv','example-relational-customers.csv','example-relational-joined.csv',
 'RELATIONAL-TRIAGE-STUDY.json',
 'examples/dbt-manifest.json','examples/dbt-run-results.json','inspect-dbt-artifacts.mjs','evaluate-dbt-triage.mjs',
 'examples/dbt-expectations-manifest-projection.json','examples/dbt-expectations-results-projection.json',
 'examples/dbt-expectations-provenance.json','vendor/dbt-expectations/LICENSE','vendor/dbt-expectations/ATTRIBUTION.md',
 'evaluate-dbt-projection.mjs',
 'verify-deployment.mjs','render-check.mjs','study-render-check.mjs','runtime-verify.mjs','RUNTIME-README.md',
 'inspect-lineage-csv.mjs','lineage-example.csv','audit-csv.mjs','verify-csv-report.mjs','example-orders.csv','example-payments.csv','example-outputs.csv','inspect-sum-provenance.mjs','sum-provenance-example.json','showcase-server.mjs','showcase.html','Dockerfile','SHOWCASE-DEPLOYMENT.md',
 'vendor/jaffle-shop/LICENSE','vendor/jaffle-shop/models-staging-stg_payments.sql',
 'vendor/jaffle-shop/seeds-raw_payments.csv','vendor/jaffle-shop/models-orders.sql',
 'vendor/jaffle-shop/models-staging-stg_orders.sql','vendor/jaffle-shop/seeds-raw_orders.csv'];
while(queue.length){
 const name=queue.pop();if(files.has(name))continue;
 const path=resolve(root,name),rel=relative(root,path);
 if(rel.startsWith('..'+sep)||rel==='..'||isAbsolute(rel))throw Error('Invalid source path');
 if(!(await lstat(path)).isFile())throw Error('Missing regular file '+name);
 files.add(name);
 if(extname(name)!=='.mjs')continue;
 const source=await readFile(path,'utf8');
 // Follow literal local imports and file URLs. Runtime smoke checks verify the
 // resulting closure. Dynamic directory-based assets are listed above.
 const patterns=[
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*|\bnew URL\(\s*)['"](.\/[^'"]+)['"]/g
 ];
 for(const pattern of patterns)for(const match of source.matchAll(pattern)){
  const spec=match[1];if(spec.endsWith('/'))continue;
  const child=resolve(dirname(path),spec),local=relative(root,child).split(sep).join('/');
  if(local.startsWith('../')||isAbsolute(local))throw Error('External dependency '+spec);
  queue.push(local);
 }
}
// Refuse to overwrite an existing directory.
await mkdir(target);
const entries=[];
for(const name of [...files].sort()){
 const source=join(root,name),dest=join(target,name);
 await mkdir(dirname(dest),{recursive:true});await copyFile(source,dest);
 entries.push({path:name,sha256:createHash('sha256').update(await readFile(dest)).digest('hex')});
}
await writeFile(join(target,'RUNTIME-MANIFEST.json'),JSON.stringify({algorithm:'sha256',entries},null,2)+'\n');
console.log('Built '+entries.length+' runtime files in '+target);







