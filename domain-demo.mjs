import {Worker} from 'node:worker_threads';
let inFlight=null;
// The fixed bundled example is identical for every caller. Concurrent requests
// share one execution; a later request starts a new verification.
async function execute(){
 let worker;
 try{
  worker=new Worker(new URL('./domain-demo-worker.mjs',import.meta.url),{
   env:{},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:128,stackSizeMb:4}});
  return await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Local verification deadline exceeded')),10000);
   worker.once('message',m=>{clearTimeout(timer);m.error?reject(Error(m.error)):resolve(m.result);});
   worker.once('error',e=>{clearTimeout(timer);reject(e);});
   worker.once('exit',code=>{clearTimeout(timer);reject(Error('Worker exited before reporting '+code));});
  });
 }finally{if(worker)await worker.terminate();}
}
export async function runDomainDemo(){
 if(inFlight)return {...await inFlight,execution:{shared:true}};
 const task=execute();inFlight=task;
 try{return {...await task,execution:{shared:false}};}
 finally{if(inFlight===task)inFlight=null;}
}
