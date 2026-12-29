import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {triageRelational} from './relational-triage.mjs';
import assert from 'node:assert/strict';
const root=new URL('./',import.meta.url);
const hash=b=>createHash('sha256').update(b).digest('hex');
export async function checkPandasJoin(python,deps){
 const script=fileURLToPath(new URL('pandas-join-observations.py',root));
 const env={SystemRoot:process.env.SystemRoot||'C:\\Windows',WINDIR:process.env.WINDIR||'C:\\Windows',
  PATH:dirname(resolve(python)),PYTHONNOUSERSITE:'1'};
 const p=spawnSync(resolve(python),['-I','-B',script,resolve(deps)],{env,encoding:'utf8',timeout:60000,
  maxBuffer:4*1024*1024,windowsHide:true});
 if(p.error||p.status!==0)throw Error('Local pandas execution failed. Check the trusted runtime and dependency directory.');
 const data=JSON.parse(p.stdout),cases=[];
 for(const c of data.cases){
  const reportFor=ids=>triageRelational({orders:c.orders,customers:c.customers,joined:ids.map(rid=>({rid}))});
  if(c.name==='duplicate-parent'){
   assert.equal(c.fixedError,'MergeError');assert.throws(()=>reportFor(c.nativeIds),/duplicate customer/);
   cases.push({name:c.name,nativeIds:c.nativeIds,sqlIds:c.sqlIds,fixedError:c.fixedError,
    assessment:'Outside unique-parent contract. Native merge validation rejects duplicate parents.'});continue;
  }
  const native=reportFor(c.nativeIds),fixed=reportFor(c.fixedIds);
  assert.deepEqual(c.fixedIds,c.sqlIds);
  const findings=native.findings.map(({kind,count})=>({kind,count}));
  if(c.name.startsWith('null-'))assert.ok(findings.some(f=>f.kind==='invalid source included after join'));
  assert.ok(!fixed.findings.some(f=>f.kind==='invalid source included after join'));
  cases.push({name:c.name,nativeIds:c.nativeIds,sqlIds:c.sqlIds,fixedIds:c.fixedIds,
   nativeFindings:findings,fixedFindings:fixed.findings.map(({kind,count})=>({kind,count}))});
 }
 const hashes={};
 for(const name of ['pandas-join-observations.py','pandas-join-check.mjs','relational-triage.mjs'])
  hashes[name]=hash(await readFile(new URL(name,root)));
 return {source:'https://pandas.pydata.org/docs/reference/api/pandas.merge.html',
  scope:'Actual local pandas and SQLite on synthetic records. SQL uses ordinary equality. The declared contract requires non-null unique customer IDs. Filtering null keys and validating many-to-one is a local workaround.',
  versions:{pandas:data.pandas,numpy:data.numpy,sqlite:data.sqlite},hashes,cases};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [python,deps,...flags]=process.argv.slice(2);
 if(!python||!deps)throw Error('Usage: node pandas-join-check.mjs python trusted-deps-directory [--save]');
 const report=await checkPandasJoin(python,deps);
 if(flags.includes('--save'))await writeFile(new URL('./PANDAS-JOIN-EVIDENCE.json',root),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}
