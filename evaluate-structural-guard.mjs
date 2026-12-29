import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {guardLabReport} from './structural-guard-lab.mjs';
const report=guardLabReport();report.dependencies={};
for(const name of ['evaluate-structural-guard.mjs','structural-guard-lab.mjs','dbt-structural-guard.mjs',
 'dbt-open-set-guard.mjs','dbt-context.mjs','dbt-robust-probe.mjs'])
 report.dependencies[name]=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
const url=new URL('./STRUCTURAL-GUARD-EVIDENCE.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(url,JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(await readFile(url,'utf8')))!==JSON.stringify(report))
 throw Error('Structural guard receipt differs');
console.log(JSON.stringify(report.cases.map(r=>({name:r.name,original:r.original.unknownWeightRange??null,
 grouped:r.grouped.unknownWeightRange??null,state:r.grouped.state}))));
