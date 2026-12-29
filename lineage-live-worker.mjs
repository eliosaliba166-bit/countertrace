import {parentPort,workerData} from 'node:worker_threads';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {verifyLineageLive} from './verify-lineage-live.mjs';
import {verifyLineageDomain} from './verify-lineage-domain.mjs';
try{
 const mod=await import(pathToFileURL(resolve(workerData.adapter)).href);
 if(typeof mod.createObserver!=='function')throw Error('Adapter must export createObserver()');
 const tool=await mod.createObserver();
 if(!tool||typeof tool.observe!=='function')throw Error('Adapter must return observe(stage, input)');
 let result;
 try{result=workerData.mode==='domain'?verifyLineageDomain(workerData.spec,tool.observe.bind(tool),workerData.domains,workerData.options):
  verifyLineageLive(workerData.spec,tool.observe.bind(tool),workerData.options);}
 finally{if(typeof tool.close==='function')await tool.close();}
 parentPort.postMessage({result});
}catch(error){parentPort.postMessage({error:String(error.message||error)});}
