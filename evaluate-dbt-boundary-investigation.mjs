import {runDbtBoundaryInvestigation} from './dbt-boundary-investigation.mjs';
import {labScenarios} from './run-dbt-lab.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [python,scratch,...args]=process.argv.slice(2);
const requested=args.filter(a=>a!=='--save');
if(!python||!scratch)throw Error('Pass Python, existing scratch directory and optional scenario names');
const scenarios=requested.length?requested:labScenarios;
if(new Set(scenarios).size!==scenarios.length||scenarios.some(s=>!labScenarios.includes(s)))throw Error('Invalid scenarios');
const source={};
for(const name of ['dbt-boundary-investigation.mjs','boundary-investigator.mjs','contract-coverage-planner.mjs',
 'dbt-feedback.mjs','run-dbt-lab.mjs','example-boundary-contract.json'])
 source[name]=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
const rows=[];
for(const scenario of scenarios){
 const row=await runDbtBoundaryInvestigation(python,scratch,scenario);rows.push(row);
 console.log(scenario+' · '+row.outcome.state+' · '+row.runs.length+' dbt test invocations');
}
const report={scope:'Actual local dbt Core and SQLite on the bundled synthetic project. Each follow-up is a separate dbt test invocation. Receipts are unauthenticated local records. No production or independent operator outcomes.',toolTimeoutMs:150000,source,rows};
if(args.includes('--save'))await writeFile(new URL('./DBT-BRANCH-INVESTIGATION-EVIDENCE.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
