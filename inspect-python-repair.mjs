import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateRepairInputs,assessRepair} from './repair-assessment.mjs';
const [python,original,candidate,specPath]=process.argv.slice(2);
try{
 if(!python||!original||!candidate||!specPath)throw Error(
  'Usage: node inspect-python-repair.mjs <trusted-python> <trusted-original.py> <trusted-candidate.py> <spec.json>');
 const spec=JSON.parse(await readFile(resolve(specPath),'utf8'));
 if(!Number.isFinite(spec.scale)||!Number.isFinite(spec.offset??0))throw Error('Invalid contract');
 validateRepairInputs(spec.inputs,spec.holdoutInputs);
 const env={};for(const key of ['SystemRoot','WINDIR'])if(process.env[key])env[key]=process.env[key];
 // Each subprocess receives a bounded request. Use a local temporary-free
 // worker invocation through stdin instead of writing a modified spec file.
 const worker=fileURLToPath(new URL('./python-batch-worker.py',import.meta.url));
 const run=(module,inputs)=>{
  const child=spawnSync(resolve(python),['-I','-B',worker,resolve(module)],{
   input:JSON.stringify({inputs,minimize:false}),encoding:'utf8',env,timeout:15000,
   maxBuffer:1024*1024,windowsHide:true,shell:false
  });
  if(child.error||child.status!==0)throw Error('Python evaluation failed: '+
   (child.error?.message||child.stderr||'worker exited').slice(0,500));
  return JSON.parse(child.stdout).runs;
 };
 const {reviewBatchEvidence}=await import('./batch-panel.mjs');
 const evaluate=(module,inputs)=>{
  const runs=run(module,inputs),panel=reviewBatchEvidence(runs,{scale:spec.scale,offset:spec.offset??0});
  return {state:panel.roles.arbiter.state,calls:runs.length,report:panel.report};
 };
 const evidence={
  original:evaluate(original,spec.inputs),originalHoldout:evaluate(original,spec.holdoutInputs),
  candidate:evaluate(candidate,spec.inputs),candidateHoldout:evaluate(candidate,spec.holdoutInputs)
 };
 console.log(JSON.stringify(assessRepair(evidence),null,2));
}catch(error){console.error(String(error.message||error));process.exitCode=1;}
