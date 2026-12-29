import {runJaffleDbt} from './run-jaffle-dbt.mjs';
import {planContractCoverage} from './contract-coverage-planner.mjs';
import {mkdtemp,readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [python,scratch,output]=process.argv.slice(2);
if(!python||!scratch||!output)throw Error('Usage: node capture-jaffle-contract.mjs python scratch new-output.json');
const hash=b=>createHash('sha256').update(b).digest('hex');
const dir=await mkdtemp(join(resolve(scratch),'jaffle-contract-'));
await runJaffleDbt(python,dir,'compensating');
const entries=await readdir(dir);
if(entries.length!==1)throw Error('Unexpected lab directory');
const target=join(dir,entries[0],'project','target');
const [mb,rb]=await Promise.all(['manifest.json','run_results.json'].map(n=>readFile(join(target,n))));
const m=JSON.parse(mb),r=JSON.parse(rb);
const project=nodes=>Object.fromEntries(Object.entries(nodes??{}).map(([k,n])=>[k,{
 resource_type:n.resource_type,depends_on:{nodes:n.depends_on?.nodes??[]}}]));
const manifest={metadata:{invocation_id:m.metadata.invocation_id},nodes:project(m.nodes),sources:project(m.sources)};
const results={metadata:{invocation_id:r.metadata.invocation_id},results:r.results.map(x=>({unique_id:x.unique_id,status:x.status}))};
const contract=JSON.parse(await readFile(new URL('./example-boundary-contract.json',import.meta.url),'utf8'));
const plan=planContractCoverage(manifest,results,contract);
const evidence={scope:'Actual local dbt run on adapted Jaffle Shop models with a locally injected compensating fault. Latest invocation only. Artifact hashes are unauthenticated receipts.',
 receipt:{manifestSha256:hash(mb),resultsSha256:hash(rb),dbtVersion:m.metadata.dbt_version},
 manifest,results,contract,plan};
await writeFile(output,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({state:plan.state,boundaries:plan.boundaries.map(b=>b.status),proposed:plan.proposed},null,2));
