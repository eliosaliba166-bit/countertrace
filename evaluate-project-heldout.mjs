import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {evaluateProjectHoldout} from './project-heldout-ranker.mjs';
const report=evaluateProjectHoldout();
report.dependencies={};
for(const name of ['project-heldout-ranker.mjs','evaluate-project-heldout.mjs','DATATRACE-STATIC-FIXTURE.json',
 'evaluate-datatrace.mjs','dbt-source-review.mjs','dbt-learned-rank.mjs','dbt-issue-ranker.mjs',
 'dbt-context.mjs','dbt-triage.mjs','DBT-RANK-MODEL-V2.json'])
 report.dependencies[name]=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
const url=new URL('./PROJECT-HELDOUT-RANKER.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(url,JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(await readFile(url,'utf8')))!==JSON.stringify(report))
 throw Error('Project-held-out receipt differs');
console.log(JSON.stringify(report.metrics));
