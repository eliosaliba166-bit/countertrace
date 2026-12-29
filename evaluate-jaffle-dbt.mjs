import {runJaffleDbt,jaffleScenarios} from './run-jaffle-dbt.mjs';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const [python,scratch,output]=process.argv.slice(2);
if(!python||!scratch||!output)throw Error('Usage: node evaluate-jaffle-dbt.mjs python scratch output');
const root=new URL('./',import.meta.url);
const names=['run-jaffle-dbt.mjs','evaluate-jaffle-dbt.mjs','dbt-sqlite-agent.mjs','dbt-lab/profiles.yml',
 ...(await readdir(new URL('dbt-jaffle-lab/',root),{recursive:true})).filter(n=>n.endsWith('.sql')||n.endsWith('.yml')).map(n=>'dbt-jaffle-lab/'+n.replaceAll('\\','/')),
 ...(await readdir(new URL('vendor/jaffle-shop/',root))).map(n=>'vendor/jaffle-shop/'+n)];
const hashes={};
for(const n of names)hashes[n]=createHash('sha256').update(await readFile(new URL(n,root))).digest('hex');
const scenarios=[];
for(const scenario of jaffleScenarios){
 const r=await runJaffleDbt(python,scratch,scenario);
 scenarios.push(r);
 console.log(scenario,r.outcome.state,r.outcome.observations.map(x=>x.test+':'+x.status).join(','));
}
await writeFile(output,JSON.stringify({scope:'Externally authored Jaffle Shop SQL and seed data, adapted to SQLite dbt. Faults and boundary tests were authored locally. This is not independent validation or production evidence. Compensating faults can conceal discrepancies in final totals.',hashes,scenarios},null,2)+'\n');
