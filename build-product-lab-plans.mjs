import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {productCases} from './product-lab-cases.mjs';
const [mode,python,deps]=process.argv.slice(2);
if(!['--write','--verify'].includes(mode)||!python||!deps)throw Error('Pass --write|--verify <python> <sqlglot-target>');
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
function plans(file){
 const p=spawnSync(python,['-I',fileURLToPath(new URL(file,import.meta.url)),'--deps',deps],
  {input:JSON.stringify(productCases.map(c=>c[1])),encoding:'utf8',timeout:60000,maxBuffer:10*1024*1024,windowsHide:true});
 if(p.error||p.status!==0)throw Error('Plan generation failed');
 return JSON.parse(p.stdout);
}
const old=plans('sql-boundary-candidates-v2.py'),next=plans('sql-boundary-candidates-v4.py');
const artifact={scope:'Fixed SQL expressions. Plans contain suggestions only.',
 sources:Object.fromEntries(['build-product-lab-plans.mjs','product-lab-cases.mjs','sql-boundary-candidates-v2.py','sql-boundary-candidates-v4.py'].map(n=>[n,sha(read(n))])),
 plans:Object.fromEntries(productCases.map(([id],i)=>[id,{v2:old[i].pairs.slice(0,16),v4:next[i].pairs.slice(0,16)}]))};
const path=new URL('PRODUCT-LAB-PLANS.json',import.meta.url),data=JSON.stringify(artifact,null,2)+'\n';
if(mode==='--write')writeFileSync(path,data,{flag:'wx'});
else if(readFileSync(path,'utf8')!==data)throw Error('Product plans differ');
console.log('Verified '+productCases.length+' product lab plans');
