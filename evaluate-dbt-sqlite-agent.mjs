import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runLocalDbtScenario,scenarios} from './dbt-sqlite-agent.mjs';
const results=[];
for(const scenario of scenarios)results.push(await runLocalDbtScenario(scenario));
const names=['dbt-sqlite-agent.mjs','dbt-feedback.mjs','dbt-learned-probe.mjs','dbt-open-set-guard.mjs',
 'dbt-learned-rank.mjs','DBT-RANK-MODEL-V2.json','dbt-robust-probe.mjs','dbt-context.mjs','dbt-triage.mjs',
 'evaluate-dbt-sqlite-agent.mjs'];
const sourceHashes=Object.fromEntries(await Promise.all(names.map(async n=>[n,
 createHash('sha256').update(await readFile(new URL(n,import.meta.url))).digest('hex')])));
const clean=results.find(r=>r.scenario==='clean'),hidden=results.find(r=>r.scenario==='compensating');
const report={scope:'Constructed SQLite scenarios. Checks compare multisets at declared boundaries. These are local executions, not dbt runs or production incidents.',
 initialObservationsIdenticalForCleanAndCompensating:JSON.stringify(clean.initial)===JSON.stringify(hidden.initial),
 results,sourceHashes};
const path=new URL('DBT-SQLITE-AGENT-EVIDENCE.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(path,JSON.stringify(report,null,2)+'\n');
else if(JSON.stringify(report)!==JSON.stringify(JSON.parse(await readFile(path,'utf8'))))throw Error('Agent evidence mismatch');
console.log(JSON.stringify(results.map(r=>({scenario:r.scenario,state:r.state,boundaries:r.boundaries})),null,2));
