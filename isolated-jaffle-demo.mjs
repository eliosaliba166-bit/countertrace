import {runIsolatedDiagnostic} from './isolation.mjs';
import {contracts} from './core.mjs';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const results={};
for(const [tool,state] of [['jaffle upstream','complete'],['jaffle scale mutation','review'],['jaffle rounding mutation','abstain']]){
 const r=await runIsolatedDiagnostic(contracts.temperature,tool,{timeoutMs:3000});
 assert.equal(r.state,'done',r.reason);assert.equal(r.result.agent.state,state);
 results[tool]={worker:r.state,agent:r.result.agent.state,model:r.result.agent.model,
  queries:r.result.agent.queries,status:r.result.report?.status};
}
const evidence={scope:'Actual vendored Jaffle staging SQL executed in an in-memory SQLite worker. Mutations are local. dbt and DuckDB were not run.',
 source:'https://github.com/dbt-labs/jaffle_shop_duckdb',results};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./ISOLATED-JAFFLE-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
