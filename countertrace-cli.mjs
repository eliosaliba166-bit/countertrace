#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {verify,LIMITS} from './countertrace-api.mjs';
import {agentGate,runDiff,detectionPower,makeCertificate,checkCertificate,localizeFault,exportDbtUnitTest,exportSqlRegression} from './wave5.mjs';
import {policyDecision,validatePolicy} from './wave7.mjs';
import {checkChangeIntent,insufficiencyWitness,checkMetamorphic,verifyPipeline,behaviourReport,residualRiskMap,riskGuidedProbes,mineAssumptions,assumptionFragility,minimizeEditInteraction} from './wave7.mjs';
import {makeAttestation,makeOtelTrace,checkAttestation} from './interoperability.mjs';
import {createApproval,checkApproval,recheckApprovalData} from './approval.mjs';
import {CERTIFICATE_ENGINE} from './wave5.mjs';
import {runRelationalContract,checkRelationalCertificate} from './relational-contract.mjs';
import {crossEngineCheck} from './browser/cross-engine.mjs';
import {reverifyIncrementally} from './incremental-reverification.mjs';
import {scanDbtProject} from './dbt-scan.mjs';
import {buildEvidenceBundle} from './evidence-bundle.mjs';
import {replayImpactGraph} from './impact-graph.mjs';
import {suggestSmallestFix,evaluateRunnableRealBugSuggestions} from './smallest-fix-suggester.mjs';
import {runAgentArena} from './agent-arena.mjs';
import {writeExecutiveArtifacts,checkStatusBadge} from './executive-report.mjs';
import {sensitivityCurve} from './sensitivity-curve.mjs';
import {buildTemplateCatalog,exportTemplateCatalog,importTemplateCatalog,instantiateTemplate} from './incident-templates.mjs';
import {createSnapshot,diffSnapshots} from './semantic-snapshot.mjs';
import {suggestContracts} from './contract-suggestions.mjs';
import {autonomyFor,verifyLedger} from './governance-ledger.mjs';
import {checkEvent,explainCheck,summarizeEvents} from './observability.mjs';

function args(argv){
 const out={};for(let i=0;i<argv.length;i++){
  const key=argv[i];if(['--json','--power','--sarif','--markdown','--junit','--dbt-test','--full'].includes(key)){out[key]=true;continue;}
  if(key==='--explain'){out[key]=true;continue;}
  if(!['--sql','--contract','--budget','--dialect','--pipeline','--old','--intent','--planner','--event-log'].includes(key)||!argv[i+1]||argv[i+1].startsWith('--'))throw Error('Usage: countertrace-cli.mjs check --sql <file> --contract <file-or-inline-json> --budget <n> [--explain] [--event-log <jsonl>]');
  if(out[key])throw Error(`Duplicate option ${key}`);out[key]=argv[++i];
 }
 if(!out['--pipeline']&&(!out['--sql']||!out['--contract']||!out['--budget']))throw Error('SQL, contract and budget are required');return out;
}
function tempOutput(value){
 const root=fs.realpathSync(os.tmpdir()),target=path.resolve(value),rel=path.relative(root,target);
 if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw Error('CLI output must stay inside the operating-system temporary directory');
 let ancestor=target;while(!fs.existsSync(ancestor)){const parent=path.dirname(ancestor);if(parent===ancestor)throw Error('Could not resolve CLI output parent');ancestor=parent;}
 const real=fs.realpathSync(ancestor),realRel=path.relative(root,real);
 if(realRel==='..'||realRel.startsWith('..'+path.sep)||path.isAbsolute(realRel))throw Error('CLI output cannot follow a link outside the operating-system temporary directory');
 return target;
}
try{
 const argv=process.argv.slice(2),command=argv.shift();
 if(command==='metrics'){if(argv.length!==1)throw Error('Usage: countertrace metrics <log.jsonl>');const lines=fs.readFileSync(path.resolve(argv[0]),'utf8').split(/\r?\n/).filter(Boolean);console.log(JSON.stringify(summarizeEvents(lines),null,2));process.exit();}
 if(command==='snapshot'){if(argv.length!==1)throw Error('Usage: countertrace snapshot <regions.json>');const value=JSON.parse(fs.readFileSync(path.resolve(argv[0]),'utf8'));const out=value.before&&value.after?diffSnapshots(createSnapshot(value.before),createSnapshot(value.after)):createSnapshot(value);console.log(JSON.stringify(out,null,2));process.exit();}
 if(command==='suggest-contracts'){if(argv.length!==1)throw Error('Usage: countertrace suggest-contracts <sample-rows.json>');const rows=JSON.parse(fs.readFileSync(path.resolve(argv[0]),'utf8'));console.log(JSON.stringify(suggestContracts(rows),null,2));process.exit();}
 if(command==='ledger'||command==='trust'){const arena=await runAgentArena();if(command==='ledger'){console.log(JSON.stringify({ledger:arena.ledger,valid:verifyLedger(arena.ledger),chainHead:arena.ledger.entries.at(-1)?.hash??'0'.repeat(64)},null,2));process.exit();}const agent=argv[0];if(!agent)throw Error('Usage: countertrace trust <agent>');console.log(JSON.stringify(autonomyFor(arena.ledger,agent),null,2));process.exit();}
 if(command==='scan'){
  const directory=argv.shift();if(!directory)throw Error('Usage: countertrace scan <dbt-project-dir> [--base <git-ref> | --all] [--out <temporary-directory>]');let base=null,all=false,outputDir=path.join(os.tmpdir(),`countertrace-scan-${crypto.randomUUID()}`);
  for(let i=0;i<argv.length;i++){if(argv[i]==='--all'){all=true;continue;}if(['--base','--out'].includes(argv[i])&&argv[i+1]){if(argv[i]==='--base')base=argv[++i];else outputDir=tempOutput(argv[++i]);continue;}throw Error('Invalid scan option '+argv[i]);}
  const report=scanDbtProject(directory,{base,all,outputDir});console.log(JSON.stringify(report,null,2));process.exitCode=report.counts.COUNTEREXAMPLE_FOUND?1:0;process.exit();
 }
 if(command==='suggest-real-bugs'){const report=await evaluateRunnableRealBugSuggestions(JSON.parse(fs.readFileSync('REAL-BUG-CORPUS/cases.json','utf8')).records);console.log(JSON.stringify(report,null,2));process.exit();}
 if(command==='arena'){const report=await runAgentArena();console.log(JSON.stringify(report,null,2));process.exit();}
 if(['templates-export','templates-import','template-apply'].includes(command)){
  const opt={};for(let i=0;i<argv.length;i++){if(!['--input','--out','--id','--params'].includes(argv[i])||!argv[i+1])throw Error('Invalid template option '+argv[i]);opt[argv[i]]=argv[++i];}
  if(command==='templates-export'){const catalog=buildTemplateCatalog(JSON.parse(fs.readFileSync('REAL-BUG-CORPUS/cases.json','utf8')).records),json=exportTemplateCatalog(catalog);if(opt['--out'])fs.writeFileSync(tempOutput(opt['--out']),json);console.log(json);process.exit();}
  const catalog=importTemplateCatalog(fs.readFileSync(path.resolve(opt['--input']),'utf8'));
  if(command==='templates-import'){const json=exportTemplateCatalog(catalog);if(opt['--out'])fs.writeFileSync(tempOutput(opt['--out']),json);console.log(JSON.stringify({valid:true,templates:catalog.templates.length,out:opt['--out']??null}));process.exit();}
  const params=opt['--params']?JSON.parse(opt['--params']):{};console.log(JSON.stringify(instantiateTemplate(catalog,opt['--id'],params),null,2));process.exit();
 }
 if(['gate','diff','power','certificate','check-certificate','check-relational-certificate','check-attestation','approval','approve','check-approval','recheck-data','relational','cross-engine','reverify','bundle','impact','suggest','sensitivity','report','check-badge','policy','assumptions','edits'].includes(command)){
  const opt={};for(let i=0;i<argv.length;i++){const k=argv[i];if(['--attest','--otel'].includes(k)){opt[k]=true;continue;}if(!['--sql','--old','--new','--expected','--contract','--budget','--rounds','--certificate','--attestation','--approval','--data','--fixtures','--out','--cache','--badge','--intent','--policy','--tool','--domain-size','--risk','--caller','--input'].includes(k)||!argv[i+1])throw Error('Invalid option '+k);opt[k]=argv[++i];}
  const readJson=x=>JSON.parse(fs.readFileSync(path.resolve(x),'utf8'));let out;
  if(command==='assumptions'){const x=readJson(opt['--input']);const rows=x.rows.map(r=>Array.isArray(r)?r:x.headers.map(h=>r[h]));const objectRows=x.rows.map(r=>Array.isArray(r)?Object.fromEntries(x.headers.map((h,i)=>[h,r[i]])):r);out={candidates:mineAssumptions(x.headers,rows),fragility:x.key&&x.value?assumptionFragility({rows:objectRows,key:x.key,value:x.value}):null};console.log(JSON.stringify(out,null,2));process.exit();}
  if(command==='edits'){out=minimizeEditInteraction(readJson(opt['--input']).edits);console.log(JSON.stringify(out,null,2));process.exit();}
  if(command==='policy'){const policy=readJson(opt['--policy']??'policy.example.json');out=opt['--tool']?policyDecision({policy,tool:opt['--tool'],sql:opt['--sql']??'',domainSize:Number(opt['--domain-size']??0),budget:Number(opt['--budget']??1),risk:Number(opt['--risk']??0),caller:opt['--caller']??'default'}):validatePolicy(policy);console.log(JSON.stringify(out,null,2));process.exitCode=out.state==='REFUSED'?2:0;process.exit();}
  const contract=opt['--contract']?readJson(opt['--contract']):null;
  if(command==='approval'||command==='approve'){const policy=readJson(opt['--policy']??'policy.example.json'),sql=fs.readFileSync(path.resolve(opt['--sql']),'utf8');out=createApproval({sql,contract,policy,engineVersion:CERTIFICATE_ENGINE});}
  if(command==='check-approval'){const policy=readJson(opt['--policy']??'policy.example.json'),sql=fs.readFileSync(path.resolve(opt['--sql']),'utf8');out=checkApproval(readJson(opt['--approval']),{sql,contract,policy,engineVersion:CERTIFICATE_ENGINE});}
  if(command==='recheck-data'){const policy=readJson(opt['--policy']??'policy.example.json'),sql=fs.readFileSync(path.resolve(opt['--sql']),'utf8');out=recheckApprovalData(readJson(opt['--approval']),readJson(opt['--data']),{sql,contract,policy,engineVersion:CERTIFICATE_ENGINE});}
  if(command==='relational')out=runRelationalContract({sql:fs.readFileSync(path.resolve(opt['--sql']),'utf8'),contract,fixtures:readJson(opt['--fixtures'])});
  if(command==='cross-engine'){
   if(!opt['--sql']||!opt['--expected']||!opt['--fixtures'])throw Error('Usage: countertrace cross-engine --sql <candidate.sql> --expected <reference.sql> --fixtures <fixtures.json>');
   const require=createRequire(import.meta.url),init=require('./browser/vendor/sqljs/sql-wasm.js'),SQL=await init({wasmBinary:fs.readFileSync(new URL('./browser/vendor/sqljs/sql-wasm.wasm',import.meta.url))});
   out=await crossEngineCheck(SQL,{actualSql:fs.readFileSync(path.resolve(opt['--sql']),'utf8'),expectedSql:fs.readFileSync(path.resolve(opt['--expected']),'utf8'),fixtures:readJson(opt['--fixtures'])});
  }
  if(command==='reverify'){
   if(!opt['--input'])throw Error('Usage: countertrace reverify --input <models.json> [--cache <cache.json>] [--out <new-cache.json>]');
   const input=readJson(opt['--input']),cache=opt['--cache']?readJson(opt['--cache']):undefined;
   out=reverifyIncrementally({models:input.models,evaluate:model=>runRelationalContract({sql:model.sql,contract:{expectedSql:model.expectedSql},fixtures:model.fixtures}),cache});
    if(opt['--out'])fs.writeFileSync(tempOutput(opt['--out']),JSON.stringify(out.cache,null,2)+'\n');
  }
  if(command==='bundle'){const policy=readJson(opt['--policy']??'policy.example.json'),created=buildEvidenceBundle({oldSql:fs.readFileSync(path.resolve(opt['--old']),'utf8'),newSql:fs.readFileSync(path.resolve(opt['--sql']),'utf8'),contract,fixtures:readJson(opt['--fixtures']),policy,outfile:opt['--out']});out={...created,checkedVerdict:created.verdict,verdict:'BUNDLE_CREATED'};}
  if(command==='impact')out=replayImpactGraph(readJson(opt['--input']));
  if(command==='suggest')out=await suggestSmallestFix(readJson(opt['--input']));
  if(command==='sensitivity'){out=sensitivityCurve(readJson(opt['--input']));if(opt['--out'])fs.writeFileSync(tempOutput(opt['--out']),JSON.stringify(out,null,2)+'\n');}
  if(command==='report')out=writeExecutiveArtifacts(readJson(opt['--certificate']),opt['--out']??'countertrace-report');
  if(command==='check-badge')out=checkStatusBadge(readJson(opt['--certificate']),fs.readFileSync(path.resolve(opt['--badge']),'utf8'));
  if(command==='check-relational-certificate')out=checkRelationalCertificate(readJson(opt['--certificate']));
  if(command==='gate'){const sql=fs.readFileSync(path.resolve(opt['--sql']),'utf8');const policy=readJson(opt['--policy']??'policy.example.json');const decision=policyDecision({policy,tool:'gate_sql_change',sql,domainSize:contract.columns?.length?contract.max-contract.min+1:1,budget:Number(opt['--budget']??8),risk:Number(opt['--risk']??0),caller:opt['--caller']??'default'});if(decision.state!=='ALLOWED'){out={verdict:decision.state==='HUMAN_REVIEW'?'HUMAN_REVIEW':'REFUSED_BY_POLICY',reason:decision.reason,policyHash:validatePolicy(policy).hash};}else{const intentRaw=opt['--intent']?(opt['--intent'].trim().startsWith('{')?opt['--intent']:fs.readFileSync(path.resolve(opt['--intent']),'utf8')):null;const intent=intentRaw?JSON.parse(intentRaw):contract.changeIntent;out=await agentGate({contract,sql,maxRounds:Number(opt['--rounds']??3),previousSql:opt['--old']?fs.readFileSync(path.resolve(opt['--old']),'utf8'):contract.previousExpression,intent});out.policyHash=decision.policyHash;if(out.verdict==='VERIFIED_WITHIN_BOUNDS')out.approval=createApproval({sql:out.sql??sql,contract,policy,engineVersion:CERTIFICATE_ENGINE});}}
  if(command==='diff'){out=runDiff({contract,oldExpression:fs.readFileSync(path.resolve(opt['--old']),'utf8'),newExpression:fs.readFileSync(path.resolve(opt['--new']),'utf8'),budget:Number(opt['--budget']??8)});}
  if(command==='power')out=detectionPower(contract,Number(opt['--budget']??8));
  if(command==='certificate'){
   const sql=fs.readFileSync(path.resolve(opt['--sql']),'utf8'),checked=await verify({sql,contract,budget:Number(opt['--budget']??8)});
   out=makeCertificate({...contract,actual:sql},sql,{state:checked.result.state,observations:checked.result.observations},checked.budget);
  }
  if(command==='check-certificate')out=checkCertificate(readJson(opt['--certificate']));
  if(command==='check-attestation'){const cert=readJson(opt['--certificate']),attestation=readJson(opt['--attestation']);out=checkAttestation(attestation,cert);}
  if(command==='certificate'&&(opt['--attest']||opt['--otel'])){const certificate=out;out={certificate,...(opt['--attest']?{attestation:makeAttestation(certificate)}:{}),...(opt['--otel']?{otel:makeOtelTrace(certificate)}:{})};}
  console.log(JSON.stringify(out,null,2));process.exitCode=['COUNTEREXAMPLE_FOUND','BEHAVIOUR_CHANGED'].includes(out.verdict)||out.state==='COUNTEREXAMPLE_FOUND'?1:['REFUSED_BY_POLICY','HUMAN_REVIEW','ABSTAINED'].includes(out.verdict)?2:out.valid===false?1:0;if(command!=='cross-engine')process.exit();
 }
 if(command==='check'){
 const opt=args(argv);if(opt['--pipeline']){const pipeline=JSON.parse(fs.readFileSync(path.resolve(opt['--pipeline']),'utf8'));const pipelineResult=verifyPipeline(pipeline);console.log(JSON.stringify(pipelineResult,null,2));process.exitCode=pipelineResult.verdict==='COUNTEREXAMPLE_FOUND'?1:0;process.exit();}const sql=fs.readFileSync(path.resolve(opt['--sql']),'utf8');
 if(Buffer.byteLength(sql)>LIMITS.inputBytes)throw Error('SQL input exceeds 20,000 bytes');
 const raw=opt['--contract'].trim().startsWith('{')?opt['--contract']:fs.readFileSync(path.resolve(opt['--contract']),'utf8');
 if(Buffer.byteLength(raw)>LIMITS.inputBytes)throw Error('Contract exceeds 20,000 bytes');
 let contract;try{contract=JSON.parse(raw);}catch{throw Error('Contract must be valid JSON');}
 if(opt['--dialect'])contract.targetDialect=opt['--dialect'];
 const started=performance.now(),budget=Number(opt['--budget']),constants=[...sql.matchAll(/\b\d+\b/g)].map(x=>Number(x[0]));let probesOverride;if(opt['--planner']){if(!['default','risk-guided'].includes(opt['--planner']))throw Error('Planner must be default or risk-guided');if(opt['--planner']==='risk-guided'){const map=residualRiskMap({columns:contract.columns,min:contract.min,max:contract.max,constants});probesOverride=riskGuidedProbes({regions:map.regions,budget,min:contract.min,max:contract.max}).map(x=>contract.columns.length===1?[x.inputs.a,0]:[x.inputs.a,0]);}}const checked=await verify({sql,contract,budget,probesOverride,full:!!opt['--full']});
 const intentRaw=opt['--intent']?(opt['--intent'].trim().startsWith('{')?opt['--intent']:fs.readFileSync(path.resolve(opt['--intent']),'utf8')):contract.changeIntent;const intent=intentRaw?(typeof intentRaw==='string'?JSON.parse(intentRaw):intentRaw):null;const intentResult=intent&&opt['--old']?checkChangeIntent({contract,oldExpression:fs.readFileSync(path.resolve(opt['--old']),'utf8'),newExpression:sql,intent,budget:Number(opt['--budget'])}):null;
 const tracePath=path.join(os.tmpdir(),`countertrace-${crypto.randomUUID()}.trace.json`);
 fs.writeFileSync(tracePath,JSON.stringify(checked.trace,null,2),{flag:'wx'});
 const riskMap=residualRiskMap({columns:contract.columns,min:contract.min,max:contract.max,probes:checked.result.observations,constants});const out={verdict:intentResult&&intentResult.verdict!=='WITHIN_INTENT_BOUNDS'?intentResult.verdict:checked.verdict,reason:checked.reason??null,observations:checked.observations,budget:checked.budget,counterexample_sql:checked.counterexample,trace_path:tracePath,change_intent:intentResult,insufficiency_witness:checked.verdict==='VERIFIED_WITHIN_BOUNDS'?insufficiencyWitness({contract,expression:sql,probes:checked.result.observations}):null,residual_risk_map:riskMap,metamorphic:contract.relations?.length?checkMetamorphic({columns:contract.columns,expression:sql,relations:contract.relations}):[]};
 if(intent){out.review_summary=behaviourReport({metric:contract.metric?.name??'result',unit:contract.metric?.unit??'',condition:intent.mayChangeWhen??'the declared region',observed:intentResult?.outsideProbes??checked.observations,regions:riskMap.regions.filter(x=>x.status==='untouched').map(x=>x.id)});}
 if(opt['--dbt-test']&&checked.result.witness){console.log(exportDbtUnitTest(contract,checked.result.witness));console.log(exportSqlRegression(contract,sql,checked.result.witness));process.exitCode=1;process.exit();}
 let report=out;
 if(checked.result.witness)report={...report,fault_localization:localizeFault({...contract,actual:sql},checked.result.witness)};
 if(opt['--power'])report={...out,power:detectionPower({...contract,actual:sql},Number(opt['--budget']))};
 if(opt['--sarif'])report={version:'2.1.0','$schema':'https://json.schemastore.org/sarif-2.1.0.json',runs:[{tool:{driver:{name:'Countertrace',rules:[{id:'countertrace.contract-violation',shortDescription:{text:'SQL contract violation'}}]}},results:['COUNTEREXAMPLE_FOUND','PRESERVATION_VIOLATED','INTENT_NOT_MET'].includes(out.verdict)?[{ruleId:'countertrace.contract-violation',level:'error',message:{text:out.review_summary??`Counterexample found after ${checked.observations} probes.`},locations:[]}]:[]}]};
 if(opt['--markdown']){console.log(`## Countertrace ${out.verdict}\n\nProbes: ${checked.observations}/${checked.budget}.\n\n${out.review_summary??(checked.result.witness?`Counterexample: \`${JSON.stringify(checked.result.witness.inputs)}\``:'No difference found within the sampled probes.')}`);}
 else if(opt['--junit'])console.log(`<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="Countertrace" tests="1" failures="${checked.verdict==='COUNTEREXAMPLE_FOUND'?1:0}"><testcase classname="contract" name="bounded probes">${checked.verdict==='COUNTEREXAMPLE_FOUND'?'<failure message="Counterexample found"/>':''}</testcase></testsuite>`);
 else console.log(opt['--json']?JSON.stringify(report):opt['--sarif']?JSON.stringify(report):`${out.verdict} (${out.observations}/${out.budget} observations)\nTrace: ${tracePath}${out.counterexample_sql?`\nCounterexample: ${out.counterexample_sql}`:''}`);
 const event=checkEvent({started,budget:checked.budget,verdict:out.verdict,policyDecision:intentResult?.verdict??'allowed'});if(opt['--event-log'])fs.appendFileSync(tempOutput(opt['--event-log']),JSON.stringify(event)+'\n');if(opt['--explain'])console.log(explainCheck(event));
 process.exitCode=checked.verdict==='COUNTEREXAMPLE_FOUND'?1:['ABSTAINED','HUMAN_REVIEW'].includes(checked.verdict)?2:0;
 }
}catch(e){console.error(String(e.message).slice(0,240));process.exitCode=3;}
