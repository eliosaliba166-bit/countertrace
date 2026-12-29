import {readBoundedUtf8} from './audit-csv.mjs';
import {reviewCompiledMerge} from './dbt-merge-evidence.mjs';
const [sqlPath,observationsPath,...extra]=process.argv.slice(2);
try{
 if(!sqlPath||!observationsPath||extra.length)throw Error('Usage: node inspect-dbt-merge.mjs compiled.sql observations.json');
 const [sql,text]=await Promise.all([sqlPath,observationsPath].map(readBoundedUtf8));
 const packet=JSON.parse(text);
 console.log(JSON.stringify(reviewCompiledMerge(sql,Array.isArray(packet)?packet:[packet]),null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
