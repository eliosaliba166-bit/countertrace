import {Worker} from 'node:worker_threads';
import {incidentScenarios} from './incident-scenarios.mjs';
const inFlight=new Map();
async function execute(scenario){
 // Explicitly setting execArgv to [] drops permission mode in Node workers.
 // Preserve the parent's permission flags when enabled and fail closed if
 // they came from an unsupported configuration.
 const permissionArgs=process.permission?process.execArgv.filter(arg=>
  arg==='--permission'||arg==='--experimental-permission'||arg.startsWith('--allow-')||arg.startsWith('--deny-')):[];
 if(process.permission&&!permissionArgs.some(arg=>arg==='--permission'||arg==='--experimental-permission'))
  throw Error('Permission mode must be configured with command-line flags');
 const worker=new Worker(new URL('./incident-worker.mjs',import.meta.url),{
  workerData:{scenario,requirePermissions:!!process.permission},
  env:{},execArgv:permissionArgs,resourceLimits:{maxOldGenerationSizeMb:128,stackSizeMb:4}});
 try{
  return await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Incident review deadline exceeded')),10000);
   worker.once('message',m=>{clearTimeout(timer);m.error?reject(Error(m.error)):resolve(m.result);});
   worker.once('error',e=>{clearTimeout(timer);reject(e);});
   worker.once('exit',code=>{clearTimeout(timer);reject(Error('Worker exited before reporting '+code));});
  });
 }finally{await worker.terminate();}
}
export async function runIncidentDemo(scenario='scale'){
 if(!incidentScenarios.includes(scenario))throw Error('Unknown incident scenario');
 if(inFlight.has(scenario))return inFlight.get(scenario);
 const task=execute(scenario);inFlight.set(scenario,task);
 try{return await task;}finally{if(inFlight.get(scenario)===task)inFlight.delete(scenario);}
}
