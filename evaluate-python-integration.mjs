import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const python=process.argv[2];
if(!python)throw Error('Pass the trusted Python executable with pandas installed');
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const run=(module,spec='python-batch-spec.json',flags=[])=>{
 const result=spawnSync(process.execPath,[path('inspect-python-batch.mjs'),resolve(python),
  path(module),path(spec),...flags],{encoding:'utf8',timeout:20000,maxBuffer:1024*1024,windowsHide:true});
 if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr);
 return JSON.parse(result.stdout);
};
const native=run('python-pandas-example.py'),scalar=run('python-pandas-scalar-example.py');
const reduced=run('python-pandas-example.py','python-batch-long-spec.json',['--minimize']);
assert.equal(scalar.state,'complete');
assert.equal(scalar.report.violations.length,0);
const summarize=r=>({state:r.state,calls:r.calls,observations:r.report.count,
 status:r.report.status,violations:r.report.violations,conflicts:r.report.conflicts.length,
 unstableRuns:r.report.unstableRuns.length,reviewRoles:r.roles});
const evidence={scope:'Actual trusted local Python modules using installed pandas. Native behavior can vary by version. The scalar fallback is a local example, not an upstream change.',
 native:summarize(native),scalar:summarize(scalar),
 reduced:{state:reduced.state,calls:reduced.calls,reduction:reduced.reduction}};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(path('PYTHON-INTEGRATION-EVIDENCE.json'),JSON.stringify(evidence,null,2)+'\n');
