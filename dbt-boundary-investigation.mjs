import {prepareDbtLab,labScenarios} from './run-dbt-lab.mjs';
import {investigateBoundaries} from './boundary-investigator.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const contract=JSON.parse(await readFile(new URL('./example-boundary-contract.json',import.meta.url),'utf8'));
const selectors=new Map(contract.boundaries.map(b=>[b.test,b.test.slice('test.shop.'.length)]));

// This adapter is restricted to the bundled synthetic project and named tests.
export async function runDbtBoundaryInvestigation(python,scratch,scenario){
 if(!labScenarios.includes(scenario))throw Error('Unknown lab scenario');
 const lab=await prepareDbtLab(python,scratch,scenario),runs=[];
 async function record(){
  const [m,r]=await Promise.all([lab.artifactRecord('manifest.json'),lab.artifactRecord('run_results.json')]);
  if(!m.data.metadata.invocation_id||m.data.metadata.invocation_id!==r.data.metadata.invocation_id)
   throw Error('dbt invocation mismatch');
  const receipt={invocationId:m.data.metadata.invocation_id,manifestSha256:m.sha256,resultsSha256:r.sha256,
   dbtVersion:m.data.metadata.dbt_version,adapter:m.data.metadata.adapter_type,
   results:r.data.results.map(x=>({id:x.unique_id,status:x.status,failures:x.failures??null,
    compiledSqlSha256:typeof m.data.nodes[x.unique_id]?.compiled_code==='string'?hash(m.data.nodes[x.unique_id].compiled_code):null}))};
  runs.push(receipt);return {manifest:m.data,results:r.data,receipt};
 }
 lab.command(['test','--select','orders_match_raw','raw_valid'],[0,1]);
 const initial=await record();
 const observe=async(test,{signal})=>{
  if(!selectors.has(test))throw Error('Test outside local allowlist');
  await lab.commandAsync(['test','--select',selectors.get(test)],{signal},[0,1]);
  const next=await record(),rows=next.results.results;
  if(rows.length!==1||rows[0].unique_id!==test||!['pass','fail'].includes(rows[0].status))
   throw Error('Unexpected dbt test result');
  return {test,status:rows[0].status,runId:next.receipt.invocationId};
 };
 const outcome=await investigateBoundaries(initial.manifest,initial.results,contract,observe,
  {maxChecks:2,costBudget:4,timeoutMs:150000,stopAfterFirst:true,preconditions:['test.shop.raw_valid']});
 return {scenario,runs,outcome};
}
