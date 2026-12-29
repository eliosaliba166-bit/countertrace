import {readFile,stat} from 'node:fs/promises';
import {planDeclaredProbes} from './declared-probe-planner.mjs';
if(process.argv.length!==3)throw Error('Usage: node plan-declared-probes.mjs study.json');
const path=process.argv[2],info=await stat(path);
if(!info.isFile()||info.size>65536)throw Error('Expected a JSON file of at most 64 KiB');
const spec=JSON.parse(await readFile(path,'utf8'));
console.log(JSON.stringify(planDeclaredProbes(spec),null,2));
