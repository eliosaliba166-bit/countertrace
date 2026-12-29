import {prepareDbtLab,labScenarios} from './run-dbt-lab.mjs';
import {runDbtEvidenceAgent} from './dbt-sqlite-agent.mjs';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const allowed=new Set(['test.shop.staging_matches_raw','test.shop.orders_match_stage']);
export async function runRealDbtScenario(python,scratch,scenario,{upstreamCheck=false}={}){
 if(!labScenarios.includes(scenario)||typeof upstreamCheck!=='boolean')throw Error('Invalid lab scenario');
 const lab=await prepareDbtLab(python,scratch,scenario);
 const selection=['orders_match_raw','raw_valid',...(upstreamCheck?['staging_matches_raw']:[])];
 const initialCommand=lab.command(['test','--select',...selection],[0,1]);
 async function artifacts(){
  const [m,r]=await Promise.all([lab.artifactRecord('manifest.json'),lab.artifactRecord('run_results.json')]);
  if(m.data.metadata.invocation_id!==r.data.metadata.invocation_id)throw Error('dbt artifact invocation mismatch');
  return {manifest:m.data,results:r.data,record:{invocationId:m.data.metadata.invocation_id,
   manifestSha256:m.sha256,runResultsSha256:r.sha256,dbtVersion:m.data.metadata.dbt_version,
   adapter:m.data.metadata.adapter_type??null,
   results:r.data.results.map(x=>({id:x.unique_id,status:x.status,failures:x.failures??null,
    compiledSqlSha256:typeof m.data.nodes[x.unique_id]?.compiled_code==='string'?
     hash(m.data.nodes[x.unique_id].compiled_code):null}))}};
 }
 const initial=await artifacts(),runs=[initial.record];
 const observe=async(test,{signal})=>{
  if(!allowed.has(test))throw Error('Test outside real dbt lab allowlist');
  const selector=test.slice('test.shop.'.length);
  const command=await lab.commandAsync(['test','--select',selector],{signal},[0,1]);
  const a=await artifacts();runs.push(a.record);
  const row=a.results.results[0];
  if(a.results.results.length!==1||row?.unique_id!==test||!['pass','fail'].includes(row.status))
   throw Error('Unexpected dbt test result');
  return {test,status:row.status,runId:a.record.invocationId,violations:row.failures??0};
 };
 const outcome=await runDbtEvidenceAgent(initial.manifest,initial.results,observe,{budget:3,timeoutMs:30000});
 return {scenario,upstreamCheck,initialExitCode:initialCommand.exitCode,runs,outcome,
  scope:'Actual dbt Core and community SQLite adapter on bundled synthetic models. Each follow-up is a separate dbt test invocation. No production data or warehouse was used.'};
}
