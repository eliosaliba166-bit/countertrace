import {spawnSync} from 'node:child_process';
import {mkdir,copyFile,writeFile,readFile} from 'node:fs/promises';
import {resolve,relative,sep,isAbsolute,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('./',import.meta.url));
if(!process.argv[2])throw Error('Pass a new directory outside the source tree');
const dest=resolve(process.argv[2]),rel=relative(root,dest);
if(!rel||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel)))throw Error('Build outside source');
await mkdir(dest);
const build=spawnSync(process.execPath,[join(root,'build-runtime.mjs'),join(dest,'extras')],
 {encoding:'utf8',timeout:120000,windowsHide:true});
if(build.error||build.status!==0)throw Error(build.error?.message||build.stderr||'Runtime build failed');
for(const n of ['START-HERE.md','guided-walkthrough.mp4','technical-walkthrough.mp4'])await copyFile(join(root,n),join(dest,n));
const hashes={};
for(const n of ['START-HERE.md','guided-walkthrough.mp4','technical-walkthrough.mp4','extras/RUNTIME-MANIFEST.json'])
 hashes[n]=createHash('sha256').update(await readFile(join(dest,n))).digest('hex');
await writeFile(join(dest,'JUDGE-PACKAGE-MANIFEST.json'),JSON.stringify(hashes,null,2)+'\n');
console.log('Built judge package at '+dest);
