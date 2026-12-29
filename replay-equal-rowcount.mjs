import {mkdtemp,mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=fileURLToPath(new URL('./',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const blobs={'equal_rowcount.sql':'88e0c6cd7c3348403fa81da1b0f7bc54c47cc398',
 LICENSE:'d807259a04e5f52cfcadc265de60a0959c67bbc3'};
// Each pair is a list of [g,h] group keys. Counts are independent of payload.
export const fixtures={
 equal:{a:[[null,null],[null,null],['x',null]],b:[[null,null],[null,null],['x',null]]},
 unequal:{a:[[null,null],[null,null],['x',null]],b:[[null,null],['x',null]]},
 onlya:{a:[[null,null]],b:[]},
 nonnull:{a:[['x','y'],['x','y']],b:[['x','y'],['x','y']]},
 compound:{a:[['x',null],['x',null],[null,'y']],b:[['x',null],['x',null],[null,'y']]}
};
export function expectedDiff(a,b,columns,legacy){
 const groups=new Map();
 for(const [side,rows] of [['a',a],['b',b]])for(const row of rows){
  const key=row.slice(0,columns),s=JSON.stringify(key);
  if(!groups.has(s))groups.set(s,{key,a:0,b:0});groups.get(s)[side]++;
 }
 let n=0;for(const g of groups.values())
  n+=legacy&&g.key.includes(null)?g.a+g.b:Math.abs(g.a-g.b);
 return n;
}
export async function replayEqualRowcount(python,scratch){
 const vendor=join(root,'vendor','dbt-utils-equal-rowcount');
 const hashes={};
 for(const [file,blob] of Object.entries(blobs)){
  const b=await readFile(join(vendor,file));
  if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==blob)throw Error('Vendor blob mismatch '+file);
  hashes['vendor/dbt-utils-equal-rowcount/'+file]=sha(b);
 }
 for(const file of ['replay-equal-rowcount.mjs','dbt-lab/profiles.yml'])
  hashes[file]=sha(await readFile(join(root,file)));
 const source=await readFile(join(vendor,'equal_rowcount.sql'),'utf8');
 const end=source.indexOf('{% endtest %}');if(end<0)throw Error('Missing wrapper');
 const fixed=source.slice(end+'{% endtest %}'.length);
 const predicate='and (a.{{c}} = b.{{c}} or (a.{{c}} is null and b.{{c}} is null))';
 if(fixed.split(predicate).length!==2)throw Error('Unexpected upstream predicate');
 const legacy=fixed.replace('default__test_equal_rowcount','countertrace_legacy_equal_rowcount')
  .replace(predicate,'and a.{{c}} = b.{{c}}');
 const dir=await mkdtemp(join(resolve(scratch),'countertrace-equal-rowcount-'));
 const project=join(dir,'project'),home=join(dir,'home'),temp=join(dir,'tmp'),data=join(dir,'data');
 for(const d of [project,home,temp,data,...['macros','models','seeds','tests'].map(n=>join(project,n))])
  await mkdir(d);
 await copyFile(join(root,'dbt-lab','profiles.yml'),join(project,'profiles.yml'));
 await writeFile(join(project,'dbt_project.yml'),`name: shop
version: '1.0.0'
config-version: 2
profile: countertrace_lab
models:
  shop:
    +materialized: table
seeds:
  shop:
    +column_types:
      g: text
      h: text
`);
 await writeFile(join(project,'macros','upstream.sql'),fixed+'\n'+legacy);
 for(const side of ['a','b']){
  const lines=['case_id,g,h'];
  for(const [name,fixture] of Object.entries(fixtures))
   for(const [g,h] of fixture[side])lines.push([name,g??'',h??''].join(','));
  await writeFile(join(project,'seeds',side+'.csv'),lines.join('\n')+'\n');
 }
 for(const [name] of Object.entries(fixtures)){
  const cols=name==='compound'?"['g','h']":"['g']";
  for(const side of ['a','b'])
   await writeFile(join(project,'models',side+'_'+name+'.sql'),
    `select g,h from {{ ref('${side}') }} where case_id='${name}'\n`);
  for(const mode of ['fixed','legacy']){
   const macro=mode==='fixed'?'default__test_equal_rowcount':'countertrace_legacy_equal_rowcount';
   await writeFile(join(project,'tests',mode+'_'+name+'.sql'),
    `{{ ${macro}(ref('a_${name}'),ref('b_${name}'),${cols}) }}\n`);
  }
 }
 const env={SystemRoot:process.env.SystemRoot||'C:\\Windows',WINDIR:process.env.WINDIR||'C:\\Windows',
  PATH:dirname(resolve(python)),HOME:home,USERPROFILE:home,TEMP:temp,TMP:temp,
  COUNTERTRACE_DB_FILE:join(data,'main.db'),COUNTERTRACE_DB_DIR:data,
  DBT_SEND_ANONYMOUS_USAGE_STATS:'false',DBT_USE_COLORS:'false',DBT_PARTIAL_PARSE:'false',DBT_LOG_PATH:join(dir,'logs')};
 function run(args,allowed=[0]){
  const p=spawnSync(resolve(python),['-I','-B','-c','from dbt.cli.main import cli; cli()',...args,
   '--project-dir',project,'--profiles-dir',project],{cwd:project,env,encoding:'utf8',timeout:180000,
   maxBuffer:16*1024*1024,windowsHide:true});
  if(p.error||!allowed.includes(p.status))throw Error('dbt '+args[0]+': '+String(p.error?.message||p.stdout||p.stderr).slice(-2500));
 }
 run(['seed']);run(['run']);run(['test'],[0,1]);
 const [mb,rb]=await Promise.all(['manifest.json','run_results.json'].map(n=>readFile(join(project,'target',n))));
 const m=JSON.parse(mb),r=JSON.parse(rb);
 if(m.metadata.invocation_id!==r.metadata.invocation_id)throw Error('Invocation mismatch');
 const results=[];
 for(const [name,f] of Object.entries(fixtures))for(const mode of ['fixed','legacy']){
  const id='test.shop.'+mode+'_'+name,t=r.results.find(x=>x.unique_id===id);
  const expected=expectedDiff(f.a,f.b,name==='compound'?2:1,mode==='legacy');
  if(!t||t.failures!==expected||t.status!==(expected?'fail':'pass'))
   throw Error('Unexpected '+id+' '+JSON.stringify(t?{status:t.status,failures:t.failures,expected}:{missing:true}));
  results.push({id,status:t.status,failures:t.failures,expected,
   compiledSqlSha256:sha(m.nodes[id].compiled_code)});
 }
 return {source:'https://github.com/dbt-labs/dbt-utils/issues/1149',
  scope:'Actual dbt Core with SQLite. Current upstream default macro and a locally reconstructed equality predicate. The report used DuckDB. No historical adapter run or production outcome is claimed.',
  hashes,dbtVersion:m.metadata.dbt_version,adapter:m.metadata.adapter_type,invocationId:m.metadata.invocation_id,
  manifestSha256:sha(mb),runResultsSha256:sha(rb),results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [python,scratch,output]=process.argv.slice(2);
 if(!python||!scratch||!output)throw Error('Usage: node replay-equal-rowcount.mjs python scratch output.json');
 const report=await replayEqualRowcount(python,scratch);
 await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
