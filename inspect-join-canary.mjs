import {readBoundedUtf8} from './audit-csv.mjs';
import {planJoinCanary} from './join-canary.mjs';
try{
 const path=process.argv[2];
 if(!path||process.argv.length!==3)throw Error('Usage: node inspect-join-canary.mjs snapshot.json');
 const report=planJoinCanary(JSON.parse(await readBoundedUtf8(path)));
 console.log(JSON.stringify(report,null,2));
}catch(error){console.error(error.message);process.exitCode=2;}
