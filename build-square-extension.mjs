import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {productCases} from './product-lab-cases.mjs';
const [mode,python,deps]=process.argv.slice(2);
if(!['--write','--verify'].includes(mode)||!python||!deps)throw Error('Pass --write|--verify <python> <sqlglot-target>');
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const p=spawnSync(python,['-I',fileURLToPath(new URL('sql-boundary-candidates-v5.py',import.meta.url)),'--deps',deps],
 {input:JSON.stringify(productCases.map(c=>c[1])),encoding:'utf8',timeout:60000,maxBuffer:10*1024*1024,windowsHide:true});
if(p.error||p.status!==0)throw Error('Plan generation failed');
const plans=JSON.parse(p.stdout),artifact={scope:'Fixed SQL expressions. Suggestions only.',
 sources:Object.fromEntries(['build-square-extension.mjs','product-lab-cases.mjs','sql-boundary-candidates-v5.py'].map(n=>[n,sha(read(n))])),
 plans:Object.fromEntries(productCases.map(([id],i)=>[id,plans[i].pairs.slice(0,16)]))};
const url=new URL('SQUARE-EXTENSION-PLANS.json',import.meta.url),data=JSON.stringify(artifact,null,2)+'\n';
if(mode==='--write')writeFileSync(url,data,{flag:'wx'});
else if(readFileSync(url,'utf8')!==data)throw Error('Square plans differ');
console.log('Verified '+productCases.length+' square extension plans');
