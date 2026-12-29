import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {stressProductCases} from './stress-product-corpus.mjs';
import {squareProbeCases} from './square-probe-corpus.mjs';
import {contract} from './whitebox-v2-corpus.mjs';
import {withGeneratedSql} from './generated-probe-sql.mjs';
import {makePairPool} from './two-column-investigator.mjs';
const [mode,python,deps]=process.argv.slice(2),read=n=>readFileSync(new URL(n,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const cases=[...stressProductCases().map(c=>({...c,cohort:'product-stress'})),
 ...squareProbeCases().map(c=>({...c,cohort:'square-study'}))];
const sources=['evaluate-constant-baseline.mjs','constant-seed-baseline.py','sql-boundary-candidates-v4.py',
 'sql-boundary-candidates-v5.py','stress-product-corpus.mjs','square-probe-corpus.mjs',
 'whitebox-v2-corpus.mjs','generated-probe-sql.mjs','two-column-investigator.mjs'];
const plan={scope:'Shared-author synthetic cases. Baseline seeds literal constants and neighbors with column-aware priority.',
 sources:Object.fromEntries(sources.map(n=>[n,sha(read(n))])),casesSha256:sha(JSON.stringify(cases))};
const freeze=new URL('CONSTANT-BASELINE-FREEZE.json',import.meta.url);
if(mode==='--freeze'){writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});process.exit(0);}
if(!['--run','--verify'].includes(mode)||!python||!deps)throw Error('Pass --freeze or --run|--verify <python> <sqlglot-target>');
if(JSON.stringify(JSON.parse(readFileSync(freeze)))!==JSON.stringify(plan))throw Error('Frozen inputs changed');
function parse(file,baseline=false){
 const p=spawnSync(python,['-I',fileURLToPath(new URL(file,import.meta.url)),'--deps',deps],
  {input:JSON.stringify(cases.map(c=>c.sql)),encoding:'utf8',timeout:120000,maxBuffer:50*1024*1024,windowsHide:true});
 if(p.error||p.status!==0)throw Error('Parser failed');
 const result=JSON.parse(p.stdout);return baseline?result:result.map(p=>p.pairs);
}
const literal=parse('constant-seed-baseline.py',true),v4=parse('sql-boundary-candidates-v4.py'),
 v5=parse('sql-boundary-candidates-v5.py'),pool=makePairPool(),rows=[];
const corners=[[0,0],[1,1],[10000,0],[0,10000],[9999,9999],[5000,5000],[9999,1],[1,9999]];
const boundary=[...corners,...pool];
function run(read,probes,budget){
 const pairs=[...new Map([...probes,...pool].map(p=>[p.join(','),p])).values()];let calls=0;
 for(const [a,d] of pairs.slice(0,budget)){
  calls++;if(read(a,d)!==contract(a,d))return {detected:true,calls,witness:[a,d]};
 }
 return {detected:false,calls,witness:null};
}
withGeneratedSql(prepare=>{
 for(const [i,c] of cases.entries()){
  const read=prepare(c.sql);
  if(c.fault!==false&&read(...c.witness)===contract(...c.witness))throw Error('Invalid witness '+c.id);
  for(const budget of [4,8,16])rows.push({cohort:c.cohort,id:c.id,family:c.family,fault:c.fault!==false,budget,
   boundary:run(read,boundary,budget),literal:run(read,literal[i],budget),
   v4:run(read,v4[i],budget),v5:run(read,v5[i],budget)});
 }
});
const summary=[];
for(const cohort of ['product-stress','square-study'])for(const budget of [4,8,16]){
 const group=rows.filter(r=>r.cohort===cohort&&r.budget===budget);
 for(const family of [...new Set(group.map(r=>r.family))]){
  const g=group.filter(r=>r.family===family),f=g.filter(r=>r.fault);
  const agg=n=>({detected:f.filter(r=>r[n].detected).length,calls:g.reduce((s,r)=>s+r[n].calls,0)});
  summary.push({cohort,budget,family,faults:f.length,boundary:agg('boundary'),literal:agg('literal'),v4:agg('v4'),v5:agg('v5'),
   falseAlarms:g.filter(r=>!r.fault&&['boundary','literal','v4','v5'].some(n=>r[n].detected)).length});
 }
}
const report={scope:plan.scope,freezeSha256:sha(readFileSync(freeze)),summary,rows};
const path=new URL('CONSTANT-BASELINE-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(mode==='--run')writeFileSync(path,data,{flag:'wx'});
else if(readFileSync(path,'utf8')!==data)throw Error('Baseline replay differs');
console.log(JSON.stringify(summary.filter(r=>r.budget===8)));
