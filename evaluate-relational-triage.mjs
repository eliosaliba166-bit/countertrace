import {relationalFixture,families} from './relational-fixture.mjs';
import {triageRelational} from './relational-triage.mjs';
import {readFile,writeFile} from 'node:fs/promises';
const expected={clean:null,null:'upstream null reference',orphan:'upstream orphan reference',
 duplicate:'duplicate business key','join dropout':'valid source absent after join',mixed:null};
const groups=[];
for(const [index,family] of families.entries()){
 const g={family,cases:0,outputCountFlags:0,traceFlags:0,correctSingleLead:0,abstentions:0,oracleMismatches:0};
 for(let i=0;i<150;i++){
  const {snapshot,oracle}=relationalFixture(family,700001+index*10000+i);
  const report=triageRelational(snapshot),counts=Object.fromEntries(report.findings.map(f=>[f.kind,f.count]));
  g.cases++;g.outputCountFlags+=Number(snapshot.orders.length!==snapshot.joined.length);
  g.traceFlags+=Number(report.findings.length>0);
  g.correctSingleLead+=Number(expected[family]!==null&&report.suggestedLead===expected[family]);
  g.abstentions+=Number(report.suggestedLead===null);
  if(Object.entries(oracle).some(([k,v])=>(counts[k]??0)!==v))g.oracleMismatches++;
 }
 groups.push(g);
}
const report={scope:'Locally authored SQLite fixtures with explicit order uniqueness, required customer references and inner-join conservation contracts. Counts are cross-checked against separate SQL queries. Output-count baseline sees only row counts. Single leads describe violations, not proven causes. No competitor software or real incidents were evaluated.',
 seeds:'700001 + family index * 10000 + trial index',groups};
if(process.argv.includes('--save'))await writeFile(new URL('./RELATIONAL-TRIAGE-STUDY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
else{
 const saved=JSON.parse(await readFile(new URL('./RELATIONAL-TRIAGE-STUDY.json',import.meta.url),'utf8'));
 if(JSON.stringify(saved)!==JSON.stringify(report))throw Error('Relational study reproduction differs');
}
console.log(JSON.stringify(report,null,2));
if(groups.some(g=>g.oracleMismatches))process.exitCode=1;
