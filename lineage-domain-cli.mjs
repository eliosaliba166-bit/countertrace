import {readFile,stat} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {resolve} from 'node:path';
const [specPath,adapter,domainPath,budget='10000']=process.argv.slice(2);
try{
 if(!specPath||!adapter||!domainPath)throw Error('Usage: node lineage-domain-cli.mjs spec.json trusted-adapter.mjs domains.json [maxCalls]');
 for(const p of [specPath,domainPath])if((await stat(p)).size>4*1024*1024)throw Error('Input exceeds 4 MiB');
 const spec=JSON.parse(await readFile(specPath,'utf8')),domains=JSON.parse(await readFile(domainPath,'utf8'));
 const worker=new Worker(new URL('./lineage-live-worker.mjs',import.meta.url),{
  workerData:{mode:'domain',spec,domains,adapter:resolve(adapter),options:{maxCalls:Number(budget)}},
  env:{},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:128,stackSizeMb:4}});
 const result=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Local adapter deadline exceeded')),10000);
  worker.once('message',m=>{clearTimeout(timer);m.error?reject(Error(m.error)):resolve(m.result);});
  worker.once('error',e=>{clearTimeout(timer);reject(e);});
  worker.once('exit',code=>{clearTimeout(timer);reject(Error('Worker exited before reporting '+code));});
 }).finally(()=>worker.terminate());
 console.log(JSON.stringify(result,null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
