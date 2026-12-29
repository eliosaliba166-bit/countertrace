import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join,relative,sep} from 'node:path';
const root=fileURLToPath(new URL('./',import.meta.url));
const manifest='MANIFEST.json';
async function files(dir=root){
 const found=[];
 for(const e of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,e.name), rel=relative(root,path).split(sep).join('/');
  if(rel===manifest)continue;
  if(e.isSymbolicLink())throw Error('Symlink outside package scope: '+rel);
  if(e.isDirectory())found.push(...await files(path));
  else if(e.isFile())found.push(rel);
 }
 return found.sort();
}
async function digest(path){
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(join(root,path)))hash.update(chunk);
 return hash.digest('hex');
}
const entries=[];
for(const path of await files())entries.push({path,sha256:await digest(path)});
if(process.argv.includes('--write')){
 await writeFile(join(root,manifest),JSON.stringify({algorithm:'sha256',entries},null,2)+'\n');
 console.log('Wrote manifest for '+entries.length+' files');
}else{
 const expected=JSON.parse(await readFile(join(root,manifest),'utf8'));
 if(expected.algorithm!=='sha256'||JSON.stringify(expected.entries)!==JSON.stringify(entries)){
  console.error('Manifest mismatch. Check changed, added or missing files.');process.exitCode=1;
 }else console.log('Verified '+entries.length+' files against SHA-256 manifest');
}
