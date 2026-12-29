import {readFileSync} from 'node:fs';
import {planSourceEvidence} from './dbt-source-probes.mjs';
const [manifest,results]=process.argv.slice(2);
if(!manifest||!results){
 console.error('Usage: node inspect-source-evidence.mjs manifest.json run_results.json');
 process.exitCode=1;
}else try{
 console.log(JSON.stringify(planSourceEvidence(JSON.parse(readFileSync(manifest,'utf8')),
  JSON.parse(readFileSync(results,'utf8'))),null,2));
}catch(error){
 console.error('Cannot plan evidence:',error.message);
 process.exitCode=1;
}
