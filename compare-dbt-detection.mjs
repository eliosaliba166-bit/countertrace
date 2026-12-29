import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {planDeclaredProbes,predictDeclared} from './declared-probe-planner.mjs';
import {declaredJaffleHypotheses} from './jaffle-declared-workflow.mjs';

// Compare actual dbt test outcomes with a replay of the planner on the same
// materialized outputs. The custom amount test has an explicit business contract.
const read=n=>readFileSync(new URL(n,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const study=JSON.parse(read('DBT-DUCKDB-JAFFLE-EVIDENCE.json'));
const probes=[0,1,49,50,99,100,499,500,999,1000,1234,1499,1500,1777,1999,2000,2345,2500,2999,3000];
const rows=study.rows.map(row=>{
 const prefix='evidence/dbt-duckdb/'+row.case+'/';
 const domain=read(prefix+'domain.json'),results=read(prefix+'run_results.json');
 if(sha(domain)!==row.domainSha256||sha(results)!==row.resultsSha256)throw Error('Evidence hash mismatch');
 const values=JSON.parse(domain),statuses=Object.fromEntries(JSON.parse(results).results.map(r=>[r.unique_id,r.status]));
 const spec={domain:[0,3000],budget:3,probes,hypotheses:declaredJaffleHypotheses,observations:[{input:0,output:values[0][1]}]};
 let plan;
 for(let i=0;i<=3;i++){
  spec.budget=Math.max(1,3-i);plan=planDeclaredProbes(spec);
  if(plan.state!=='probe'||i===3)break;
  spec.observations.push({input:plan.next,output:values[plan.next][1]});
 }
 const candidate=plan.state==='candidate'?plan.compatible[0]:null;
 const hypothesis=declaredJaffleHypotheses.find(h=>h.id===candidate);
 const witness=hypothesis?values.find(([x,y])=>predictDeclared(hypothesis,x)!==y)??null:null;
 const contractWitness=values.find(([x,y])=>x!==y)??null;
 const amount=statuses['test.ct_jaffle.amount_matches_raw'],count=statuses['test.ct_jaffle.row_count_matches'];
 if(!['pass','fail'].includes(amount)||!['pass','fail'].includes(count))throw Error('Missing test result');
 return {case:row.case,dbtRowCountDetected:count==='fail',dbtAmountContractDetected:amount==='fail',
  countertraceCandidate:candidate,candidateRefutedByFullAudit:!!witness,candidateWitness:witness,
  identityContractViolation:!!contractWitness,contractWitness,
  selectionInputs:spec.observations.length,domainRows:values.length};
});
const sources=Object.fromEntries(['compare-dbt-detection.mjs','declared-probe-planner.mjs','jaffle-declared-workflow.mjs','DBT-DUCKDB-JAFFLE-EVIDENCE.json'].map(n=>[n,sha(read(n))]));
const report={scope:'Three controlled cases on the same dbt/DuckDB artifacts. The custom dbt amount assertion and full-domain Countertrace audit both use the declared identity contract. Planner replay uses cached outputs; costs are not comparable to a live dbt run. No production superiority established.',sources,rows};
const url=new URL('DBT-DETECTION-COMPARISON.json',import.meta.url),serialized=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(url,serialized);
if(process.argv.includes('--verify')&&readFileSync(url,'utf8')!==serialized)throw Error('Comparison differs');
console.log(JSON.stringify(rows));
