import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {shiftedCases} from './shifted-probe-corpus.mjs';
import {contract} from './whitebox-v2-corpus.mjs';
import {withGeneratedSql} from './generated-probe-sql.mjs';
import {makePairPool} from './two-column-investigator.mjs';
import {parseExpression} from './browser/expression.mjs';
import {planProbes} from './browser/planner-v2.mjs';
const [mode,python,deps]=process.argv.slice(2),read=n=>readFileSync(new URL(n,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex'),cases=shiftedCases();
const sources=['evaluate-shifted-probes-v2.mjs','shifted-probe-corpus.mjs','sql-boundary-candidates-v7.py',
 'sql-boundary-candidates-v8.py','sql-boundary-candidates-v9.py','generated-probe-sql.mjs','two-column-investigator.mjs',
 'whitebox-v2-corpus.mjs','browser/expression.mjs','browser/planner-v2.mjs'];
const plan={scope:'Authored shifted-power cases and mixed controls; not independent or production data.',
 sources:Object.fromEntries(sources.map(n=>[n,sha(read(n))])),casesSha256:sha(JSON.stringify(cases))};
const freeze=new URL('SHIFTED-PROBE-V2-FREEZE.json',import.meta.url);
if(mode==='--freeze'){writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});process.exit(0);}
if(!['--run','--verify'].includes(mode)||!python||!deps)throw Error('Pass --run|--verify <python> <sqlglot-target>');
if(JSON.stringify(JSON.parse(readFileSync(freeze)))!==JSON.stringify(plan))throw Error('Frozen inputs changed');
function parse(file){
 const p=spawnSync(python,['-I',fileURLToPath(new URL(file,import.meta.url)),'--deps',deps],
  {input:JSON.stringify(cases.map(c=>c.sql)),encoding:'utf8',timeout:120000,maxBuffer:40*1024*1024,windowsHide:true});
 if(p.error||p.status!==0)throw Error(p.error?.message||p.stderr);return JSON.parse(p.stdout);
}
const old=parse('sql-boundary-candidates-v7.py'),next=parse('sql-boundary-candidates-v9.py'),pool=makePairPool(),rows=[];
function run(read,probes,budget){
 const pairs=new Map([...probes,...pool].map(p=>[p.join(','),p]));let calls=0;
 for(const [a,d] of [...pairs.values()].slice(0,budget)){
  calls++;if(read(a,d)!==contract(a,d))return {detected:true,calls,witness:[a,d]};
 }
 return {detected:false,calls,witness:null};
}
withGeneratedSql(prepare=>{
 for(const [i,c] of cases.entries()){
  const read=prepare(c.sql);
  if(c.fault&&read(...c.witness)===contract(...c.witness))throw Error('Invalid witness '+c.id);
  for(const budget of [4,8,16])rows.push({id:c.id,family:c.family,fault:c.fault,budget,
   v7:run(read,old[i].pairs,budget),v9:run(read,next[i].pairs,budget),
   browser:run(read,planProbes(parseExpression(c.sql),budget),budget)});
 }
});
const summary=[4,8,16].flatMap(budget=>[...new Set(cases.map(c=>c.family))].map(family=>{
 const group=rows.filter(r=>r.budget===budget&&r.family===family);
 const agg=k=>({detected:group.filter(r=>r[k].detected).length,calls:group.reduce((s,r)=>s+r[k].calls,0)});
 return {budget,family,cases:group.length,v7:agg('v7'),v9:agg('v9'),browser:agg('browser')};
}));
const report={scope:plan.scope,freezeSha256:sha(readFileSync(freeze)),summary,rows};
const output=new URL('SHIFTED-PROBE-V2-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(mode==='--run')writeFileSync(output,data,{flag:'wx'});
else if(readFileSync(output,'utf8')!==data)throw Error('Shifted study replay differs');
console.log(JSON.stringify(summary.filter(r=>r.budget===8)));
