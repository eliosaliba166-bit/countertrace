import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('./',import.meta.url));
const html=resolve(process.argv[2]??join(root,'showcase.html'));
const dir=resolve(process.argv[3]??root);
const hash=b=>createHash('sha256').update(b).digest('hex');
const images=[];
for(const [file,width,height] of [['showcase-desktop.png',1440,1000],['showcase-mobile.png',390,844]]){
 const bytes=await readFile(join(dir,file));
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(bytes.readUInt32BE(16),width);assert.equal(bytes.readUInt32BE(20),height);
 images.push({file,width,height,sha256:hash(bytes)});
}
const actual={scope:'Static local HTML hero renders. Mobile uses a 390px iframe viewport. No live interaction or public deployment is verified.',
 sourceSha256:hash(await readFile(html)),images};
const manifest=join(dir,'SHOWCASE-VISUAL-EVIDENCE.json');
if(process.argv.includes('--write'))await writeFile(manifest,JSON.stringify(actual,null,2)+'\n');
else assert.deepEqual(JSON.parse(await readFile(manifest,'utf8')),actual);
console.log(JSON.stringify(actual,null,2));
