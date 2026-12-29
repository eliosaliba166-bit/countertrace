import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {sqlCases} from './two-column-sql.mjs';
const [mode,python,deps]=process.argv.slice(2);
if(!['--write','--verify'].includes(mode)||!python||!deps)throw Error('Pass --write|--verify <python> <sqlglot-target>');
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const result=spawnSync(python,['-I',fileURLToPath(new URL('sql-boundary-candidates-v2.py',import.meta.url)),'--deps',deps],
 {input:JSON.stringify(sqlCases.map(c=>c[1])),encoding:'utf8',maxBuffer:20*1024*1024,timeout:60000,windowsHide:true});
if(result.error||result.status!==0)throw Error('SQLGlot plan generation failed');
const plans=JSON.parse(result.stdout);
const artifact={scope:'SQLGlot-derived candidate pairs for fixed local SQL scenarios. Suggestions are not executed during generation.',
 sources:Object.fromEntries(['build-sql-aware-plans.mjs','sql-boundary-candidates-v2.py','two-column-sql.mjs'].map(n=>[n,sha(read(n))])),
 plans:Object.fromEntries(sqlCases.map(([id],i)=>[id,{recognizedPredicates:plans[i].recognizedPredicates,pairs:plans[i].pairs.slice(0,16)}]))};
const url=new URL('SQL-AWARE-PLANS.json',import.meta.url),data=JSON.stringify(artifact,null,2)+'\n';
if(mode==='--write')writeFileSync(url,data,{flag:'wx'});
else if(readFileSync(url,'utf8')!==data)throw Error('SQL-aware plans differ');
console.log('Verified '+sqlCases.length+' fixed scenario plans');
