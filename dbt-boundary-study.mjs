import {prepareDbtLab,labScenarios} from './run-dbt-lab.mjs';
import {runDbtEvidenceAgent} from './dbt-sqlite-agent.mjs';
import {runCoverageAgent} from './dbt-coverage-agent.mjs';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root=new URL('./',import.meta.url);
const hash=b=>createHash('sha256').update(b).digest('hex');
const digest=o=>hash(JSON.stringify(o));
const boundary=['test.shop.staging_matches_raw','test.shop.orders_match_stage'];
const names=['dbt-boundary-study.mjs','dbt-coverage-agent.mjs','run-dbt-lab.mjs',
 'dbt-sqlite-agent.mjs','dbt-feedback.mjs','dbt-open-set-guard.mjs','dbt-learned-probe.mjs',
 'dbt-learned-rank.mjs','dbt-robust-probe.mjs','dbt-context.mjs','dbt-triage.mjs','DBT-RANK-MODEL-V2.json'];
async function sourceHashes(){
 const paths=[...names,...(await readdir(new URL('dbt-lab/',root),{recursive:true}))
  .filter(n=>/\.(sql|yml|csv)$/.test(n)).map(n=>'dbt-lab/'+n.replaceAll('\\','/'))];
 return Object.fromEntries(await Promise.all(paths.map(async n=>[n,hash(await readFile(new URL(n,root)))])));
}
export async function capture(python,scratch){
 const source=await sourceHashes(),cases=[];
 for(const scenario of labScenarios){
  const lab=await prepareDbtLab(python,scratch,scenario);
  async function record(){
   const [m,r]=await Promise.all([lab.artifactRecord('manifest.json'),lab.artifactRecord('run_results.json')]);
   const id=m.data.metadata.invocation_id;
   if(id!==r.data.metadata.invocation_id)throw Error('Invocation mismatch');
   const project=nodes=>Object.fromEntries(Object.entries(nodes??{}).map(([k,n])=>[k,{
    resource_type:n.resource_type,depends_on:{nodes:n.depends_on?.nodes??[]}}]));
   const manifest={metadata:{invocation_id:id},nodes:project(m.data.nodes),sources:project(m.data.sources)};
   const results={metadata:{invocation_id:id},results:r.data.results.map(x=>({unique_id:x.unique_id,status:x.status}))};
   const compiled=r.data.results.map(x=>({id:x.unique_id,failures:x.failures??null,sql:m.data.nodes[x.unique_id]?.compiled_code??null}));
   const projection={manifest,results,compiled};
   return {...projection,receipt:{invocationId:id,dbtVersion:m.data.metadata.dbt_version,
    adapter:m.data.metadata.adapter_type,originalManifestSha256:m.sha256,originalResultsSha256:r.sha256,
    projectionSha256:digest(projection)}};
  }
  lab.command(['test','--select','orders_match_raw','raw_valid'],[0,1]);
  const initial=await record(),checks={};
  for(const test of boundary){
   await lab.commandAsync(['test','--select',test.slice('test.shop.'.length)],{},[0,1]);
   const run=await record();
   if(run.results.results.length!==1||run.results.results[0].unique_id!==test)throw Error('Unexpected check');
   checks[test]=run;
  }
  cases.push({scenario,initial,checks});
  console.log('Captured',scenario);
 }
 return {formatVersion:1,scope:'Actual local dbt runs on synthetic fixtures. Original hashes are unauthenticated receipts; projections are replayable.',source,cases};
}
export async function replay(bundle){
 if(bundle.formatVersion!==1||digest(bundle.source)!==digest(await sourceHashes()))throw Error('Source mismatch');
 if(bundle.cases.map(c=>c.scenario).join()!==labScenarios.join())throw Error('Scenario mismatch');
 const rows=[];
 for(const c of bundle.cases){
  for(const run of [c.initial,...boundary.map(id=>c.checks[id])]){
   const {manifest,results,compiled,receipt}=run;
   if(manifest.metadata.invocation_id!==receipt.invocationId||results.metadata.invocation_id!==receipt.invocationId||
    digest({manifest,results,compiled})!==receipt.projectionSha256)throw Error('Projection mismatch');
  }
  const full=boundary.map(id=>c.checks[id].results.results[0]);
  if(full.some((r,i)=>r.unique_id!==boundary[i]||!['pass','fail'].includes(r.status)))throw Error('Invalid check');
  const failures=full.filter(r=>r.status==='fail').map(r=>r.unique_id);
  const observer=async test=>{
   if(!boundary.includes(test))throw Error('Outside catalog');
   const run=c.checks[test],r=run.results.results[0];
   return {test,status:r.status,runId:run.receipt.invocationId,violations:run.compiled[0].failures??0};
  };
  const reactive=await runDbtEvidenceAgent(c.initial.manifest,c.initial.results,observer,{budget:2,timeoutMs:30000});
  const coverage=await runCoverageAgent(c.initial.manifest,c.initial.results,observer);
  const summarize=out=>({state:out.state,checks:out.observations.map(o=>o.test),
   detected:out.observations.filter(o=>o.status==='fail').map(o=>o.test)});
  const fixed={state:failures.length?'review':'abstain',checks:boundary,detected:failures};
  rows.push({scenario:c.scenario,referenceFailures:failures,reactive:summarize(reactive),coverage:summarize(coverage),fixed});
 }
 const metrics=Object.fromEntries(['reactive','coverage','fixed'].map(policy=>[policy,{
  followupChecks:rows.reduce((n,r)=>n+r[policy].checks.length,0),
  observedFailedBoundaries:rows.reduce((n,r)=>n+r[policy].detected.length,0),
  referenceFailedBoundaries:rows.reduce((n,r)=>n+r.referenceFailures.length,0),
  casesWithAllFailedBoundariesObserved:rows.filter(r=>r.referenceFailures.every(id=>r[policy].detected.includes(id))).length
 }]));
 return {scope:'Counterfactual policy replay over actual dbt observations. Fixed policy runs both checks. Counts exclude the shared initial invocation. Reference is the two checked boundaries, not causal ground truth. Clean cases count as vacuously covered.',metrics,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,...args]=process.argv.slice(2);
 if(mode==='capture'&&args.length===3){
  const [python,scratch,out]=args,bundle=await capture(python,scratch);
  bundle.replay=await replay(bundle);
  await writeFile(out,JSON.stringify(bundle,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify(bundle.replay.metrics,null,2));
 }else if(mode==='verify'&&args.length===1){
  const bundle=JSON.parse(await readFile(args[0],'utf8')),result=await replay(bundle);
  if(digest(result)!==digest(bundle.replay))throw Error('Replay mismatch');
  console.log(JSON.stringify(result.metrics,null,2));
 }else throw Error('Usage: node dbt-boundary-study.mjs capture python scratch new.json | verify bundle.json');
}
