// Runs only the bundled synthetic project in a newly created scratch folder.
// Requires a local Python with dbt-core 1.10.0 and dbt-sqlite 1.10.0.
import {cp,mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {spawnSync,execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const source=fileURLToPath(new URL('./dbt-lab/',import.meta.url));
export const labScenarios=['clean','staging-scale','orders-scale','duplicate-orders','dual-scale','missing-order','compensating'];
export async function prepareDbtLab(python,scratch,scenario){
 if(!labScenarios.includes(scenario))throw Error('Unknown lab scenario');
 const root=await mkdtemp(join(resolve(scratch),'countertrace-dbt-'));
 const project=join(root,'project'),data=join(root,'data'),home=join(root,'home'),temp=join(root,'tmp');
 await cp(source,project,{recursive:true});
 for(const d of [data,home,temp])await mkdir(d);
 const env={SystemRoot:process.env.SystemRoot||'C:\\Windows',WINDIR:process.env.WINDIR||'C:\\Windows',
  PATH:dirname(resolve(python)),HOME:home,USERPROFILE:home,TEMP:temp,TMP:temp,
  COUNTERTRACE_DB_FILE:join(data,'main.db'),COUNTERTRACE_DB_DIR:data,
  DBT_SEND_ANONYMOUS_USAGE_STATS:'false',DBT_USE_COLORS:'false',DBT_PARTIAL_PARSE:'false',
  DBT_LOG_PATH:join(root,'logs')};
 const argv=args=>['-I','-c','from dbt.cli.main import cli; cli()',...args,
   '--project-dir',project,'--profiles-dir',project,'--vars',JSON.stringify({scenario})];
 function command(args,allowed=[0]){
  const p=spawnSync(resolve(python),argv(args),
   {cwd:project,env,encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024,windowsHide:true});
  if(p.error||!allowed.includes(p.status))throw Error('dbt '+args[0]+' failed: '+
   String(p.error?.message||p.stdout||p.stderr).slice(-2500));
  return {exitCode:p.status,stdout:p.stdout};
 }
 function commandAsync(args,{signal}={},allowed=[0]){
  return new Promise((resolveCommand,reject)=>{
   execFile(resolve(python),argv(args),{cwd:project,env,encoding:'utf8',timeout:120000,
    maxBuffer:16*1024*1024,windowsHide:true,signal},(error,stdout,stderr)=>{
    const code=error?error.code:0;
    if(!allowed.includes(code))return reject(Error('dbt '+args[0]+' failed: '+String(error?.message||stdout||stderr).slice(-1000)));
    resolveCommand({exitCode:code,stdout});
   });
  });
 }
 const artifact=async name=>JSON.parse(await readFile(join(project,'target',name),'utf8'));
 const artifactRecord=async name=>{
  const bytes=await readFile(join(project,'target',name));
  return {data:JSON.parse(bytes),sha256:createHash('sha256').update(bytes).digest('hex')};
 };
 command(['seed']);command(['run']);
 return {root,project,command,commandAsync,artifact,artifactRecord};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [python,scratch,scenario='clean']=process.argv.slice(2);
 if(!python||!scratch)throw Error('Usage: node run-dbt-lab.mjs python-executable scratch-directory [scenario]');
 const lab=await prepareDbtLab(python,scratch,scenario);
 const result=lab.command(['test','--select','orders_match_raw','raw_valid'],[0,1]);
 const manifest=await lab.artifact('manifest.json'),run=await lab.artifact('run_results.json');
 console.log(JSON.stringify({root:lab.root,testExit:result.exitCode,
  invocationMatches:manifest.metadata.invocation_id===run.metadata.invocation_id,
  nodes:Object.keys(manifest.nodes).filter(k=>k.startsWith('test.shop.')),
  results:run.results.map(r=>({id:r.unique_id,status:r.status}))},null,2));
}
