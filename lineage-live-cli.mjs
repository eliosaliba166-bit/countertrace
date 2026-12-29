import {readFile,stat} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {resolve} from 'node:path';
const [specPath,adapter,budget='40',seed='0',probes='4']=process.argv.slice(2);
try{
 if(!specPath||!adapter)throw Error('Usage: node lineage-live-cli.mjs spec.json trusted-adapter.mjs [maxCalls] [seed] [freshProbes]');
 if((await stat(specPath)).size>4*1024*1024)throw Error('Input exceeds 4 MiB');
 const spec=JSON.parse(await readFile(specPath,'utf8'));
 const worker=new Worker(new URL('./lineage-live-worker.mjs',import.meta.url),{
  workerData:{spec,adapter:resolve(adapter),options:{maxCalls:Number(budget),seed:Number(seed),freshProbes:Number(probes)}},
  env:{},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:128,stackSizeMb:4}});
 const result=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Local adapter deadline exceeded')),10000);
  worker.once('message',message=>{clearTimeout(timer);message.error?reject(Error(message.error)):resolve(message.result);});
  worker.once('error',e=>{clearTimeout(timer);reject(e);});
  worker.once('exit',code=>{clearTimeout(timer);reject(Error('Worker exited before reporting '+code));});
 }).finally(()=>worker.terminate());
 console.log(JSON.stringify(result,null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
