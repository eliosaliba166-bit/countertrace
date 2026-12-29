import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {planDeclaredProbes,predictDeclared} from './declared-probe-planner.mjs';
import {declaredJaffleHypotheses} from './jaffle-declared-workflow.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const evidence=JSON.parse(read('DBT-DUCKDB-JAFFLE-EVIDENCE.json'));
const probes=[0,1,49,50,99,100,499,500,999,1000,1234,1499,1500,1777,1999,2000,2345,2500,2999,3000];
const rows=evidence.rows.map(row=>{
 const bytes=read('evidence/dbt-duckdb/'+row.case+'/domain.json');
 if(sha(bytes)!==row.domainSha256)throw Error('Domain receipt mismatch');
 const values=JSON.parse(bytes),spec={domain:[0,3000],budget:3,probes,hypotheses:declaredJaffleHypotheses,
  observations:[{input:0,output:values[0][1]}]};
 let plan;
 for(let i=0;i<=3;i++){
  spec.budget=Math.max(1,3-i);plan=planDeclaredProbes(spec);
  if(plan.state!=='probe'||i===3)break;
  spec.observations.push({input:plan.next,output:values[plan.next][1]});
 }
 let candidate=plan.state==='candidate'?plan.compatible[0]:null;
 const h=declaredJaffleHypotheses.find(x=>x.id===candidate);
 if(h)for(const input of plan.validationInputs)if(predictDeclared(h,input)!==values[input][1]){candidate=null;break;}
 const witness=candidate?values.find(([x,y])=>predictDeclared(h,x)!==y)??null:null;
 return {case:row.case,planState:plan.state,candidate,selectionObservations:spec.observations,
  fullDomainCounterexample:witness,domainSha256:row.domainSha256};
});
const sources=Object.fromEntries(['replay-dbt-duckdb-probes.mjs','declared-probe-planner.mjs',
 'jaffle-declared-workflow.mjs','DBT-DUCKDB-JAFFLE-EVIDENCE.json'].map(n=>[n,sha(read(n))]));
const report={scope:'Planner replay on actual dbt/DuckDB materialized synthetic domain outputs. Cached observations avoid rerunning dbt per probe. A match covers only the declared integer domain.',sources,rows};
const url=new URL('DBT-DUCKDB-PROBE-REPLAY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(url,data);
if(process.argv.includes('--verify')&&readFileSync(url,'utf8')!==data)throw Error('DuckDB probe replay differs');
console.log(JSON.stringify(rows.map(({case:c,candidate,fullDomainCounterexample})=>({case:c,candidate,fullDomainCounterexample}))));
