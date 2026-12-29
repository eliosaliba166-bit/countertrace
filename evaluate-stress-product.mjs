import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {stressProductCases} from './stress-product-corpus.mjs';
import {contract} from './whitebox-v2-corpus.mjs';
import {withGeneratedSql} from './generated-probe-sql.mjs';
import {makePairPool} from './two-column-investigator.mjs';
const [mode,python,deps]=process.argv.slice(2),read=n=>readFileSync(new URL(n,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex'),cases=stressProductCases();
const sources=['evaluate-stress-product.mjs','stress-product-corpus.mjs','whitebox-v2-corpus.mjs',
 'sql-boundary-candidates-v2.py','sql-boundary-candidates-v4.py','generated-probe-sql.mjs','two-column-investigator.mjs'];
const plan={scope:'Seeded authored stress test. Shared generator and policy author. Not production data.',
 sources:Object.fromEntries(sources.map(n=>[n,sha(read(n))])),casesSha256:sha(JSON.stringify(cases))};
const freeze=new URL('STRESS-PRODUCT-FREEZE.json',import.meta.url);
if(mode==='--freeze'){writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});process.exit(0);}
if(!['--run','--verify'].includes(mode)||!python||!deps)throw Error('Pass --freeze or --run|--verify <python> <sqlglot-target>');
if(JSON.stringify(JSON.parse(readFileSync(freeze)))!==JSON.stringify(plan))throw Error('Frozen inputs changed');
function parse(file){
 const p=spawnSync(python,['-I',fileURLToPath(new URL(file,import.meta.url)),'--deps',deps],
  {input:JSON.stringify(cases.map(c=>c.sql)),encoding:'utf8',timeout:120000,maxBuffer:40*1024*1024,windowsHide:true});
 if(p.error||p.status!==0)throw Error('Parser failed');
 return JSON.parse(p.stdout);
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
  if(read(...c.witness)===contract(...c.witness))throw Error('Invalid witness '+c.id);
  for(const budget of [8,16])rows.push({id:c.id,family:c.family,budget,
   v2:run(read,old[i],budget),v4:run(read,next[i],budget)});
 }
});
const summary=[8,16].flatMap(budget=>[...new Set(cases.map(c=>c.family))].map(family=>{
 const g=rows.filter(r=>r.budget===budget&&r.family===family);
 const agg=n=>({detected:g.filter(r=>r[n].detected).length,calls:g.reduce((s,r)=>s+r[n].calls,0)});
 return {budget,family,faults:g.length,v2:agg('v2'),v4:agg('v4')};
}));
const report={scope:plan.scope,freezeSha256:sha(readFileSync(freeze)),summary,rows};
const path=new URL('STRESS-PRODUCT-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(mode==='--run')writeFileSync(path,data,{flag:'wx'});
else if(readFileSync(path,'utf8')!==data)throw Error('Stress replay differs');
console.log(JSON.stringify(summary));
