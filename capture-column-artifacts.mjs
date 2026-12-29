import {prepareDbtLab} from './run-dbt-lab.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [python,scratch,out]=process.argv.slice(2);
if(!python||!scratch||!out)throw Error('Usage: node capture-column-artifacts.mjs python scratch new-directory');
const lab=await prepareDbtLab(python,scratch,'staging-scale');
const modelRun=await lab.artifactRecord('manifest.json');
lab.command(['test','--select','orders_match_raw','raw_valid','staging_matches_raw'],[0,1]);
const [m,r]=await Promise.all([lab.artifactRecord('manifest.json'),lab.artifactRecord('run_results.json')]);
if(m.data.metadata.invocation_id!==r.data.metadata.invocation_id)throw Error('Invocation mismatch');
const project=nodes=>Object.fromEntries(Object.entries(nodes??{}).map(([id,n])=>[id,{
 resource_type:n.resource_type,name:n.name,alias:n.alias,identifier:n.identifier,relation_name:n.relation_name,
 depends_on:{nodes:n.depends_on?.nodes??[]},compiled_code:n.compiled_code??
  (n.resource_type==='model'?modelRun.data.nodes[id]?.compiled_code:undefined)}]));
const manifest={metadata:{invocation_id:m.data.metadata.invocation_id},nodes:project(m.data.nodes),sources:project(m.data.sources)};
const results={metadata:{invocation_id:r.data.metadata.invocation_id},results:r.data.results.map(x=>({unique_id:x.unique_id,status:x.status}))};
const bytes=JSON.stringify(manifest,null,2)+'\n',receipt={scope:'Synthetic projection combining model-run compiled SQL with matching test-run artifacts.',
 originalManifestSha256:m.sha256,modelRunManifestSha256:modelRun.sha256,
 modelRunInvocationId:modelRun.data.metadata.invocation_id,originalResultsSha256:r.sha256,
 projectedManifestSha256:createHash('sha256').update(bytes).digest('hex')};
await mkdir(resolve(out));
for(const [name,content] of [['manifest.json',bytes],['results.json',JSON.stringify(results,null,2)+'\n'],
 ['receipt.json',JSON.stringify(receipt,null,2)+'\n']])await writeFile(join(resolve(out),name),content);
