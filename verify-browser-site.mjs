import {readFile,readdir} from 'node:fs/promises';
import {resolve,join,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {siteFiles} from './browser/site-files.mjs';
if(!process.argv[2])throw Error('Pass the static site directory');
const root=resolve(process.argv[2]),sha=b=>createHash('sha256').update(b).digest('hex');
const manifest=JSON.parse(await readFile(join(root,'SITE-MANIFEST.json'),'utf8'));
assert.deepEqual(manifest.entries.map(e=>e.path).sort(),[...siteFiles,'.nojekyll'].sort());
async function list(dir){
 const result=[];
 for(const item of await readdir(dir,{withFileTypes:true})){
  const p=join(dir,item.name);
  if(item.isDirectory())result.push(...await list(p));
  else if(item.isFile())result.push(relative(root,p).split(sep).join('/'));
  else throw Error('Unexpected file type');
 }
 return result;
}
assert.deepEqual((await list(root)).sort(),[...siteFiles,'.nojekyll','SITE-MANIFEST.json'].sort());
for(const e of manifest.entries){
 const bytes=await readFile(join(root,e.path));assert.equal(bytes.length,e.bytes);assert.equal(sha(bytes),e.sha256,e.path);
}
console.log('Verified '+manifest.entries.length+' static assets');
