import {auditGroupCounts} from './group-count-audit.mjs';
import {fixtures} from './replay-equal-rowcount.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=new URL('./',import.meta.url);
export async function assessEqualRowcount(){
 const replay=JSON.parse(await readFile(new URL('EQUAL-ROWCOUNT-REPLAY.json',root),'utf8'));
 const cases=[];
 for(const [name,f] of Object.entries(fixtures)){
  const columns=name==='compound'?2:1;
  const actual=mode=>replay.results.find(r=>r.id==='test.shop.'+mode+'_'+name).failures;
  const project=rows=>rows.map(r=>r.slice(0,columns));
  const input={a:project(f.a),b:project(f.b),columns};
  const legacy=auditGroupCounts({...input,observedFailures:actual('legacy')});
  const fixed=auditGroupCounts({...input,observedFailures:actual('fixed')});
  assert.equal(legacy.nullSensitiveDifference,actual('legacy'));
  assert.equal(fixed.expectedDifference,actual('fixed'));
  cases.push({name,legacy,fixed});
 }
 const hashes={};
 for(const name of ['group-count-audit.mjs','audit-equal-rowcount.mjs','replay-equal-rowcount.mjs','EQUAL-ROWCOUNT-REPLAY.json'])
  hashes[name]=createHash('sha256').update(await readFile(new URL(name,root))).digest('hex');
 return {scope:'Countertrace analysis of recorded local dbt results for a public issue. Counts support a hypothesis, not proof of historical cause.',hashes,cases};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=await assessEqualRowcount(),path=new URL('./EQUAL-ROWCOUNT-AUDIT.json',root);
 if(process.argv.includes('--save'))await writeFile(path,JSON.stringify(report,null,2)+'\n');
 else assert.deepEqual(JSON.parse(await readFile(path,'utf8')),report);
 console.log(JSON.stringify(report.cases.map(c=>({name:c.name,legacy:c.legacy.explanation,
  fixed:c.fixed.explanation,expected:c.fixed.expectedDifference})),null,2));
}
