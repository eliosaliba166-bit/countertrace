import crypto from 'node:crypto';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {auditContract,compileContract} from './browser/contracts-engine.mjs';
import {compileExpression} from './browser/expression.mjs';
import {checkChangeIntent,chainTrace,traceEvents,signReceipt,verifyReceipt,verifyTraceChain,residualRiskMap,behaviourReport} from './wave7.mjs';
import {verifyRepairHoldout} from './repair-holdout.mjs';
import {snapshotProbeGrid} from './semantic-snapshot.mjs';

const hash=x=>crypto.createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
export const CERTIFICATE_ENGINE='countertrace-1.0.0/node-sqlite';
function certificatePayload(c){return {schemaVersion:c.schemaVersion,contract:c.contract,expression:c.expression,expressionSha256:c.expressionSha256,probes:c.probes,budget:c.budget,domain:c.domain,verdict:c.verdict,notCovered:c.notCovered,engineVersion:c.engineVersion,traceChain:c.traceChain,riskMap:c.riskMap,policy:c.policy,policyHash:c.policyHash,...(c.snapshot?{snapshot:c.snapshot}:{})};}
const runtime={Database:class{constructor(){this.db=new DatabaseSync(':memory:')}prepare(s){return new class{constructor(db,s){this.s=db.prepare(s)}bind(p){this.p=p}step(){this.r=this.s.get(...this.p);return !!this.r}getAsObject(){return this.r}reset(){}free(){}}(this.db,s)}close(){this.db.close()}}};
export function runDiff({contract,oldExpression,newExpression,budget=8}){
 const c={...contract,actual:oldExpression,expected:newExpression};
 const r=auditContract(runtime,c);return {verdict:r.witness?'BEHAVIOUR_CHANGED':'NO_DIFFERENCE_FOUND_WITHIN_BUDGET',observations:r.calls,budget,witness:r.witness,scope:'Same declared integer domain; bounded planned probes.'};
}
export function shrinkWitness(contract,witness){
 const c=compileContract({...contract,actual:contract.actual});const cols=c.columns,vals=cols.map(k=>Number(witness.inputs[k]));
 const differs=v=>{const cfg={...contract,probesOverride:[[v[0]??0,v[1]??0]],budget:1};return auditContract(runtime,cfg).witness!==null};
 let best=vals.slice(),changed=true;
 while(changed){changed=false;for(let i=0;i<best.length;i++){const candidates=[0,Math.floor(best[i]/2),Math.ceil(best[i]/2),...Array.from({length:16},(_,j)=>Math.round(best[i]*(j+1)/17))].sort((a,b)=>a-b);
  for(const x of candidates){if(x===best[i])continue;const v=best.slice();v[i]=x;if(differs(v)){best=v;changed=true;break;}}
 }}
 const inputs=Object.fromEntries(cols.map((k,i)=>[k,best[i]]));return {inputs,actual:witness.actual,expected:witness.expected};
}
export function localizeFault(contract,witness){
 const expr=contract.actual,minimal=shrinkWitness(contract,witness),vals=contract.columns.map(k=>minimal.inputs[k]??0);
 const stillDiffers=actual=>!!auditContract(runtime,{...contract,actual,probesOverride:[[vals[0]??0,vals[1]??0]],budget:1}).witness;
 let suspect='expression branch or constant (not isolated)',method='neutralization probes did not isolate a single part';
 const branches=[...expr.matchAll(/case\s+when\s+(.+?)\s+then/gi)];
 for(const m of branches){const variant=expr.slice(0,m.index)+m[0].replace(m[1],'0')+expr.slice(m.index+m[0].length);if(!stillDiffers(variant)){suspect=m[1].trim();method='neutralized CASE condition at the minimized witness';break;}}
 if(method.startsWith('neutralization'))for(const m of expr.matchAll(/\b\d+\b/g)){const variant=expr.slice(0,m.index)+'0'+expr.slice(m.index+m[0].length);try{if(!stillDiffers(variant)){suspect=m[0];method='neutralized numeric constant at the minimized witness';break;}}catch{}}
 return {minimalWitness:minimal,suspect,method};
}
async function agentGateInner({contract,sql,maxRounds=3,repairProposer,previousSql,intent,stageHook}){
 if(!Number.isInteger(maxRounds)||maxRounds<1||maxRounds>8)throw Error('maxRounds must be 1..8');
 let changeIntent=null;
 if(intent&&typeof previousSql==='string'){
  const bounded=checkChangeIntent({contract,oldExpression:previousSql,newExpression:sql,intent,budget:contract.budget??8});changeIntent=bounded;
  if(bounded.verdict!=='WITHIN_INTENT_BOUNDS')return {verdict:bounded.verdict,sql,rounds:[],changeIntent:bounded,trace:{version:2,events:chainTrace([{state:bounded.verdict}])}};
 }
 let current=sql;const rounds=[];
 for(let i=1;i<=maxRounds;i++){
  if(stageHook){const plan=await stageHook('plan',{sql:current,contract,round:i});if(plan===null)throw Object.assign(Error('Missing plan record'),{code:'PLAN_RECORD_MISSING'});if(plan!==undefined&&(!plan.sql||!plan.contract?.columns||Object.keys(plan).some(k=>!['sql','contract','round'].includes(k))))throw Object.assign(Error('Corrupt plan record'),{code:'PLAN_RECORD_CORRUPT'});if(plan?.sql)current=plan.sql;}
  let checked=(await import('./countertrace-api.mjs')).verify?await (await import('./countertrace-api.mjs')).verify({sql:current,contract}):null;
  if(stageHook){const probed=await stageHook('probe',checked);if(probed!==undefined)checked=probed;if(checked===null)throw Object.assign(Error('Missing probe record'),{code:'PROBE_RECORD_MISSING'});if(!['COUNTEREXAMPLE_FOUND','VERIFIED_WITHIN_BOUNDS','ABSTAINED','REFUSED'].includes(checked?.verdict))throw Object.assign(Error('Corrupt probe record'),{code:'PROBE_RECORD_CORRUPT'});}
  rounds.push({round:i,sql:current,verdict:checked.verdict,counterexample:checked.result.witness,probesUsed:checked.observations??checked.result.observations?.length??null});
  if(checked.verdict!=='COUNTEREXAMPLE_FOUND'){const risk=changeIntent?residualRiskMap({columns:contract.columns,min:contract.min,max:contract.max,probes:changeIntent.probes.map(inputs=>({inputs})),constants:[...sql.matchAll(/\b\d+\b/g)].map(x=>Number(x[0]))}):null;return {verdict:checked.verdict,sql:current,rounds,changeIntent,review_summary:changeIntent?behaviourReport({metric:contract.metric?.name??'result',unit:contract.metric?.unit??'',condition:intent.mayChangeWhen,observed:changeIntent.outsideProbes,regions:risk.regions.filter(x=>x.status==='untouched').map(x=>x.id)}):null,trace:{version:2,events:traceEvents(rounds.map(x=>({round:x.round,state:x.verdict})))}};}
  if(i===maxRounds)break;
  const repair=repairProposer?await repairProposer.complete({contract,sql:current,counterexample:checked.result.witness}):contract.expected;
  if(typeof repair!=='string')return {verdict:'ABSTAINED',sql:current,rounds,trace:{version:2,events:traceEvents(rounds)}};
  let holdout=await verifyRepairHoldout({sql:repair,contract,witness:checked.result.witness});if(stageHook){const challenged=await stageHook('challenge',holdout);if(challenged!==undefined)holdout=challenged;if(!holdout?.verdict)throw Object.assign(Error('Missing challenge record'),{code:'CHALLENGE_RECORD_MISSING'});if(!['REPAIR_PASSES_HOLDOUT','REPAIR_OVERFITS','ABSTAINED','REFUSED'].includes(holdout.verdict))throw Object.assign(Error('Corrupt challenge record'),{code:'CHALLENGE_RECORD_CORRUPT'});}rounds.at(-1).repairReview=holdout;
  if(holdout.verdict!=='REPAIR_PASSES_HOLDOUT')return {verdict:holdout.verdict,sql:repair,rounds,repairReview:holdout,trace:{version:2,events:traceEvents(rounds.map(x=>({round:x.round,state:x.verdict,repairReview:x.repairReview?.verdict})))}};
  current=repair;
 }
 return {verdict:'ROUND_LIMIT',sql:current,rounds,trace:{version:2,events:traceEvents(rounds.map(x=>({round:x.round,state:x.verdict})))}};
}
export async function agentGate(options){try{return await agentGateInner(options)}catch(error){if(!options?.stageHook)throw error;return {verdict:'ABSTAINED',state:'ABSTAINED',reasonCode:error.code??'LIVE_STAGE_FAILURE',trace:{version:2,events:[]}};}}
export function makeCertificate(contract,expression,result,budget){
 const probes=result.observations??[],cert={schemaVersion:1,contract,expression,expressionSha256:hash(expression),probes:probes.map(p=>({inputs:p.inputs??Object.fromEntries(contract.columns.map((k,i)=>[k,i?p.d:p.a])),actual:p.actual,expected:p.expected})),budget,domain:{columns:contract.columns,min:contract.min,max:contract.max},verdict:result.state==='violation'?'COUNTEREXAMPLE_FOUND':'VERIFIED_WITHIN_BOUNDS',notCovered:'Does not prove behavior between probes, outside domain bounds, or under non-SQLite semantics.',engineVersion:CERTIFICATE_ENGINE};
 cert.traceChain=chainTrace([{state:'PLAN',budget},{state:'OBSERVE',observations:probes.length},{state:cert.verdict}]);cert.riskMap=residualRiskMap({columns:contract.columns,min:contract.min,max:contract.max,probes,constants:[...expression.matchAll(/\b\d+\b/g)].map(x=>Number(x[0]))});cert.snapshot=snapshotProbeGrid({probes,regions:cert.riskMap.regions});cert.policy=JSON.parse(fs.readFileSync(new URL('./policy.example.json',import.meta.url),'utf8'));cert.policyHash=hash(cert.policy);
 cert.integritySha256=hash(certificatePayload(cert));cert.receipt=signReceipt({...certificatePayload(cert),integritySha256:cert.integritySha256});return cert;
}
export function checkCertificate(cert){
 if(!cert||cert.schemaVersion!==1||hash(cert.expression)!==cert.expressionSha256)throw Error('Certificate schema or expression hash mismatch');
 if(cert.engineVersion!==CERTIFICATE_ENGINE||hash(certificatePayload(cert))!==cert.integritySha256)throw Error('Certificate integrity, engine version, or contents mismatch');
 if(cert.snapshot&&hash(cert.snapshot)!==hash(snapshotProbeGrid({probes:cert.probes,regions:cert.riskMap?.regions??[]})))throw Error('Certificate semantic snapshot mismatch');
 if(!verifyTraceChain(cert.traceChain??[])||!verifyReceipt(cert.receipt))throw Error('Certificate chain or Ed25519 receipt signature mismatch');
 const coverage=residualRiskMap({columns:cert.domain.columns,min:cert.domain.min,max:cert.domain.max,probes:cert.probes,constants:[...cert.expression.matchAll(/\b\d+\b/g)].map(x=>Number(x[0]))});if(hash(coverage)!==hash(cert.riskMap))throw Error('Certificate residual-risk map does not match recorded probes');
 const c=compileContract({...cert.contract,actual:cert.expression});const db=new DatabaseSync(':memory:');let mismatch=null;
 try{for(const p of cert.probes){const q=db.prepare(`select (${compileExpression(c.actual)}) actual, (${compileExpression(c.expected)}) expected from (select ? a, ? d)`);const row=q.get(...c.columns.map(k=>p.inputs[k]));if(row.actual!==p.actual||row.expected!==p.expected){mismatch=p;break;}}}finally{db.close();}
 const hasDiff=cert.probes.some(p=>p.actual!==p.expected),expected=hasDiff?'COUNTEREXAMPLE_FOUND':'VERIFIED_WITHIN_BOUNDS';return {valid:!mismatch&&cert.verdict===expected,probes:cert.probes.length,verdict:cert.verdict,mismatch};
}
export function detectionPower(contract,budget=8){
 const base=contract.expected;const muts=[base.replaceAll('*','+'),base.replaceAll('+','-'),base.replace(/\b(\d+)\b/,(_,n)=>String(Number(n)+1)),`case when ${contract.columns[0]}=${contract.min} then 0 else ${base} end`];
 const unique=[...new Set(muts)].filter(x=>x!==base),freeze=hash(unique),results=unique.map(expression=>({expression,killed:!!auditContract(runtime,{...contract,actual:expression,budget}).witness}));const k=results.filter(x=>x.killed).length,n=results.length,z=1.96,p=n?k/n:0,den=1+z*z/n,center=(p+z*z/(2*n))/den,half=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/den;
 return {killed:k,total:n,budget,wilson95:n?[Math.max(0,center-half),Math.min(1,center+half)]:[0,1],survivors:results.filter(x=>!x.killed),mutantListSha256:freeze,results};
}
export function exportDbtUnitTest(contract,witness,{modelName='YOUR_MODEL_NAME',inputModel='YOUR_INPUT_MODEL',outputColumn='result'}={}){
 const ident=/^[A-Za-z_][A-Za-z0-9_]*$/;
 if(!ident.test(modelName)||!ident.test(inputModel)||!ident.test(outputColumn))throw Error('Model and column names must be simple identifiers');
 if(!witness?.inputs||!Number.isSafeInteger(witness.expected))throw Error('A numeric counterexample is required');
 const fields=contract.columns.map(k=>{const n=witness.inputs[k];if(!Number.isSafeInteger(n))throw Error('Counterexample inputs must be safe integers');return `${k}: ${n}`;}).join(', ');
 return `unit_tests:\n  - name: countertrace_counterexample\n    model: ${modelName}\n    given:\n      - input: ref('${inputModel}')\n        rows:\n          - { ${fields} }\n    expect:\n      rows:\n        - { ${outputColumn}: ${witness.expected} }\n`;
}
export function exportSqlRegression(contract,expression,witness){
 if(!witness?.inputs)throw Error('A counterexample is required');
 const values=contract.columns.map(k=>{const n=witness.inputs[k];if(!Number.isSafeInteger(n))throw Error('Counterexample inputs must be safe integers');return n;});
 const projection=contract.columns.map((k,i)=>`${values[i]} AS ${i?'d':'a'}`).join(', ');
 return `-- Countertrace regression; expect one row showing the mismatch.\nWITH input AS (SELECT ${projection})\nSELECT (${expression}) AS actual, (${contract.expected}) AS expected FROM input WHERE (${expression}) <> (${contract.expected});\n`;
}
