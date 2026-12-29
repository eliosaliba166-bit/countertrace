import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {v4Cases} from './whitebox-v4-corpus.mjs';
import {v3Cases} from './whitebox-v3-corpus.mjs';
import {contract} from './whitebox-v2-corpus.mjs';
import {withGeneratedSql} from './generated-probe-sql.mjs';
import {makePairPool} from './two-column-investigator.mjs';
const [mode,python,deps]=process.argv.slice(2);
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const names=['evaluate-whitebox-v4.mjs','whitebox-v4-corpus.mjs','whitebox-v3-corpus.mjs','whitebox-v2-corpus.mjs',
 'sql-boundary-candidates-v2.py','sql-boundary-candidates-v3.py','sql-boundary-candidates-v4.py',
 'generated-probe-sql.mjs','two-column-investigator.mjs'];
const plan={scope:'Authored synthetic cases. Earlier product controls informed v4.',
 sources:Object.fromEntries(names.map(n=>[n,sha(read(n))])),casesSha256:sha(JSON.stringify([v3Cases(),v4Cases()]))};
const freeze=new URL('WHITEBOX-V4-FREEZE.json',import.meta.url);
if(mode==='--freeze'){
 writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});console.log('Frozen v4 study');process.exit(0);
}
if(!['--run','--verify'].includes(mode)||!python||!deps)throw Error('Pass --freeze or --run|--verify <python> <sqlglot-target>');
if(JSON.stringify(JSON.parse(readFileSync(freeze)))!==JSON.stringify(plan))throw Error('Frozen inputs changed');
const cases=[...v3Cases().map(c=>({...c,cohort:'retrospective'})),...v4Cases().map(c=>({...c,cohort:'new-authored'}))];
function parse(file){
 const r=spawnSync(python,['-I',fileURLToPath(new URL(file,import.meta.url)),'--deps',deps],
  {input:JSON.stringify(cases.map(c=>c.sql)),encoding:'utf8',maxBuffer:30*1024*1024,timeout:90000,windowsHide:true});
 if(r.error||r.status!==0)throw Error('Parser failed '+(r.error?.message??r.stderr.slice(-300)));
 return JSON.parse(r.stdout);
}
const old=parse('sql-boundary-candidates-v2.py'),next=parse('sql-boundary-candidates-v4.py'),pool=makePairPool(),rows=[];
function run(read,plan,budget){
 const pairs=new Map([...plan.pairs,...pool].map(p=>[p.join(','),p]));let calls=0;
 for(const [a,d] of [...pairs.values()].slice(0,budget)){
  calls++;if(read(a,d)!==contract(a,d))return {detected:true,calls,witness:[a,d]};
 }
 return {detected:false,calls,witness:null};
}
withGeneratedSql(prepare=>{
 for(const [i,c] of cases.entries()){
  const read=prepare(c.sql);
  if(c.fault&&read(...c.witness)===contract(...c.witness))throw Error('Invalid witness '+c.id);
  for(const budget of [4,8,16])rows.push({cohort:c.cohort,id:c.id,fault:c.fault,budget,
   v2:run(read,old[i],budget),v4:run(read,next[i],budget)});
 }
});
const summary=['retrospective','new-authored'].flatMap(cohort=>[4,8,16].map(budget=>{
 const g=rows.filter(r=>r.cohort===cohort&&r.budget===budget),f=g.filter(r=>r.fault);
 const agg=n=>({detected:f.filter(r=>r[n].detected).length,calls:g.reduce((s,r)=>s+r[n].calls,0)});
 return {cohort,budget,faults:f.length,v2:agg('v2'),v4:agg('v4'),falseAlarms:g.filter(r=>!r.fault&&(r.v2.detected||r.v4.detected)).length};
}));
const report={scope:'Controlled authored SQL. New cases share a designer and grammar with the policy. Calls exclude parsing cost. Squares are unsupported controls.',
 freezeSha256:sha(readFileSync(freeze)),summary,rows};
const url=new URL('WHITEBOX-V4-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(mode==='--run')writeFileSync(url,data,{flag:'wx'});
else if(readFileSync(url,'utf8')!==data)throw Error('V4 replay differs');
console.log(JSON.stringify(summary));
