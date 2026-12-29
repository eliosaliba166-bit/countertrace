import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviewBatchEvidence} from './batch-panel.mjs';
const [python,modulePath,specPath,...flags]=process.argv.slice(2);
try{
 if(!python||!modulePath||!specPath)throw Error(
  'Usage: node inspect-python-batch.mjs <trusted-python-executable> <trusted-module.py> <spec.json> [--minimize] [--runs-only]');
 if(flags.some(f=>!['--minimize','--runs-only'].includes(f)))throw Error('Unknown option');
 const spec=JSON.parse(await readFile(resolve(specPath),'utf8'));
 if(!spec||!Number.isFinite(spec.scale)||!Number.isFinite(spec.offset??0)||
  !Array.isArray(spec.inputs)||spec.inputs.length<2||spec.inputs.length>12||
  spec.inputs.some(x=>!Number.isFinite(x)))throw Error('Invalid batch contract or inputs');
 const worker=fileURLToPath(new URL('./python-batch-worker.py',import.meta.url));
 const env={};
 for(const key of ['SystemRoot','WINDIR'])if(process.env[key])env[key]=process.env[key];
 const child=spawnSync(resolve(python),['-I','-B',worker,resolve(modulePath)],{
  input:JSON.stringify({inputs:spec.inputs,minimize:flags.includes('--minimize')}),encoding:'utf8',env,timeout:15000,
  maxBuffer:1024*1024,windowsHide:true,shell:false
 });
 if(child.error)throw Error(child.error.message);
 if(child.status!==0)throw Error('Python worker failed: '+(child.stderr||'no detail').slice(0,500));
 const {runs,reduction,calls}=JSON.parse(child.stdout);
 if(flags.includes('--runs-only')){console.log(JSON.stringify(runs.map(({inputs,outputs})=>({inputs,outputs})),null,2));}
 else{
 const {report,roles}=reviewBatchEvidence(runs,{scale:spec.scale,offset:spec.offset??0});
 console.log(JSON.stringify({scope:'Trusted local Python module executed with local process permissions.',
  state:reduction?.state==='abstain'?'abstain':roles.arbiter.state,
  calls,report,roles,runs,reduction},null,2));
 }
}catch(error){
 console.error(String(error.message||error));process.exitCode=1;
}
