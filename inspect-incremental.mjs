import {readBoundedUtf8} from './audit-csv.mjs';
import {reviewIncremental,reviewIncrementalEvidence} from './incremental-review.mjs';
const [path,...extra]=process.argv.slice(2);
try{
 if(!path||extra.length)throw Error('Usage: node inspect-incremental.mjs packet.json');
 const packet=JSON.parse(await readBoundedUtf8(path));
 console.log(JSON.stringify(Array.isArray(packet)?reviewIncrementalEvidence(packet):reviewIncremental(packet),null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
