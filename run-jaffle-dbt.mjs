import {cp,mkdir,mkdtemp,readFile,writeFile,copyFile} from 'node:fs/promises';
import {spawnSync,execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runDbtEvidenceAgent} from './dbt-sqlite-agent.mjs';
const root=fileURLToPath(new URL('./',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blobs={
 'LICENSE':'8dada3edaf50dbc082c9a125058f25def75e625a',
 'models-orders.sql':'cbb293491182131b5f630e619bcb74a70f08deda',
 'models-staging-stg_orders.sql':'a654dcb9474a783aa8cb0aee566e87d9ad185421',
 'models-staging-stg_payments.sql':'700cf7f4f657b7c42c679699d0005f97cec52f4b',
 'seeds-raw_orders.csv':'7c2be078882c545e662356f865c0d3ca03060a80',
 'seeds-raw_payments.csv':'a587baab5955d158a8892e0f79c3ace43d372828'};
export const jaffleScenarios=['clean','staging-scale','orders-scale','dual-scale','compensating','compensating-upstream'];
export async function runJaffleDbt(python,scratch,scenario){
 if(!jaffleScenarios.includes(scenario))throw Error('Unknown scenario');
 const vendor=join(root,'vendor','jaffle-shop');
 for(const [name,expected] of Object.entries(blobs)){
  const b=await readFile(join(vendor,name));
  const actual=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  if(actual!==expected)throw Error('Upstream blob mismatch '+name);
 }
 const dir=await mkdtemp(join(resolve(scratch),'countertrace-jaffle-'));
 const project=join(dir,'project'),data=join(dir,'data'),home=join(dir,'home'),temp=join(dir,'tmp');
 await cp(join(root,'dbt-jaffle-lab'),project,{recursive:true});
 for(const d of [data,home,temp,join(project,'models'),join(project,'seeds')])await mkdir(d);
 await copyFile(join(root,'dbt-lab','profiles.yml'),join(project,'profiles.yml'));
 const mapping={'models-orders.sql':'models/orders.sql','models-staging-stg_orders.sql':'models/stg_orders.sql',
  'models-staging-stg_payments.sql':'models/stg_payments.sql','seeds-raw_orders.csv':'seeds/raw_orders.csv',
  'seeds-raw_payments.csv':'seeds/raw_payments.csv'};
 for(const [src,dst] of Object.entries(mapping))await copyFile(join(vendor,src),join(project,dst));
 async function replace(path,from,to){
  const p=join(project,path),s=await readFile(p,'utf8');
  if(s.split(from).length!==2)throw Error('Mutation anchor mismatch '+path);
  await writeFile(p,s.replace(from,to));
 }
 if(['staging-scale','dual-scale','compensating','compensating-upstream'].includes(scenario))
  await replace('models/stg_payments.sql','amount / 100','amount / 10');
 if(['orders-scale','dual-scale','compensating','compensating-upstream'].includes(scenario)){
  const op=scenario==='orders-scale'?'* 10':scenario==='dual-scale'?'* 2':'/ 10';
  await replace('models/orders.sql','order_payments.total_amount as amount','order_payments.total_amount '+op+' as amount');
 }
 const env={SystemRoot:process.env.SystemRoot||'C:\\Windows',WINDIR:process.env.WINDIR||'C:\\Windows',
  PATH:dirname(resolve(python)),HOME:home,USERPROFILE:home,TEMP:temp,TMP:temp,
  COUNTERTRACE_DB_FILE:join(data,'main.db'),COUNTERTRACE_DB_DIR:data,
  DBT_SEND_ANONYMOUS_USAGE_STATS:'false',DBT_USE_COLORS:'false',DBT_PARTIAL_PARSE:'false',DBT_LOG_PATH:join(dir,'logs')};
 const argv=args=>['-I','-c','from dbt.cli.main import cli; cli()',...args,'--project-dir',project,'--profiles-dir',project];
 function command(args,allowed=[0]){
  const p=spawnSync(resolve(python),argv(args),{cwd:project,env,encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024,windowsHide:true});
  if(p.error||!allowed.includes(p.status))throw Error('dbt '+args[0]+': '+String(p.error?.message||p.stdout||p.stderr).slice(-2500));
 }
 function asyncCommand(args,signal){
  return new Promise((ok,fail)=>execFile(resolve(python),argv(args),
   {cwd:project,env,encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024,windowsHide:true,signal},
   (e,stdout,stderr)=>e&&e.code!==1?fail(Error(String(e.message||stderr).slice(-1000))):ok()));
 }
 async function artifacts(){
  const [mb,rb]=await Promise.all(['manifest.json','run_results.json'].map(n=>readFile(join(project,'target',n))));
  const manifest=JSON.parse(mb),results=JSON.parse(rb);
  if(manifest.metadata.invocation_id!==results.metadata.invocation_id)throw Error('Invocation mismatch');
  const record={invocationId:manifest.metadata.invocation_id,manifestSha256:sha(mb),runResultsSha256:sha(rb),
   dbtVersion:manifest.metadata.dbt_version,adapter:manifest.metadata.adapter_type,
   results:results.results.map(r=>({id:r.unique_id,status:r.status,failures:r.failures??null,
    compiledSqlSha256:typeof manifest.nodes[r.unique_id]?.compiled_code==='string'?sha(manifest.nodes[r.unique_id].compiled_code):null}))};
  return {manifest,results,record};
 }
 command(['seed']);command(['run']);
 command(['test','--select','orders_match_raw','raw_valid',...(scenario==='compensating-upstream'?['staging_matches_raw']:[])],[0,1]);
 const initial=await artifacts(),runs=[initial.record];
 const observe=async(test,{signal})=>{
  if(!['test.shop.staging_matches_raw','test.shop.orders_match_stage'].includes(test))throw Error('Disallowed test');
  await asyncCommand(['test','--select',test.slice('test.shop.'.length)],signal);
  const a=await artifacts();runs.push(a.record);
  const r=a.results.results[0];
  if(a.results.results.length!==1||r.unique_id!==test||!['pass','fail'].includes(r.status))throw Error('Unexpected test result');
  return {test,status:r.status,runId:a.record.invocationId,violations:r.failures??0};
 };
 const outcome=await runDbtEvidenceAgent(initial.manifest,initial.results,observe,{budget:3,timeoutMs:30000});
 return {scenario,runs,outcome};
}
