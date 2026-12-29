import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {makePairPool} from './two-column-investigator.mjs';
import {runAuditableProbeAgent} from './auditable-probe-agent.mjs';
import {generatedCases} from './generated-probe-corpus.mjs';
import {whiteboxCases,contract} from './whitebox-probe-corpus.mjs';
import {withGeneratedSql} from './generated-probe-sql.mjs';
const [mode,python,deps]=process.argv.slice(2);
const names=['evaluate-whitebox-probes.mjs','whitebox-probe-corpus.mjs','sql-boundary-candidates.py',
 'generated-probe-sql.mjs','generated-probe-corpus.mjs','two-column-investigator.mjs','auditable-probe-agent.mjs'];
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const sources=Object.fromEntries(names.map(n=>[n,sha(read(n))]));
const freeze=new URL('WHITEBOX-PROBE-FREEZE.json',import.meta.url);
const plan={scope:'Authored cases. Retrospective comparison on previously inspected generated cases plus a separately specified authored corpus.',
 sources,caseHash:sha(JSON.stringify([generatedCases('test'),whiteboxCases()]))};
if(mode==='--freeze'){
 writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
 console.log('Frozen white-box study inputs');process.exit(0);
}
if(!['--run','--verify'].includes(mode)||!python||!deps)throw Error('Usage: --freeze | --run|--verify <python> <sqlglot-target>');
if(JSON.stringify(JSON.parse(readFileSync(freeze,'utf8')))!==JSON.stringify(plan))throw Error('Frozen study changed');
const cases=[...generatedCases('test').map(c=>({...c,cohort:'retrospective',fault:true})),
 ...whiteboxCases().map(c=>({...c,cohort:'new-authored'}))];
const parse=spawnSync(python,['-I',fileURLToPath(new URL('sql-boundary-candidates.py',import.meta.url)),'--deps',deps],
 {input:JSON.stringify(cases.map(c=>c.sql)),encoding:'utf8',maxBuffer:20*1024*1024,timeout:60000,windowsHide:true});
if(parse.error||parse.status!==0)throw Error('SQLGlot extraction failed: '+(parse.error?.message??parse.stderr.slice(-300)));
const extracted=JSON.parse(parse.stdout),pool=makePairPool(),rows=[];
function runFixed(read,pairs,budget){
 let calls=0;
 for(const [a,d] of pairs.slice(0,budget)){
  calls++;if(read(a,d)!==contract(a,d))return {detected:true,calls,witness:[a,d]};
 }
 return {detected:false,calls,witness:null};
}
withGeneratedSql(prepare=>{
 for(const [index,c] of cases.entries()){
  const read=prepare(c.sql),boundaries=extracted[index];
  if(c.fault&&read(...c.witness)===contract(...c.witness))throw Error('Invalid witness '+c.id);
  const unique=new Map([...boundaries.pairs,...pool].map(p=>[p.join(','),p]));
  const ordered=[...unique.values()];
  for(const budget of [4,8,16]){
   const staticRun=runFixed(read,ordered,budget);
   const old=runAuditableProbeAgent(read,pool,{budget});
   rows.push({cohort:c.cohort,id:c.id,fault:c.fault,budget,whitebox:staticRun,
    audited:{detected:old.state==='violation',calls:old.observations.length},boundaries:boundaries.boundaries});
  }
 }
});
const summary=['retrospective','new-authored'].flatMap(cohort=>[4,8,16].map(budget=>{
 const group=rows.filter(r=>r.cohort===cohort&&r.budget===budget),faults=group.filter(r=>r.fault);
 const agg=name=>({detected:faults.filter(r=>r[name].detected).length,calls:group.reduce((s,r)=>s+r[name].calls,0)});
 return {cohort,budget,faults:faults.length,whitebox:agg('whitebox'),audited:agg('audited'),
  falseAlarms:group.filter(r=>!r.fault&&(r.whitebox.detected||r.audited.detected)).length};
}));
const report={scope:'SQL-aware static predicate boundary extraction versus a black-box agent on authored SQLite expressions. The retrospective cohort was inspected previously. New-authored cases are still synthetic and not independent incidents. Static extraction cannot solve arbitrary predicates.',
 freezeSha256:sha(readFileSync(freeze)),summary,rows};
const url=new URL('WHITEBOX-PROBE-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(mode==='--run')writeFileSync(url,data,{flag:'wx'});
else if(readFileSync(url,'utf8')!==data)throw Error('White-box replay differs');
console.log(JSON.stringify(summary));
