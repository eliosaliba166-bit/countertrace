import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const root=new URL('./',import.meta.url);
const read=n=>readFile(new URL(n,root));
const hash=b=>createHash('sha256').update(b).digest('hex');
export async function verifyCaseVisual(){
 const evidence=JSON.parse(await read('CASE-REPORT-VISUAL.json'));
 assert.deepEqual(evidence.images.map(x=>x.width),[1440,390]);
 for(const [name,digest] of Object.entries(evidence.sourceHashes)){
  assert.ok(['case-report.mjs','capture-case-report.mjs','example-case-report/report.html'].includes(name));
  assert.equal(hash(await read(name)),digest);
 }
 assert.equal(Object.keys(evidence.sourceHashes).length,3);
 for(const image of evidence.images){
  assert.equal(image.name,'case-report-'+image.width+'.png');
  const b=await read(image.name);assert.equal(hash(b),image.sha256);
  assert.equal(b.subarray(1,4).toString(),'PNG');
  assert.equal(b.readUInt32BE(16),image.width);assert.equal(b.readUInt32BE(20),image.height);
 }
 for(const c of evidence.checks){assert.equal(c.overflow,false);assert.equal(c.witnesses,2);assert.equal(c.metrics,3);}
 return {verified:true,images:evidence.images.length,limitation:'Checks recorded images and source hashes. No human usability assessment.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(await verifyCaseVisual(),null,2));
