#!/usr/bin/env node
import {verify,LIMITS} from './countertrace-api.mjs';
import {agentGate,runDiff,detectionPower,makeCertificate,checkCertificate,localizeFault,exportDbtUnitTest,exportSqlRegression} from './wave5.mjs';
import fs from 'node:fs';
import {policyDecision,validatePolicy,checkChangeIntentRows,checkMetamorphic,verifyPipeline,mineAssumptions,minimizeEditInteraction,assumptionFragility,behaviourReport,insufficiencyWitness,residualRiskMap,riskGuidedProbes} from './wave7.mjs';
import {createApproval,recheckApprovalData} from './approval.mjs';
import {CERTIFICATE_ENGINE} from './wave5.mjs';
import {runRelationalContract} from './relational-contract.mjs';
import {replayImpactGraph} from './impact-graph.mjs';
import {suggestSmallestFix} from './smallest-fix-suggester.mjs';
import {sensitivityCurve} from './sensitivity-curve.mjs';
import {instantiateTemplate} from './incident-templates.mjs';
import {runAgentArena} from './agent-arena.mjs';
import {Worker} from 'node:worker_threads';
import {checkEvent} from './observability.mjs';

const traces=new Map();
const activeRequests=new Map();
const activePolicy=JSON.parse(fs.readFileSync(new URL('./policy.example.json',import.meta.url),'utf8'));
validatePolicy(activePolicy);
const tools=[
 {name:'verify_sql_transform',description:'Run bounded read-only SQLite probes against a declared SQL contract, or abstain for known cross-dialect gaps.',inputSchema:{type:'object',required:['sql','contract'],properties:{sql:{type:'string',maxLength:20000},contract:{type:'object'},target_dialect:{enum:['sqlite','postgres','snowflake','bigquery','duckdb']},planner:{enum:['default','risk-guided']},caller:{type:'string'},risk_level:{type:'number',minimum:0,maximum:1},max_observations:{type:'integer',minimum:1,maximum:16}}}},
 {name:'explain_trace',description:'Return a replayable trace from a prior verification call.',inputSchema:{type:'object',required:['trace_id'],properties:{trace_id:{type:'string'}}}}
 ,{name:'get_agent_trust',description:'Return the scripted arena agent trust level, reasons, recent ledger events and verified chain head.',inputSchema:{type:'object',required:['agent'],properties:{agent:{type:'string'}}}}
 ,{name:'gate_sql_change',description:'Verify a SQL expression and an optional declared change intent, then re-verify it. No model is used.',inputSchema:{type:'object',required:['sql','contract'],properties:{sql:{type:'string',maxLength:20000},previous_sql:{type:'string',maxLength:20000},intent:{type:'object',properties:{mayChangeWhen:{type:'string'},expectedOutput:{}}},caller:{type:'string'},risk_level:{type:'number',minimum:0,maximum:1},contract:{type:'object'},max_rounds:{type:'integer',minimum:1,maximum:8}}}}
 ,{name:'diff_sql_expressions',description:'Compare old and new expressions on bounded probes in the same declared contract domain.',inputSchema:{type:'object',required:['old_expression','new_expression','contract'],properties:{old_expression:{type:'string'},new_expression:{type:'string'},contract:{type:'object'},budget:{type:'integer',minimum:1,maximum:16}}}}
 ,{name:'measure_detection_power',description:'Run a frozen, deterministic mutation set and report bounded kill counts.',inputSchema:{type:'object',required:['contract'],properties:{contract:{type:'object'},budget:{type:'integer',minimum:1,maximum:16}}}}
 ,{name:'recheck_approval_data',description:'Recheck simulated incoming rows against a content-bound approval and report whether its assumptions still hold.',inputSchema:{type:'object',required:['approval','sql','contract','rows'],properties:{approval:{type:'object'},sql:{type:'string',maxLength:20000},contract:{type:'object'},rows:{type:'array',maxItems:10000}}}}
 ,{name:'verify_relational_contract',description:'Compare read-only relational SQL and a declared reference over an explicit local SQLite fixture.',inputSchema:{type:'object',required:['sql','contract','fixtures'],properties:{sql:{type:'string',maxLength:20000},contract:{type:'object'},fixtures:{type:'object'}}}}
 ,{name:'propagate_counterexample',description:'Execute a bounded dbt-style SQLite dependency fixture and report affected models and KPIs.',inputSchema:{type:'object',required:['graph'],properties:{graph:{type:'object'}}}}
 ,{name:'suggest_smallest_fix',description:'Rank deterministic contract-based repair suggestions and show only candidates passing SQLite, SQLite WASM and hold-out checks.',inputSchema:{type:'object',required:['sql','contract','witness'],properties:{sql:{type:'string',maxLength:20000},contract:{type:'object'},suspect:{type:'string'},witness:{type:'object'}}}}
 ,{name:'sensitivity_curve',description:'Sweep a declared duplicate-key, NULL-rate or maximum-value assumption over a finite SQLite fixture grid.',inputSchema:{type:'object',required:['scenario'],properties:{scenario:{type:'object'}}}}
 ,{name:'apply_contract_template',description:'Instantiate a named incident-to-invariant contract template with supplied SQL parameters.',inputSchema:{type:'object',required:['catalog','template_id'],properties:{catalog:{type:'object'},template_id:{type:'string'},parameters:{type:'object'}}}}
 ,{name:'analyze_wave7',description:'Run bounded change intent, metamorphic, pipeline, assumption, or edit interaction analysis.',inputSchema:{type:'object',required:['mode'],properties:{mode:{enum:['intent','metamorphic','pipeline','assumptions','edits']},caller:{type:'string'},risk_level:{type:'number',minimum:0,maximum:1},columns:{type:'array'},rows:{type:'array'},old_expression:{type:'string'},new_expression:{type:'string'},expression:{type:'string'},intent:{type:'object'},relations:{type:'array'},stages:{type:'array'},inputs:{type:'array'},contract:{type:'object'},headers:{type:'array'},key:{type:'string'},value:{type:'string'},edits:{type:'array',maxItems:10}}}}
];
const outputProperties={
 verify_sql_transform:{verdict:{type:'string'},reason:{type:['string','null']},observations:{type:'integer'},counterexample_sql:{type:['string','null']},trace_id:{type:'string'},receipt:{type:'object'}},
 explain_trace:{trace_id:{type:'string'},trace:{type:'object'}},
 get_agent_trust:{agent:{type:'string'},level:{type:'string'},reasons:{type:'array'},chainHead:{type:'string'}},
 gate_sql_change:{verdict:{type:'string'},rounds:{type:'array'},approval:{type:'object'}},
 diff_sql_expressions:{verdict:{type:'string'},observations:{type:'integer'},counterexample:{type:['object','null']}},
 measure_detection_power:{mutants:{type:'integer'},killed:{type:'integer'},budget:{type:'integer'}},
 recheck_approval_data:{state:{type:'string'},revoked:{type:'boolean'},counterexample:{type:['object','null']}},
 verify_relational_contract:{verdict:{type:'string'},observations:{type:'integer'},actualRows:{type:'array'},expectedRows:{type:'array'}},
 propagate_counterexample:{verdict:{type:'string'},nodes:{type:'array'},affectedKpis:{type:'array'}},
 suggest_smallest_fix:{state:{type:'string'},suggestions:{type:'array'},reason:{type:'string'}},
 sensitivity_curve:{flippedAt:{type:'number'},values:{type:'array'},scenario:{type:'object'}},
 apply_contract_template:{template_id:{type:'string'},contract:{type:'object'},sql:{type:'string'}},
 analyze_wave7:{verdict:{type:'string'},results:{type:'array'},policyHash:{type:'string'}}
};
for(const tool of tools){tool.inputSchema.additionalProperties=false;tool.annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true};tool.outputSchema={type:'object',properties:outputProperties[tool.name],additionalProperties:true};}
const resources=[{uri:'countertrace://corpus',name:'Countertrace real bug corpus',mimeType:'application/json',description:'Frozen locally available real-bug corpus.'},{uri:'countertrace://policy',name:'Countertrace policy',mimeType:'application/json',description:'Active deny-by-default policy.'}];
const reviewPrompt={name:'review_sql_change',description:'Review an old and new SQL expression against a declared contract.',arguments:[{name:'old_sql',description:'Previous SQL expression',required:true},{name:'new_sql',description:'Proposed SQL expression',required:true},{name:'contract',description:'JSON contract object',required:true}]};
function validateInput(schema,arg){
 if(!arg||typeof arg!=='object'||Array.isArray(arg))throw Error('Arguments must be an object');
 for(const key of schema.required??[])if(!(key in arg))throw Error(`Missing required argument: ${key}`);
 if(schema.additionalProperties===false)for(const key of Object.keys(arg))if(!(key in (schema.properties??{})))throw Error(`Unknown argument: ${key}`);
 for(const [key,value] of Object.entries(arg)){const rule=schema.properties?.[key];if(!rule)continue;
  if(rule.type==='string'&&typeof value!=='string'||rule.type==='object'&&(!value||typeof value!=='object'||Array.isArray(value))||rule.type==='array'&&!Array.isArray(value)||rule.type==='number'&&(typeof value!=='number'||!Number.isFinite(value))||rule.type==='integer'&&!Number.isInteger(value))throw Error(`Invalid ${key}: expected ${rule.type}`);
  if(rule.enum&&!rule.enum.includes(value))throw Error(`Invalid ${key}: unsupported value`);
  if(rule.maxLength&&value.length>rule.maxLength)throw Error(`${key} exceeds ${rule.maxLength} characters`);
  if(rule.maxItems&&value.length>rule.maxItems)throw Error(`${key} exceeds ${rule.maxItems} items`);
  if(rule.minimum!==undefined&&value<rule.minimum||rule.maximum!==undefined&&value>rule.maximum)throw Error(`Invalid ${key}: outside allowed range`);
 }
}
function response(id,result){return {jsonrpc:'2.0',id,result};}
function error(id,code,message){return {jsonrpc:'2.0',id,error:{code,message}};}
async function dispatch(m){
 if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string')return error(m?.id??null,-32600,'Invalid JSON-RPC request');
 if(m.method==='notifications/cancelled'){
  const active=activeRequests.get(m.params?.requestId);if(active){activeRequests.delete(m.params.requestId);void active.worker.terminate();active.resolve(error(active.requestId,-32800,'Request cancelled'));}
  return null;
 }
 if(m.method==='initialize')return response(m.id,{protocolVersion:m.params?.protocolVersion??'2024-11-05',capabilities:{tools:{},resources:{},prompts:{}},serverInfo:{name:'countertrace',version:'1.0.0'}});
 if(m.method==='notifications/initialized')return null;
 if(m.method==='tools/list')return response(m.id,{tools});
 if(m.method==='resources/list')return response(m.id,{resources});
 if(m.method==='prompts/list')return response(m.id,{prompts:[reviewPrompt]});
 if(m.method==='resources/read'){
  const uri=m.params?.uri;let contents;
  if(uri==='countertrace://policy')contents=fs.readFileSync(new URL('./policy.example.json',import.meta.url),'utf8');
  else if(uri==='countertrace://corpus')contents=fs.readFileSync(new URL('./REAL-BUG-CORPUS/RESULTS.json',import.meta.url),'utf8');
  else return error(m.id,-32602,'Unknown resource URI');
  return response(m.id,{contents:[{uri,mimeType:'application/json',text:contents}]});
 }
 if(m.method==='tools/call'){
  const {name,arguments:arg={}}=m.params??{};
  try{
   if(!tools.some(tool=>tool.name===name))throw Error('Unknown tool');
   const tool=tools.find(item=>item.name===name);validateInput(tool.inputSchema,arg);
   if(name==='get_agent_trust'){const arena=await runAgentArena(),trust=arena.trust.find(x=>x.agent===arg.agent);if(!trust)throw Error('Unknown arena agent');return response(m.id,{content:[{type:'text',text:JSON.stringify(trust)}],structuredContent:trust});}
   const checkStarted=performance.now(),checkId=`mcp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`,writeCheckEvent=(verdict,decision,budget=arg.max_observations??arg.budget??8)=>process.stderr.write(JSON.stringify(checkEvent({id:checkId,surface:'mcp',started:checkStarted,budget,verdict,policyDecision:decision}))+'\n');
   const policy=policyDecision({policy:activePolicy,tool:name,sql:arg.sql??arg.new_expression??arg.old_expression??arg.expression??'expression',domainSize:arg.contract?.columns?.length?Math.max(1,(arg.contract.max??0)-(arg.contract.min??0)+1):1,budget:arg.max_observations??arg.budget??8,risk:arg.risk_level??0,caller:arg.caller??'default'});
   if(policy.state==='REFUSED'){writeCheckEvent('REFUSED_BY_POLICY','refused');return response(m.id,{isError:true,content:[{type:'text',text:`Refused by policy: ${policy.reason}`}],structuredContent:{verdict:'REFUSED_BY_POLICY',reason:policy.reason,policyHash:validatePolicy(activePolicy).hash}});}
   if(policy.state==='HUMAN_REVIEW'){writeCheckEvent('HUMAN_REVIEW','human-review');return response(m.id,{content:[{type:'text',text:'HUMAN_REVIEW: policy risk threshold requires a human reviewer.'}],structuredContent:{verdict:'HUMAN_REVIEW',reason:policy.reason,policyHash:validatePolicy(activePolicy).hash}});}
   if(['verify_sql_transform','verify_relational_contract'].includes(name)){
    const progressToken=m.params?._meta?.progressToken;
    const notifyProgress=(progress,message)=>{if(progressToken!==undefined)process.stdout.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/progress',params:{progressToken,progress,total:1,message}})+'\n');};
    notifyProgress(0,'Verification queued in a cancellable worker.');
    return await new Promise(resolve=>{
     const worker=new Worker(new URL('./mcp-tool-worker.mjs',import.meta.url),{workerData:{name,arg,policyHash:policy.policyHash}}),requestId=m.id;
     activeRequests.set(requestId,{worker,resolve,requestId});
     worker.on('message',message=>{
      if(message.phase==='checking'){notifyProgress(message.progress,message.message);return;}
      activeRequests.delete(requestId);
      if(message.phase==='failed'){notifyProgress(1,'Check ended with an error.');resolve(response(requestId,{isError:true,content:[{type:'text',text:message.error}]}));return;}
      writeCheckEvent(message.payload?.verdict??'ABSTAINED','allowed');
      if(message.trace){const traceId=`ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;traces.set(traceId,message.trace);if(traces.size>100)traces.delete(traces.keys().next().value);message.payload.trace_id=traceId;message.payload.trace=message.trace;}
      notifyProgress(1,'Check completed.');resolve(response(requestId,{content:[{type:'text',text:JSON.stringify(message.payload)}],structuredContent:message.payload}));
     });
     worker.on('error',err=>{activeRequests.delete(requestId);resolve(response(requestId,{isError:true,content:[{type:'text',text:String(err.message).slice(0,200)}]}));});
    });
   }
   if(name==='explain_trace'){
    const trace=traces.get(arg.trace_id);if(!trace)throw Error('Unknown trace_id');
    return response(m.id,{content:[{type:'text',text:JSON.stringify(trace)}],structuredContent:{trace_id:arg.trace_id,trace}});
   }
   if(name==='gate_sql_change'){
    if(typeof arg.sql!=='string'||Buffer.byteLength(arg.sql)>LIMITS.inputBytes)throw Error('SQL input exceeds 20,000 bytes or is missing');
    const payload=await agentGate({sql:arg.sql,contract:arg.contract,maxRounds:arg.max_rounds??3,previousSql:arg.previous_sql,intent:arg.intent});payload.policyHash=policy.policyHash;if(payload.verdict==='VERIFIED_WITHIN_BOUNDS')payload.approval=createApproval({sql:payload.sql??arg.sql,contract:arg.contract,policy:activePolicy,engineVersion:CERTIFICATE_ENGINE});return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='recheck_approval_data'){
    const payload=recheckApprovalData(arg.approval,arg.rows,{sql:arg.sql,contract:arg.contract,policy:activePolicy,engineVersion:CERTIFICATE_ENGINE});
    return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='verify_relational_contract'){
    const payload=runRelationalContract(arg);
    return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='propagate_counterexample'){
    const payload=replayImpactGraph(arg.graph);
    return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='suggest_smallest_fix'){
    const payload=await suggestSmallestFix(arg);
    return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='sensitivity_curve'){
    const payload=sensitivityCurve(arg.scenario);
    return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='apply_contract_template'){
    const payload=instantiateTemplate(arg.catalog,arg.template_id,arg.parameters??{});
    return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='diff_sql_expressions'){
    const payload=runDiff({contract:arg.contract,oldExpression:arg.old_expression,newExpression:arg.new_expression,budget:arg.budget??8});return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='measure_detection_power'){
    const payload=detectionPower(arg.contract,arg.budget??8);return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
   }
   if(name==='analyze_wave7'){let payload;if(arg.mode==='intent')payload=checkChangeIntentRows({columns:arg.columns,rows:arg.rows,oldExpression:arg.old_expression,newExpression:arg.new_expression,intent:arg.intent});else if(arg.mode==='metamorphic')payload={results:checkMetamorphic({columns:arg.columns,expression:arg.expression,relations:arg.relations,inputs:arg.inputs})};else if(arg.mode==='pipeline')payload=verifyPipeline(arg);else if(arg.mode==='assumptions'){payload={candidates:mineAssumptions(arg.headers,arg.rows),fragility:arg.key&&arg.value?assumptionFragility({rows:arg.rows.map(r=>Object.fromEntries(arg.headers.map((h,i)=>[h,r[i]]))),key:arg.key,value:arg.value}):null};}else payload=minimizeEditInteraction(arg.edits??[]);payload.policyHash=policy.policyHash;return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});}
   if(name!=='verify_sql_transform')throw Error('Unknown tool');
   if(typeof arg.sql!=='string'||Buffer.byteLength(arg.sql)>LIMITS.inputBytes)throw Error('SQL input exceeds 20,000 bytes or is missing');
   const contract={...arg.contract,...(arg.target_dialect?{targetDialect:arg.target_dialect}:{})},budget=arg.max_observations??8;let probesOverride;if(arg.planner==='risk-guided'){const constants=[...arg.sql.matchAll(/\b\d+\b/g)].map(x=>Number(x[0])),map=residualRiskMap({columns:contract.columns,min:contract.min,max:contract.max,constants});probesOverride=riskGuidedProbes({regions:map.regions,budget,min:contract.min,max:contract.max}).map(x=>[x.inputs.a,0]);}else if(arg.planner&&arg.planner!=='default')throw Error('Planner must be default or risk-guided');const checked=await verify({sql:arg.sql,contract,budget,probesOverride});
   const traceId=`ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;traces.set(traceId,checked.trace);
   if(traces.size>100)traces.delete(traces.keys().next().value);
   const witness=checked.result.witness;
   const riskMap=residualRiskMap({columns:arg.contract.columns,min:arg.contract.min,max:arg.contract.max,probes:checked.result.observations,constants:[...arg.sql.matchAll(/\b\d+\b/g)].map(x=>Number(x[0]))});const receipt=makeCertificate({...arg.contract,actual:arg.sql},arg.sql,{state:checked.result.state,observations:checked.result.observations},checked.budget);const payload={verdict:checked.verdict,reason:checked.reason??null,observations:checked.observations,counterexample_sql:checked.counterexample,dbt_unit_test:witness?exportDbtUnitTest(arg.contract,witness):null,sql_regression:witness?exportSqlRegression(arg.contract,arg.sql,witness):null,fault_localization:witness?localizeFault({...arg.contract,actual:arg.sql},witness):null,insufficiency_witness:checked.verdict==='VERIFIED_WITHIN_BOUNDS'?insufficiencyWitness({contract:arg.contract,expression:arg.sql,probes:checked.result.observations}):null,residual_risk_map:riskMap,metamorphic:arg.contract.relations?checkMetamorphic({columns:arg.contract.columns,expression:arg.sql,relations:arg.contract.relations}):[],review_summary:arg.contract.changeIntent?behaviourReport({metric:arg.contract.metric?.name??'result',unit:arg.contract.metric?.unit??'',condition:arg.contract.changeIntent.mayChangeWhen,observed:checked.observations,regions:riskMap.regions.filter(x=>x.status==='untouched').map(x=>x.id)}):null,receipt,policyHash:policy.policyHash,trace_id:traceId,trace:checked.trace};
   return response(m.id,{content:[{type:'text',text:JSON.stringify(payload)}],structuredContent:payload});
  }catch(e){return response(m.id,{isError:true,content:[{type:'text',text:String(e.message).slice(0,240)}]});}
 }
 return error(m.id,-32601,'Method not found');
}
let buffer=Buffer.alloc(0),dropping=false;
for await(const chunk of process.stdin){
 buffer=Buffer.concat([buffer,Buffer.from(chunk)]);
 for(;;){
  const newline=buffer.indexOf(10);
  if(newline<0){
   if(buffer.length>LIMITS.inputBytes*2){buffer=Buffer.alloc(0);dropping=true;}
   break;
  }
  const line=buffer.subarray(0,newline);buffer=buffer.subarray(newline+1);
  if(dropping){dropping=false;process.stdout.write(JSON.stringify(error(null,-32600,'Request too large'))+'\n');continue;}
  if(line.length>LIMITS.inputBytes*2){process.stdout.write(JSON.stringify(error(null,-32600,'Request too large'))+'\n');continue;}
  let message;try{message=JSON.parse(line.toString('utf8'));}catch{process.stdout.write(JSON.stringify(error(null,-32700,'Parse error'))+'\n');continue;}
  void dispatch(message).then(out=>{if(out)process.stdout.write(JSON.stringify(out)+'\n');}).catch(()=>process.stdout.write(JSON.stringify(error(message?.id??null,-32603,'Internal error'))+'\n'));
 }
}
