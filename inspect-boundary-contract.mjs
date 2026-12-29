import {readFile} from 'node:fs/promises';
import {planContractCoverage} from './contract-coverage-planner.mjs';
const [mode,...args]=process.argv.slice(2);
const read=async path=>JSON.parse(await readFile(path,'utf8'));
let manifest,results,contract,feedback,maxChecks;
if(mode==='demo'){
 const bundle=await read(new URL('./DBT-BOUNDARY-COVERAGE.json',import.meta.url));
 const item=bundle.cases.find(c=>c.scenario==='compensating');
 ({manifest,results}=item.initial);
 contract=await read(new URL('./example-boundary-contract.json',import.meta.url));
 maxChecks=args[0]===undefined?2:Number(args[0]);
}else if(mode==='files'&&args.length>=3&&args.length<=5){
 [manifest,results,contract]=await Promise.all(args.slice(0,3).map(read));
 feedback=args[3]&&args[3]!=='-'?await read(args[3]):null;
 maxChecks=args[4]===undefined?3:Number(args[4]);
}else throw Error('Usage: node inspect-boundary-contract.mjs demo [maxChecks] | files manifest results contract [feedback-or--] [maxChecks]');
console.log(JSON.stringify(planContractCoverage(manifest,results,contract,feedback,{maxChecks}),null,2));
