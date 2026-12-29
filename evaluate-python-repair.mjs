import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const python=process.argv[2];
if(!python)throw Error('Pass a trusted Python executable with pandas installed');
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const run=candidate=>{
 const child=spawnSync(process.execPath,[path('inspect-python-repair.mjs'),resolve(python),
  path('python-pandas-example.py'),path(candidate),path('python-repair-spec.json')],
  {encoding:'utf8',timeout:70000,maxBuffer:1024*1024,windowsHide:true});
 if(child.error||child.status!==0)throw Error(child.error?.message||child.stderr);
 return JSON.parse(child.stdout);
};
const evidence={scope:'Actual local pandas execution with manually supplied candidates. Separate samples are declared in python-repair-spec.json. No candidate was applied.',
 assessment:run('python-pandas-scalar-example.py'),vectorAssessment:run('python-pandas-vector-example.py')};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(path('PYTHON-REPAIR-EVIDENCE.json'),JSON.stringify(evidence,null,2)+'\n');
