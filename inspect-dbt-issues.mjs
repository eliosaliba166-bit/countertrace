import {readFile} from 'node:fs/promises';
import {reviewDbtIssues} from './dbt-issue-review.mjs';
const args=process.argv.slice(2);
if(args.length!==3)throw Error('Usage: node inspect-dbt-issues.mjs manifest.json run-results.json issues.json');
const [manifest,results,issues]=await Promise.all(args.map(async p=>JSON.parse(await readFile(p,'utf8'))));
console.log(JSON.stringify(reviewDbtIssues(manifest,results,issues),null,2));
