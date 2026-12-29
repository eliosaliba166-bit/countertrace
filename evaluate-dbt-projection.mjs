import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {projectionDemo} from './dbt-projection-demo.mjs';
const read=n=>readFile(new URL('./examples/'+n,import.meta.url));
const mb=await read('dbt-expectations-manifest-projection.json'),rb=await read('dbt-expectations-results-projection.json');
const m=JSON.parse(mb),r=JSON.parse(rb),demo=projectionDemo(m,r);
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={scope:'Published dbt-expectations artifact projections. Original successful run and one synthetic status mutation. No dbt command was executed locally.',
 provenance:'examples/dbt-expectations-provenance.json',projectionHashes:{manifest:hash(mb),results:hash(rb)},
 schema:{manifest:m.metadata.dbt_schema_version,results:r.metadata.dbt_schema_version},
 original:{state:demo.original.state,coverage:demo.original.coverage,issues:demo.original.issues,
  repeatedDependencyNodes:demo.original.repeatedDependencyNodes},
 mutation:{test:demo.mutation.test,state:demo.mutation.state,failures:demo.mutation.failed.length,candidates:demo.mutation.ranked.length}};
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./DBT-PROJECTION-EVALUATION.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
