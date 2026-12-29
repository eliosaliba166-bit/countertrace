import {readFile,stat} from 'node:fs/promises';
import {importLineageCsv,MAX_LINEAGE_CSV_BYTES} from './lineage-csv.mjs';
import {auditLineage} from './lineage.mjs';
import {assessLineage} from './lineage-agent.mjs';
const [path,...flags]=process.argv.slice(2);
if(!path||flags.some(f=>f!=='--fail-on-violation')||flags.length>1)
 throw Error('Usage: node inspect-lineage-csv.mjs <local.csv> [--fail-on-violation]');
const info=await stat(path);
if(!info.isFile()||info.size>MAX_LINEAGE_CSV_BYTES)throw Error('Expected a local CSV file of at most 1 MiB');
const spec=importLineageCsv(await readFile(path,'utf8')),audit=auditLineage(spec);
console.log(JSON.stringify({audit,assessment:assessLineage(spec)},null,2));
if(flags.includes('--fail-on-violation')&&audit.requiresHumanReview)process.exitCode=2;
