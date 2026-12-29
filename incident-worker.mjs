import {parentPort,workerData} from 'node:worker_threads';
try{
 if(workerData.requirePermissions&&!process.permission)throw Error('Worker permission mode was not preserved');
 const {runIncidentStory}=await import('./aggregate-jaffle.mjs');
 parentPort.postMessage({result:runIncidentStory({scenario:workerData.scenario})});
}catch(error){parentPort.postMessage({error:String(error.message||error)});}
