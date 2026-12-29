import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {contracts,diagnose} from './core.mjs';
const [modulePath,contract]=process.argv.slice(2);
if(!modulePath||!Object.hasOwn(contracts,contract||'')){
 console.error('Usage: node inspect.mjs ./trusted-pipeline.mjs temperature|mass|volume');
 process.exitCode=1;
}else{
 // Only import a module explicitly supplied by the local operator.
 const pipeline=await import(pathToFileURL(resolve(modulePath)).href);
 if(typeof pipeline.transform!=='function')throw Error('Module must export a synchronous transform(x) function');
 const report=diagnose(contracts[contract],pipeline.transform);
 console.log(JSON.stringify({contract,report},null,2));
}
