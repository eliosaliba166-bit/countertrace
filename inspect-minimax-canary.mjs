import {readBoundedUtf8} from './audit-csv.mjs';
import {planFromEvidence} from './minimax-canary.mjs';
const path=process.argv[2];
if(!path)throw Error('Pass a JSON file containing an array of incremental observations');
console.log(JSON.stringify(planFromEvidence(JSON.parse(await readBoundedUtf8(path))),null,2));
