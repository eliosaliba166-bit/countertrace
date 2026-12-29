import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
const python=process.argv[2];
if(!python)throw Error('Pass a trusted Python executable with pandas and NumPy installed');
const env={};for(const key of ['SystemRoot','WINDIR'])if(process.env[key])env[key]=process.env[key];
const worker=fileURLToPath(new URL('./python-performance.py',import.meta.url));
const child=spawnSync(resolve(python),['-I','-B',worker],{
 encoding:'utf8',env,timeout:120000,maxBuffer:1024*1024,windowsHide:true,shell:false});
if(child.error||child.status!==0)throw Error(child.error?.message||child.stderr);
const result=JSON.parse(child.stdout);
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./PYTHON-PERFORMANCE-EVALUATION.json',import.meta.url),
 JSON.stringify(result,null,2)+'\n');
