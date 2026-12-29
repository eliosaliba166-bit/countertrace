import {Worker} from 'node:worker_threads';
import {fixtures,createContract} from './core.mjs';
const sqlTools=['jaffle upstream','jaffle scale mutation','jaffle rounding mutation'];
const tools=new Set([...fixtures,...sqlTools,'throw','nonfinite','hang']);
let active=0;
export async function runIsolatedDiagnostic(contract,tool,{timeoutMs=1000,maxQueries=16}={}){
 if(!tools.has(tool))throw Error('Unknown isolated tool');
 if(!Number.isInteger(timeoutMs)||timeoutMs<50||timeoutMs>5000)throw Error('Invalid timeout');
 if(!Number.isInteger(maxQueries)||maxQueries<1||maxQueries>100)throw Error('Invalid query limit');
 if(sqlTools.includes(tool))contract=createContract({scale:.01,offset:0,min:0,max:3000});
 if(active>=2)return {state:'busy',reason:'Local worker capacity reached'};
 active++;
 let worker;
 try{
  worker=new Worker(new URL('./isolated-worker.mjs',import.meta.url),{
   workerData:{contract,tool,maxQueries},env:{},execArgv:[],
   resourceLimits:{maxOldGenerationSizeMb:64,stackSizeMb:4}
  });
 }catch(error){active--;return {state:'worker-error',reason:String(error.message||error)};}
 return new Promise(resolve=>{
  let settled=false,started=false;
  const finish=async result=>{
   if(settled)return;
   settled=true;clearTimeout(timer);
   try{await worker.terminate();}catch{}
   active--;resolve({...result,started});
  };
  let timer=setTimeout(()=>finish({state:'startup-timeout',reason:'Worker did not become ready'}),5000);
  worker.on('message',message=>{
   if(message.type==='ready'&&!started){
    started=true;clearTimeout(timer);
    timer=setTimeout(()=>finish({state:'timeout',reason:'Tool execution exceeded its deadline'}),timeoutMs);
   }else if(message.type==='result'&&started)finish({state:'done',result:message.result});
   else if(message.type==='failure')finish({state:'worker-error',reason:message.reason});
  });
  worker.on('error',error=>finish({state:'worker-error',reason:String(error.message||error)}));
  worker.on('exit',code=>finish({state:'worker-error',reason:'Worker exited before returning a result ('+code+')'}));
 });
}
