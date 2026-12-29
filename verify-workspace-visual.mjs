import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function read(name){
 try{return await readFile(new URL(name,import.meta.url));}
 catch(e){if(e.code!=='ENOENT')throw e;return readFile(new URL('../app/'+name,import.meta.url));}
}
const e=JSON.parse(await read('WORKSPACE-VISUAL.json'));
assert.equal(e.images.length,14);
for(const image of e.images){
 assert.ok(/^workspace-(home|planner|canary|audit|replay|two-column|export)-(1440|390)\.png$/.test(image.name));
 const b=await read(image.name);
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),image.width);assert.equal(b.readUInt32BE(20),900);assert.equal(hash(b),image.sha256);
}
const changed=[];
for(const [name,digest] of Object.entries(e.sourceHashes)){
 try{if(hash(await read(name))!==digest)changed.push(name);}
 catch(error){if(error.code!=='ENOENT')throw error;changed.push(name);}
}
console.log('Verified 14 historical workspace renders. Source drift: '+(changed.join(', ')||'none')+'.');
if(changed.length)console.log('Renders are historical and do not verify the current UI.');
