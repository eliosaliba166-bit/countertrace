import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join,relative,sep} from 'node:path';
const root=fileURLToPath(new URL('./',import.meta.url));
async function list(dir=root){
 const result=[];
 for(const e of await readdir(dir,{withFileTypes:true})){
  const p=join(dir,e.name),rel=relative(root,p).split(sep).join('/');
  if(e.isSymbolicLink())throw Error('Symbolic links are unsupported');
  if(e.isDirectory())result.push(...await list(p));
  else if(e.isFile()&&rel!=='RUNTIME-MANIFEST.json')result.push(rel);
 }
 return result.sort();
}
const entries=[];
for(const path of await list()){
 const sha256=createHash('sha256').update(await readFile(join(root,path))).digest('hex');
 entries.push({path,sha256});
}
const expected=JSON.parse(await readFile(join(root,'RUNTIME-MANIFEST.json'),'utf8'));
if(expected.algorithm!=='sha256'||JSON.stringify(entries)!==JSON.stringify(expected.entries)){
 console.error('Runtime inventory mismatch');process.exitCode=1;
}else console.log('Verified runtime inventory of '+entries.length+' files');
