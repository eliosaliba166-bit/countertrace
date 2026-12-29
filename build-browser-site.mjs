import {readFile,writeFile,mkdir,copyFile,rm} from 'node:fs/promises';
import {resolve,relative,sep,isAbsolute,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {siteFiles} from './browser/site-files.mjs';
const root=fileURLToPath(new URL('./browser/',import.meta.url));
if(!process.argv[2])throw Error('Pass a new output directory outside browser source');
const target=resolve(process.argv[2]),rel=relative(root,target);
if(!rel||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel)))throw Error('Build outside browser source');
try{await mkdir(target);}catch(error){if(error.code!=='EEXIST')throw error;}
try{
 const old=JSON.parse(await readFile(join(target,'SITE-MANIFEST.json'),'utf8'));
 const current=new Set([...siteFiles,'.nojekyll','SITE-MANIFEST.json']);
 for(const entry of old.entries??[]){
  if(typeof entry.path!=='string'||current.has(entry.path))continue;
  const oldPath=resolve(target,entry.path),oldRel=relative(target,oldPath);
  if(oldRel.startsWith('..'+sep)||oldRel==='..'||isAbsolute(oldRel))throw Error('Unsafe stale asset path in prior manifest');
  await rm(oldPath,{force:true});
 }
}catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}
const sha=b=>createHash('sha256').update(b).digest('hex'),entries=[];
const buildStamp=new Date().toISOString();
for(const name of siteFiles){
 const source=join(root,name),dest=join(target,name);
 await mkdir(dirname(dest),{recursive:true});await copyFile(source,dest);
 if(name==='sw.js')await writeFile(dest,await readFile(dest,'utf8')+`\n// build ${buildStamp}\n`,{encoding:'utf8'});
 if(name.endsWith('.html')){
  let html=await readFile(dest,'utf8');
  if(!/<meta\s+name=["']description["']/i.test(html)){
   const title=html.match(/<title>([^<]+)<\/title>/i)?.[1]?.replace(/&amp;/g,'&')??'Countertrace';
   html=html.replace(/<head([^>]*)>/i,`<head$1><meta name="description" content="${title.replace(/[&<>\"]/g,' ')}. Local SQL checks, evidence and documented limits.">`);
  }
  if(!/<meta\s+charset=["']utf-8["']/i.test(html))html=html.replace(/<head([^>]*)>/i,'<head$1><meta charset="utf-8">');
  if(!/<link\s+rel=["'](?:icon|shortcut icon)["']/i.test(html))html=html.replace(/<head([^>]*)>/i,`<head$1><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cpath fill='%2385dec9' d='M4 4h32v32H4z'/%3E%3C/svg%3E">`);
  html=html.replace(/<meta\s+charset=["'][^"']+["']\s*\/?>/ig,'').replace(/<head([^>]*)>/i,'<head$1><meta charset="utf-8">');
  await writeFile(dest,html,{encoding:'utf8'});
 }
 const bytes=await readFile(dest);entries.push({path:name,bytes:bytes.length,sha256:sha(bytes)});
}
await writeFile(join(target,'.nojekyll'),'');
entries.push({path:'.nojekyll',bytes:0,sha256:sha(Buffer.alloc(0))});
const version=sha(entries.map(x=>`${x.path}:${x.sha256}`).join('\n')).slice(0,16);
await writeFile(join(target,'SITE-MANIFEST.json'),JSON.stringify({version,scope:'Local static build. No deployment performed.',entries},null,2)+'\n',{encoding:'utf8'});
console.log('Built '+entries.length+' static assets in '+target);
