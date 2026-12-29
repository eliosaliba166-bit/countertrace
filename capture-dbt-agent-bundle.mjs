import {prepareDbtLab} from './run-dbt-lab.mjs';
import {runDbtEvidenceAgent} from './dbt-sqlite-agent.mjs';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root=new URL('./',import.meta.url);
const hash=b=>createHash('sha256').update(b).digest('hex');
const objectHash=o=>hash(JSON.stringify(o));
const allowed=new Set(['test.shop.staging_matches_raw','test.shop.orders_match_stage']);
export async function captureDbtBundle(python,scratch){
 const names=['capture-dbt-agent-bundle.mjs','run-dbt-lab.mjs','dbt-sqlite-agent.mjs','dbt-feedback.mjs',
  'dbt-open-set-guard.mjs','dbt-learned-probe.mjs','dbt-learned-rank.mjs','dbt-robust-probe.mjs',
  'dbt-context.mjs','dbt-triage.mjs','DBT-RANK-MODEL-V2.json',
  ...(await readdir(new URL('dbt-lab/',root),{recursive:true})).filter(n=>/\.(sql|yml|csv)$/.test(n))
   .map(n=>'dbt-lab/'+n.replaceAll('\\','/'))];
 const sourceHashes={};
 for(const n of names)sourceHashes[n]=hash(await readFile(new URL(n,root)));
 const scenarios=[];
 for(const [scenario,upstream] of [['clean',false],['staging-scale',false],['dual-scale',false],
  ['compensating',false],['compensating',true]]){
  const lab=await prepareDbtLab(python,scratch,scenario);
  lab.command(['test','--select','orders_match_raw','raw_valid',...(upstream?['staging_matches_raw']:[])],[0,1]);
  async function record(){
   const [m,r]=await Promise.all([lab.artifactRecord('manifest.json'),lab.artifactRecord('run_results.json')]);
   const id=m.data.metadata.invocation_id;
   if(id!==r.data.metadata.invocation_id)throw Error('Invocation mismatch');
   const projectNodes=nodes=>Object.fromEntries(Object.entries(nodes??{}).map(([k,n])=>[k,{
    resource_type:n.resource_type,depends_on:{nodes:n.depends_on?.nodes??[]}}]));
   const manifest={metadata:{invocation_id:id},nodes:projectNodes(m.data.nodes),sources:projectNodes(m.data.sources)};
   const results={metadata:{invocation_id:id},results:r.data.results.map(x=>({unique_id:x.unique_id,status:x.status}))};
   const compiled=r.data.results.map(x=>({id:x.unique_id,failures:x.failures??null,
    sql:m.data.nodes[x.unique_id]?.compiled_code??null}));
   const projection={manifest,results,compiled};
   return {...projection,receipt:{invocationId:id,dbtVersion:m.data.metadata.dbt_version,
    adapter:m.data.metadata.adapter_type,originalManifestSha256:m.sha256,originalResultsSha256:r.sha256,
    projectionSha256:objectHash(projection)}};
  }
  const runs=[await record()];
  const observer=async(test,{signal})=>{
   if(!allowed.has(test))throw Error('Disallowed test');
   await lab.commandAsync(['test','--select',test.slice('test.shop.'.length)],{signal},[0,1]);
   const r=await record();runs.push(r);
   const row=r.results.results[0];
   if(r.results.results.length!==1||row.unique_id!==test||!['pass','fail'].includes(row.status))
    throw Error('Unexpected test result');
   return {test,status:row.status,runId:r.receipt.invocationId,violations:r.compiled[0].failures??0};
  };
  const outcome=await runDbtEvidenceAgent(runs[0].manifest,runs[0].results,observer,{budget:3,timeoutMs:30000});
  scenarios.push({scenario,upstream,runs,outcome});
  console.log(scenario,upstream,outcome.state,runs.length);
 }
 return {formatVersion:1,scope:'Actual local dbt Core and SQLite runs on synthetic fixtures. Only decision-relevant artifact fields and compiled test SQL are retained. Original artifact hashes are receipts, not independently authenticated.',sourceHashes,scenarios};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [python,scratch,output]=process.argv.slice(2);
 if(!python||!scratch||!output)throw Error('Usage: node capture-dbt-agent-bundle.mjs python scratch output.json');
 const bundle=await captureDbtBundle(python,scratch);
 await writeFile(output,JSON.stringify(bundle,null,2)+'\n',{flag:'wx'});
}
