import {parentPort,workerData} from 'node:worker_threads';
import {verify} from './countertrace-api.mjs';
import {makeCertificate,localizeFault,exportDbtUnitTest,exportSqlRegression} from './wave5.mjs';
import {residualRiskMap,checkMetamorphic,insufficiencyWitness,behaviourReport,riskGuidedProbes} from './wave7.mjs';
import {runRelationalContract} from './relational-contract.mjs';
import {CERTIFICATE_ENGINE} from './wave5.mjs';

try{
 parentPort.postMessage({phase:'checking',progress:0.5,message:'Bounded check is running in a cancellable worker.'});
 const {name,arg}=workerData;let payload,trace=null;
 if(name==='verify_sql_transform'){
  const contract={...arg.contract,...(arg.target_dialect?{targetDialect:arg.target_dialect}:{})},budget=arg.max_observations??8;let probesOverride;
  if(arg.planner==='risk-guided'){const constants=[...arg.sql.matchAll(/\b\d+\b/g)].map(x=>Number(x[0])),map=residualRiskMap({columns:contract.columns,min:contract.min,max:contract.max,constants});probesOverride=riskGuidedProbes({regions:map.regions,budget,min:contract.min,max:contract.max}).map(x=>[x.inputs.a,0]);}
  const checked=await verify({sql:arg.sql,contract,budget,probesOverride});trace=checked.trace;const witness=checked.result.witness,constants=[...arg.sql.matchAll(/\b\d+\b/g)].map(x=>Number(x[0]));
  const riskMap=residualRiskMap({columns:contract.columns,min:contract.min,max:contract.max,probes:checked.result.observations,constants}),receipt=makeCertificate({...contract,actual:arg.sql},arg.sql,{state:checked.result.state,observations:checked.result.observations},checked.budget);
  payload={verdict:checked.verdict,reason:checked.reason??null,observations:checked.observations,counterexample_sql:checked.counterexample,dbt_unit_test:witness?exportDbtUnitTest(contract,witness):null,sql_regression:witness?exportSqlRegression(contract,arg.sql,witness):null,fault_localization:witness?localizeFault({...contract,actual:arg.sql},witness):null,insufficiency_witness:checked.verdict==='VERIFIED_WITHIN_BOUNDS'?insufficiencyWitness({contract,expression:arg.sql,probes:checked.result.observations}):null,residual_risk_map:riskMap,metamorphic:contract.relations?checkMetamorphic({columns:contract.columns,expression:arg.sql,relations:contract.relations}):[],review_summary:contract.changeIntent?behaviourReport({metric:contract.metric?.name??'result',unit:contract.metric?.unit??'',condition:contract.changeIntent.mayChangeWhen,observed:checked.observations,regions:riskMap.regions.filter(x=>x.status==='untouched').map(x=>x.id)}):null,receipt,policyHash:workerData.policyHash};
 }else if(name==='verify_relational_contract')payload=runRelationalContract(arg);
 else throw Error('Unsupported cancellable tool');
 parentPort.postMessage({phase:'completed',progress:1,payload,trace});
}catch(error){parentPort.postMessage({phase:'failed',error:String(error.message).slice(0,240)});}
