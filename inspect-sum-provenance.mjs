import {readBoundedUtf8} from './audit-csv.mjs';
import {auditSumProvenance} from './sum-provenance.mjs';
if(process.argv.length!==3){
 console.error('Usage: node inspect-sum-provenance.mjs records.json');process.exitCode=2;
}else try{
 const input=JSON.parse(await readBoundedUtf8(process.argv[2]));
 const report=auditSumProvenance(input);
 console.log(JSON.stringify({formatVersion:1,report},null,2));
 process.exitCode=report.requiresHumanReview?1:0;
}catch(error){console.error('Audit failed: '+error.message);process.exitCode=2;}
