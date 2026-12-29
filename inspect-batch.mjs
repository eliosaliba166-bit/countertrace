import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {probeBatch,minimizeBatchWitness} from './batch.mjs';
const [modulePath,specPath]=process.argv.slice(2);
try{
 if(!modulePath||!specPath)throw Error('Usage: node inspect-batch.mjs ./trusted-module.mjs ./batch-input.json');
 const spec=JSON.parse(await readFile(resolve(specPath),'utf8'));
 if(!spec||!Number.isFinite(spec.scale)||!Number.isFinite(spec.offset??0))throw Error('Invalid contract');
 // The operator explicitly chooses this trusted local module. It executes
 // with the permissions of this process.
 const module=await import(pathToFileURL(resolve(modulePath)).href);
 if(typeof module.transformBatch!=='function')throw Error('Module must export transformBatch(inputs)');
 const report=probeBatch(module.transformBatch,spec.inputs,{scale:spec.scale,offset:spec.offset??0});
 const witness=report.report?.status==='Context-dependent behavior observed'?
  minimizeBatchWitness(module.transformBatch,spec.inputs):null;
 console.log(JSON.stringify({contract:{scale:spec.scale,offset:spec.offset??0},report,witness},null,2));
}catch(error){
 console.error(String(error.message||error));process.exitCode=1;
}
