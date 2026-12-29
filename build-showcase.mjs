import {readFile,writeFile,mkdir,copyFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,relative,dirname,extname,sep,isAbsolute,join} from 'node:path';

const root=fileURLToPath(new URL('./',import.meta.url));
if(!process.argv[2])throw Error('Pass a new showcase directory outside the source tree');
const target=resolve(process.argv[2]),rel=relative(root,target);
if(!rel||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel)))throw Error('Build outside source');
const queue=['showcase-server.mjs','showcase.html','dbt-ai-review.html','Dockerfile','FAULT-MODEL.json','SHOWCASE-DEPLOYMENT.md',
 'boundary-lab-server.mjs','boundary-investigation-lab.mjs','boundary-investigator.mjs','DBT-BRANCH-INVESTIGATION-EVIDENCE.json',
 'agent-demo-server.mjs','example-incremental-issue.json','INCREMENTAL-AGENT-EVIDENCE.json','INCREMENTAL-AGENT-GUIDE.md',
 'evaluate-incremental-agent.mjs','agent-demo-server-test.mjs',
 'agent-container.mjs','Dockerfile.agent','agent-deployment-test.mjs','verify-agent-deployment.mjs','AGENT-DEPLOYMENT-EVIDENCE.json',
 'local-key-review.mjs','local-key-review-test.mjs',
 'dbt-agent-demo-server.mjs','evaluate-dbt-sqlite-agent.mjs','DBT-SQLITE-AGENT-EVIDENCE.json','DBT-RANK-MODEL-V2.json',
 'sqlite-key-encoding.mjs','render-sqlite-key.mjs','sqlite-key-encoding-test.mjs','evaluate-sqlite-key.mjs','SQLITE-KEY-EVIDENCE.json',
 'surrogate-key-audit.mjs','surrogate-view.mjs','inspect-surrogate-keys.mjs','example-surrogate-keys.json',
 'evaluate-surrogate-key.mjs','SURROGATE-KEY-EVIDENCE.json','PUBLIC-CASE-CONTEXT.md',
 'dbt-merge-evidence.mjs','inspect-dbt-merge.mjs','dbt-merge-evidence-test.mjs','source-agent-test.mjs',
 'example-compiled-merge.sql','example-incremental-followup.json','evaluate-source-agent.mjs',
 'SOURCE-AGENT-EVIDENCE.json','DBT-MERGE-SOURCE-GUIDE.md',
 'AGENT-TRACE-WALKTHROUGH.mp4','AGENT-VIDEO-EVIDENCE.json','build-agent-video.mjs','verify-agent-video.mjs',
 'example-payment-boundary.json','example-incremental-issue.json','ACTIVE-SQL-STUDY.json','JAFFLE-ACTIVE-STUDY.json','JAFFLE-ACTIVE-DOMAIN.json',
 'examples/dbt-manifest.json','examples/dbt-run-results.json',
 'examples/dbt-expectations-manifest-projection.json','examples/dbt-expectations-results-projection.json',
 'examples/dbt-expectations-provenance.json','vendor/dbt-expectations/LICENSE','vendor/dbt-expectations/ATTRIBUTION.md',
 ...['LICENSE','models-orders.sql','models-staging-stg_orders.sql','models-staging-stg_payments.sql',
  'seeds-raw_orders.csv','seeds-raw_payments.csv'].map(n=>'vendor/jaffle-shop/'+n)];
const files=new Set();
while(queue.length){
 const name=queue.pop(),path=resolve(root,name),local=relative(root,path).split(sep).join('/');
 if(local.startsWith('../')||isAbsolute(local)||!(await lstat(path)).isFile())throw Error('Invalid dependency '+name);
 if(files.has(local))continue;files.add(local);
 if(extname(local)!=='.mjs')continue;
 const code=await readFile(path,'utf8');
 // Follow static and dynamic literal module imports and worker URLs.
 const pattern=/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*|\bnew URL\(\s*)['"](\.\/[^'"]+\.mjs)['"]/g;
 for(const match of code.matchAll(pattern))queue.push(relative(root,resolve(dirname(path),match[1])));
}
await mkdir(target);
const entries=[];
for(const name of [...files].sort()){
 const dest=join(target,name);await mkdir(dirname(dest),{recursive:true});await copyFile(join(root,name),dest);
 entries.push({path:name,sha256:createHash('sha256').update(await readFile(dest)).digest('hex')});
}
await writeFile(join(target,'SHOWCASE-MANIFEST.json'),JSON.stringify({algorithm:'sha256',entries},null,2)+'\n');
console.log('Built '+entries.length+' curated showcase files in '+target);
