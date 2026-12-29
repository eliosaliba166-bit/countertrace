import {mkdir,writeFile,copyFile,open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeBlindStudy,scoreBlindStudy} from './blind-study.mjs';
async function json(path){
 const file=await open(path,'r');
 try{
  const before=await file.stat();if(!before.isFile()||before.size>2*1024*1024)throw Error('Expected a JSON file up to 2 MiB');
  const b=Buffer.alloc(before.size+1);let n=0;
  while(n<b.length){const r=await file.read(b,n,b.length-n,n);if(!r.bytesRead)break;n+=r.bytesRead;}
  const after=await file.stat();if(n!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs)
   throw Error('File changed during read');
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(0,n)));
 }finally{await file.close();}
}
try{
 const [command,...args]=process.argv.slice(2);
 if(command==='generate'&&args.length>=1&&args.length<=2){
  if(args[1]!==undefined&&!/^\d+$/.test(args[1]))throw Error('Invalid seed');
  const study=makeBlindStudy(args[1]===undefined?492731:Number(args[1])),out=resolve(args[0]);
  await mkdir(out); // Refuse to overwrite any existing directory.
  const participant=join(out,'participant'),facilitator=join(out,'facilitator');
  await mkdir(participant);await mkdir(facilitator);
  await copyFile(fileURLToPath(new URL('./blind-study.html',import.meta.url)),join(participant,'study.html'),constants.COPYFILE_EXCL);
  for(const p of study.packets)await writeFile(join(participant,'packet-'+['A','B','C'][p.slot]+'.json'),JSON.stringify(p,null,2)+'\n',{flag:'wx'});
  await writeFile(join(facilitator,'key.json'),JSON.stringify(study.key,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({created:out,scope:'Keep facilitator/key.json separate from participant materials.'}));
 }else if(command==='score'&&args.length>=2&&args.length<=1001){
  const key=await json(args[0]),sessions=[];
  for(const path of args.slice(1))sessions.push(await json(path));
  console.log(JSON.stringify(scoreBlindStudy(key,sessions),null,2));
 }else throw Error('Usage: node blind-study-cli.mjs generate <new-directory> [seed] | score <key.json> <result.json> ...');
}catch(error){console.error(error.message);process.exitCode=2;}
