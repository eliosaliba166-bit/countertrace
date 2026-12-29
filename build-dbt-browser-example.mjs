import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const base='./evidence/dbt-duckdb/tenfold/';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const mb=read(base+'manifest.json'),rb=read(base+'run_results.json'),m=JSON.parse(mb),r=JSON.parse(rb);
if(m.metadata.invocation_id!==r.metadata.invocation_id)throw Error('Invocation mismatch');
function project(group){
 return Object.fromEntries(Object.entries(group??{}).map(([id,n])=>[id,{
  unique_id:id,resource_type:n.resource_type,depends_on:{nodes:n.depends_on?.nodes??[]},
  ...(n.test_metadata?.name?{test_metadata:{name:n.test_metadata.name}}:{}),
  ...(typeof n.column_name==='string'?{column_name:n.column_name}:{})
 }]));
}
const example={provenance:{scope:'Redacted projection of the local dbt/DuckDB tenfold run.',
 manifestSha256:sha(mb),resultsSha256:sha(rb),sourceDirectory:'evidence/dbt-duckdb/tenfold'},
 manifest:{metadata:{invocation_id:m.metadata.invocation_id},nodes:project(m.nodes),sources:project(m.sources)},
 results:{metadata:{invocation_id:r.metadata.invocation_id},
  results:r.results.map(({unique_id,status,failures})=>({unique_id,status,failures}))}};
const out=new URL('./browser/dbt-example.json',import.meta.url),data=JSON.stringify(example,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(out,data);
else if(readFileSync(out,'utf8')!==data)throw Error('Browser example differs');
console.log('Verified redacted dbt example from matching artifacts');
