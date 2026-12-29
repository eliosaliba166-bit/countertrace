import {readFile} from 'node:fs/promises';
import {reviewDbtColumns} from './dbt-column-review.mjs';
const [m,r,c,mode]=process.argv.slice(2);
if(!m||!r||!c||(mode!==undefined&&mode!=='--predicate-ranking'))
 throw Error('Usage: node inspect-dbt-columns.mjs manifest.json results.json column-context.json [--predicate-ranking]');
const [manifest,results,context]=await Promise.all([readFile(m),readFile(r,'utf8'),readFile(c,'utf8')]);
console.log(JSON.stringify(reviewDbtColumns(manifest,JSON.parse(results),JSON.parse(context),
 {predicateRanking:mode==='--predicate-ranking'}),null,2));
