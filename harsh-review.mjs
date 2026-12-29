import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {scoreBands,validateEvidenceLimits} from './score.mjs';
import {targetGap} from './target-gap.mjs';
import {assessReadiness,collectReadiness} from './readiness-audit.mjs';
const root=new URL('./',import.meta.url);
const read=async name=>JSON.parse(await readFile(new URL(name,root),'utf8'));
const data=await read('JUDGE-EVIDENCE.json'),pandas=await read('PANDAS-EVIDENCE.json'),render=await read('RENDER-EVIDENCE.json'),numeric=await read('NUMERIC-EVALUATION.json');
const model=await read('MODEL-EVALUATION.json'),workflow=await read('MODEL-WORKFLOW-EVALUATION.json');
const memory=await read('MEMORY-EVALUATION.json');
const isolation=await read('ISOLATION-EVIDENCE.json');
const isolatedSql=await read('ISOLATED-JAFFLE-EVIDENCE.json');
const cohorts=await read('COHORT-EVIDENCE.json');
const cohortRepair=await read('COHORT-REPAIR-EVALUATION.json');
const cohortPerformance=await read('COHORT-PERFORMANCE.json');
const sqlBaseline=await read('SQL-BASELINE-EVALUATION.json');
const inversion=await read('INVERSION-GUARD-EVALUATION.json');
const deployment=await read('LOCAL-DEPLOYMENT-EVIDENCE.json');
const fresh=await read('FRESH-VERIFICATION-EVALUATION.json');
const pythonIntegration=await read('PYTHON-INTEGRATION-EVIDENCE.json');
const batchTolerance=await read('BATCH-TOLERANCE-EVALUATION.json');
const capture=await read('CAPTURE-EVIDENCE.json');
const batchPanel=await read('BATCH-PANEL-EVALUATION.json');
const repairWorkflow=await read('PYTHON-REPAIR-EVIDENCE.json');
const pythonPerformance=await read('PYTHON-PERFORMANCE-EVALUATION.json');
const studyUi=await read('STUDY-UI-EVIDENCE.json');
const localLoadBaseline=await read('LOCAL-LOAD-BASELINE.json');
const localLoadShared=await read('LOCAL-LOAD-SHARED.json');
const domainLineage=await read('DOMAIN-LINEAGE-EVALUATION.json');
const liveLineage=await read('LIVE-LINEAGE-EVALUATION.json');
const liveJaffle=await read('LIVE-JAFFLE-LINEAGE-EVIDENCE.json');
const lineageAgent=await read('LINEAGE-AGENT-EVALUATION.json');
const lineage=await read('JAFFLE-LINEAGE-EVIDENCE.json');
const budgeted=await read('BUDGETED-PIPELINE-EVALUATION.json');
const numpy=await read('NUMPY-EVIDENCE.json');
const numpyAgent=await read('NUMPY-AGENT-EVIDENCE.json');
const coverage=await read('COVERAGE-EVALUATION.json');
const csv=await read('LINEAGE-CSV-EVIDENCE.json');
const aggregate=await read('AGGREGATE-JAFFLE-EVIDENCE.json');
const aggregateSql=await read('AGGREGATE-SQL-EVALUATION.json');
const sqlAblation=await read('SQL-ABLATION-EVALUATION.json');
const provenanceDifferential=await read('PROVENANCE-DIFFERENTIAL-EVIDENCE.json');
const repairCoverage=await read('REPAIR-COVERAGE-EVALUATION.json');
const dbtTriage=await read('DBT-TRIAGE-EVALUATION.json');
const dbtProbes=await read('DBT-PROBE-EVALUATION.json');
const dbtProjection=await read('DBT-PROJECTION-EVALUATION.json');
const dbtRankStudy=await read('DBT-RANK-STUDY-V2.json');
const robustProbeStudy=await read('DBT-ROBUST-PROBE-STUDY.json');
const relationalStudy=await read('RELATIONAL-TRIAGE-STUDY.json');
const video=await read('CAPTURE-EVIDENCE.json');
const videoHash=createHash('sha256').update(await readFile(new URL('browser-walkthrough.mp4',root))).digest('hex');
const videoIntegrity=video.sha256===videoHash;
const showcaseVideo=await read('SHOWCASE-CDP-EVIDENCE.json');
const showcaseHash=createHash('sha256').update(await readFile(new URL('showcase-walkthrough.mp4',root))).digest('hex');
const showcaseVideoIntegrity=showcaseVideo.walkthrough?.sha256===showcaseHash;
const readiness=assessReadiness(await collectReadiness());
const run=args=>spawnSync(process.execPath,args.map(a=>a.endsWith('.mjs')?fileURLToPath(new URL(a,root)):a),
 {encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
const testFiles=(await readdir(root)).filter(name=>name==='test.mjs'||name.endsWith('-test.mjs')).sort();
const tests=run(['--test','--test-reporter=tap',...testFiles]);
const testCount=Number(tests.stdout?.match(/^# tests (\d+)$/m)?.[1]??0);
const http=run(['smoke.mjs']),page=run(['headless-check.mjs']);
const passed=r=>!r.error&&r.status===0;
const quality=scoreBands(data.projects.find(p=>p.name==='Countertrace').qualityBands);
const product=data.projects.find(p=>p.name==='Countertrace');
const evidenceCeiling=validateEvidenceLimits(product.levels,product.qualityBands,product.independentEvidence,data.weights);
const gates=[
 {rank:1,area:'Real-world utility',status:'missing external validation',
  evidence:'Pandas and Jaffle Shop are local checks. No independent engineer study or production impact is recorded.',
  next:'Obtain consented independent task feedback and compare task completion against a plain contract workflow.'},
 {rank:2,area:'Deployment and demonstration',status:'local only',
  evidence:'HTTP, extracted package and headless browser checks passed locally. A deployed workflow remains unverified.',
  next:'Review the portable build and execution trace. Publishing requires owner authorization.'},
 {rank:3,area:'Originality',status:'unproven',
  evidence:'Delta debugging and contract checks are established. Custom grouped SQL matched the recorded witnesses. See ALTERNATIVES.md.',
  next:'Compare investigation time and useful evidence against existing test and shrink tools on independently labeled tasks.'},
 {rank:4,area:'Agent reliability',status:passed(tests)&&passed(http)?'local checks pass':'local check failed',
  evidence:'Tests '+passed(tests)+', HTTP '+passed(http)+'. Local symbolic routing is bounded. Production load and tool isolation remain unverified.',
  next:'Stress budgets, malformed tools and varied nondeterminism. Measure latency and report failures.'},
 {rank:5,area:'User experience',status:passed(page)?'local interaction checks pass':'script check failed',
  evidence:'Page-script integration '+passed(page)+'. Recorded Chromium checks cover two viewports, basic tab focus and multiple flows. Full accessibility remains unverified.',
  next:'Check full keyboard workflows, contrast and assistive technology with independent users.'}
];
console.log(JSON.stringify({scope:'Adversarial local review, not independent judges or official scoring.',
 localChecks:{testFiles:testFiles.length,testCount,testsPassed:passed(tests),httpPassed:passed(http),pagePassed:passed(page),videoIntegrity,showcaseVideoIntegrity},
 coverage:{scope:coverage.scope,groups:coverage.groups},csv:{sourceRows:csv.audit.sourceRows,
  firstObservedDivergence:csv.audit.firstObservedDivergence,requiresHumanReview:csv.audit.requiresHumanReview},
 aggregate:{scope:aggregate.scope,orders:aggregate.clean.orders,payments:aggregate.clean.payments,
  mutationTotalViolations:aggregate.mutation.audit.totalViolations,globalMasking:aggregate.mutation.audit.aggregateMasksViolations,
  schemaComparison:aggregate.schemaComparison?{cleanViolations:aggregate.schemaComparison.clean.violations,
   scaledSchemaViolations:aggregate.schemaComparison.scaled.violations,
   scaledContractViolations:aggregate.schemaComparison.scaledContract.totalViolations,
   scope:aggregate.schemaComparison.scope}:null,
  sqlComparison:aggregateSql},
 video:{scope:video.scope,encodedDurationSeconds:video.encodedDurationSeconds,sha256:videoHash},
 currentSubmissionReadiness:readiness,
 qualityScenario:quality,evidenceCeiling,
 targetSensitivity:targetGap(data.projects.find(p=>p.name==='Countertrace').qualityBands,9.5,data.weights),
 lastYearComparisons:data.projects.filter(p=>p.award.includes('TiDB AgentX Hackathon 2025')).map(p=>({
  name:p.name,officialAward:p.award,awardSource:p.awardSource,projectSource:p.source,
  provisionalScenario:scoreBands(p.qualityBands,data.weights),
  limitation:'Public description only. No official numeric score or independent execution available.'
 })),
 render:{browserVersion:render.browserVersion,scope:render.scope,viewports:render.results.map(r=>r.viewport)},
 numeric:{scope:numeric.scope,large:{cases:numeric.cases,previousMissed:numeric.previousMissed,currentMissed:numeric.currentMissed},small:numeric.smallUnits},
 model:{sameGenerator:model,workflow:workflow.counts,narrow:workflow.narrow,
  limitation:'Vetoes are measured on synthetic narrow-range cases. Production calibration and advantage remain unverified.'},
 sqlAblation,provenanceDifferential,repairCoverage,dbtTriage,dbtProbes,dbtProjection,dbtRankStudy,robustProbeStudy,relationalStudy,
 memory,isolation,isolatedSql,numpy,numpyAgent,inversion,freshVerification:fresh,pythonIntegration,batchTolerance,capture,batchPanel,repairWorkflow,pythonPerformance,studyUi,budgeted,lineage,lineageAgent,liveLineage,liveJaffle,domainLineage,localLoadBaseline,localLoadShared,
 localDeployment:deployment,sqlBaseline:{scope:sqlBaseline.scope,rows:sqlBaseline.rows,
  groups:sqlBaseline.groups,comparedFields:sqlBaseline.comparedFields,
  sqlMedianMs:sqlBaseline.sqlGroupedTest.medianMs,auditMedianMs:sqlBaseline.countertraceAuditWithPreviews.medianMs},
 cohorts:{scope:cohorts.scope,aggregateMasksViolations:cohorts.result.aggregateMasksViolations,
  rows:cohorts.result.global.count,violations:cohorts.result.global.violations,
  affectedGroups:cohorts.result.groups.filter(g=>g.violations).map(g=>({group:g.group,preview:g.repairPreview.state})),
  repairChallenge:cohortRepair.counts,localPerformance:{rows:cohortPerformance.rows,
   groups:cohortPerformance.groups,baselineMedianMs:cohortPerformance.baseline.medianMs,
   auditMedianMs:cohortPerformance.groupAudit.medianMs,scope:cohortPerformance.scope}},
 pandas:{version:pandas.pandas,native:pandas.generated.native,
  vector:pandas.generated.vector,precision:pandas.precision},gates},null,2));
if(!passed(tests)||!testCount||!passed(http)||!passed(page)||!videoIntegrity||!showcaseVideoIntegrity||readiness.locallyVerified!==readiness.total)process.exitCode=1;
