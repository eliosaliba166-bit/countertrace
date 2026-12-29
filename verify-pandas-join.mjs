import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('./',import.meta.url);
export async function verifyPandasJoin(){
 const r=JSON.parse(await readFile(new URL('PANDAS-JOIN-EVIDENCE.json',root),'utf8'));
 for(const [name,hash] of Object.entries(r.hashes)){
  assert.ok(['pandas-join-observations.py','pandas-join-check.mjs','relational-triage.mjs'].includes(name));
  assert.equal(createHash('sha256').update(await readFile(new URL(name,root))).digest('hex'),hash);
 }
 assert.equal(Object.keys(r.hashes).length,3);
 const cases=Object.fromEntries(r.cases.map(c=>[c.name,c]));
 assert.equal(r.cases.length,5);
 for(const name of ['clean','null-single','null-fanout','missing-parent'])
  assert.deepEqual(cases[name].fixedIds,cases[name].sqlIds);
 for(const name of ['null-single','null-fanout']){
  assert.notDeepEqual(cases[name].nativeIds,cases[name].sqlIds);
  assert.ok(cases[name].nativeFindings.some(f=>f.kind==='invalid source included after join'));
 }
 assert.ok(cases['null-fanout'].nativeFindings.some(f=>f.kind==='duplicate output record'));
 assert.equal(cases['duplicate-parent'].fixedError,'MergeError');
 return {verified:true,cases:r.cases.length,limitation:'Checks recorded evidence and source hashes. Does not rerun pandas.'};
}
if(process.argv[1]){
 const {pathToFileURL}=await import('node:url');
 if(import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(await verifyPandasJoin(),null,2));
}
