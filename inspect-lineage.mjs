import {readFile,stat} from 'node:fs/promises';
import {auditLineage,lineageExample} from './lineage.mjs';
import {assessLineage} from './lineage-agent.mjs';
const path=process.argv[2];
if(!path){console.error('Usage: node inspect-lineage.mjs file.json | --example');process.exitCode=1;}
else{
 try{
  let spec;
  if(path==='--example')spec=lineageExample();
  else{if((await stat(path)).size>4*1024*1024)throw Error('File exceeds 4 MiB');spec=JSON.parse(await readFile(path,'utf8'));}
  console.log(JSON.stringify({audit:auditLineage(spec),assessment:assessLineage(spec)},null,2));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
