import {readFileSync} from 'node:fs';
import {rankDbtSources} from './dbt-source-review.mjs';
const [manifestPath,resultsPath]=process.argv.slice(2);
if(!manifestPath||!resultsPath){
 console.error('Usage: node inspect-dbt-sources.mjs manifest.json run_results.json');
 process.exitCode=1;
}else try{
 const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
 const results=JSON.parse(readFileSync(resultsPath,'utf8'));
 console.log(JSON.stringify(rankDbtSources(manifest,results),null,2));
}catch(error){
 console.error('Cannot review artifacts:',error.message);
 process.exitCode=1;
}
