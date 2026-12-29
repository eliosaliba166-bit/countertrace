import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {v2Cases,contract} from './whitebox-v2-corpus.mjs';
import {whiteboxCases} from './whitebox-probe-corpus.mjs';
import {withGeneratedSql} from './generated-probe-sql.mjs';
import {makePairPool} from './two-column-investigator.mjs';
import {runAuditableProbeAgent} from './auditable-probe-agent.mjs';
const [mode,python,deps]=process.argv.slice(2);
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const names=['evaluate-whitebox-v2.mjs','whitebox-v2-corpus.mjs','whitebox-probe-corpus.mjs',
 'sql-boundary-candidates.py','sql-boundary-candidates-v2.py','generated-probe-sql.mjs',
 'two-column-investigator.mjs','auditable-probe-agent.mjs'];
const plan={scope:'Authored integer expressions. Prior corpus is retrospective; v2 cases are synthetic and source-frozen before the run.',
 sources:Object.fromEntries(names.map(n=>[n,sha(read(n))])),casesSha256:sha(JSON.stringify([whiteboxCases(),v2Cases()]))};
const freeze=new URL('WHITEBOX-V2-FREEZE.json',import.meta.url);
if(mode==='--freeze'){
 writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});console.log('Frozen v2 study');process.exit(0);
}
if(!['--run','--verify'].includes(mode)||!python||!deps)throw Error('Pass --freeze or --run|--verify <python> <sqlglot-target>');
if(JSON.stringify(JSON.parse(readFileSync(freeze,'utf8')))!==JSON.stringify(plan))throw Error('Frozen inputs changed');
const cases=[...whiteboxCases().map(c=>({...c,cohort:'retrospective'})),
 ...v2Cases().map(c=>({...c,cohort:'new-authored'}))];
function parse(file){
 const r=spawnSync(python,['-I',fileURLToPath(new URL(file,import.meta.url)),'--deps',deps],
  {input:JSON.stringify(cases.map(c=>c.sql)),encoding:'utf8',maxBuffer:25*1024*1024,timeout:60000,windowsHide:true});
 if(r.error||r.status!==0)throw Error('Parser failed '+(r.error?.message??r.stderr.slice(-300)));
 return JSON.parse(r.stdout);
}
const v1=parse('sql-boundary-candidates.py'),v2=parse('sql-boundary-candidates-v2.py'),pool=makePairPool(),rows=[];
function runFixed(read,pairs,budget){
 let calls=0;
 for(const [a,d] of pairs.slice(0,budget)){
  calls++;if(read(a,d)!==contract(a,d))return {detected:true,calls,witness:[a,d]};
 }
 return {detected:false,calls,witness:null};
}
withGeneratedSql(prepare=>{
 for(const [i,c] of cases.entries()){
  const read=prepare(c.sql);
  if(c.fault&&read(...c.witness)===contract(...c.witness))throw Error('Invalid witness '+c.id);
  const pairs=p=>[...new Map([...p.pairs,...pool].map(x=>[x.join(','),x])).values()];
  for(const budget of [4,8,16]){
   const old=runFixed(read,pairs(v1[i]),budget),next=runFixed(read,pairs(v2[i]),budget);
   const black=runAuditableProbeAgent(read,pool,{budget});
   rows.push({cohort:c.cohort,id:c.id,fault:c.fault,budget,v1:old,v2:next,
    blackBox:{detected:black.state==='violation',calls:black.observations.length}});
  }
 }
});
const summary=['retrospective','new-authored'].flatMap(cohort=>[4,8,16].map(budget=>{
 const g=rows.filter(r=>r.cohort===cohort&&r.budget===budget),f=g.filter(r=>r.fault);
 const agg=n=>({detected:f.filter(r=>r[n].detected).length,calls:g.reduce((s,r)=>s+r[n].calls,0)});
 return {cohort,budget,faults:f.length,v1:agg('v1'),v2:agg('v2'),blackBox:agg('blackBox'),
  falseAlarms:g.filter(r=>!r.fault&&['v1','v2','blackBox'].some(n=>r[n].detected)).length};
}));
const report={scope:'Controlled authored SQL expressions. The retrospective set informed v2. New cases are synthetic and share the same author. Nonlinear predicates may be missed. Calls exclude static parsing cost.',
 freezeSha256:sha(readFileSync(freeze)),summary,rows};
const url=new URL('WHITEBOX-V2-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(mode==='--run')writeFileSync(url,data,{flag:'wx'});
else if(readFileSync(url,'utf8')!==data)throw Error('V2 replay differs');
console.log(JSON.stringify(summary));
