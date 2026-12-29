import {parentPort,workerData} from 'node:worker_threads';
import {fixture,fixtures} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';
const {contract,tool,maxQueries}=workerData;
parentPort.postMessage({type:'ready'});
try{
 const sqlTool=tool.startsWith('jaffle ')?await (await import('./jaffle-tool.mjs')).openJaffleTool(tool):null;
 const observe=x=>{
  if(sqlTool)return sqlTool.observe(x);
  if(tool==='hang'){for(;;){}}
  if(tool==='throw')throw Error('Simulated tool failure');
  if(tool==='nonfinite')return NaN;
  if(!fixtures.includes(tool))throw Error('Unknown local tool');
  return fixture(contract,tool,x);
 };
 let result;
 try{result=runDiagnosticAgent(contract,observe,{maxQueries});}
 finally{if(sqlTool)sqlTool.close();}
 parentPort.postMessage({type:'result',result});
}catch(error){
 parentPort.postMessage({type:'failure',reason:String(error.message||error)});
}
