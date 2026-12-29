import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runRealDbtScenario} from './dbt-real-agent.mjs';
const [python,scratch,output]=process.argv.slice(2);
if(!python||!scratch||!output)throw Error('Usage: node evaluate-real-dbt.mjs python scratch-directory output.json');
const results=[];
for(const [scenario,upstreamCheck] of [['clean',false],['staging-scale',false],['orders-scale',false],
 ['duplicate-orders',false],['dual-scale',false],['compensating',false],['compensating',true]]){
 results.push(await runRealDbtScenario(python,scratch,scenario,{upstreamCheck}));
}
const names=['run-dbt-lab.mjs','dbt-real-agent.mjs','evaluate-real-dbt.mjs','dbt-sqlite-agent.mjs',
 'dbt-lab/dbt_project.yml','dbt-lab/profiles.yml','dbt-lab/seeds/raw_payments.csv',
 'dbt-lab/models/stg_payments.sql','dbt-lab/models/orders.sql','dbt-lab/macros/multiset_diff.sql',
 ...['orders_match_raw','staging_matches_raw','orders_match_stage','raw_valid'].map(n=>'dbt-lab/tests/'+n+'.sql')];
const sourceHashes=Object.fromEntries(await Promise.all(names.map(async n=>[n,
 createHash('sha256').update(await readFile(new URL(n,import.meta.url))).digest('hex')])));
const report={scope:'Actual local dbt Core 1.10.0 with dbt-sqlite 1.10.0. Synthetic project and faults. Artifact hashes refer to the original generated files in scratch. Invocation IDs and hashes vary on rerun.',
 sourceHashes,results};
await writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(results.map(r=>({scenario:r.scenario,upstreamCheck:r.upstreamCheck,
 state:r.outcome.state,tests:r.runs.map(x=>x.results.map(t=>[t.id,t.status]))})),null,2));
