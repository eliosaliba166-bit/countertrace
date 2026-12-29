import {readBoundedUtf8} from './audit-csv.mjs';
import {auditGroupCounts} from './group-count-audit.mjs';
const [path,...extra]=process.argv.slice(2);
if(!path||extra.length){console.error('Usage: node inspect-group-counts.mjs input.json');process.exitCode=2;}
else try{
 const report=auditGroupCounts(JSON.parse(await readBoundedUtf8(path)));
 console.log(JSON.stringify(report,null,2));
 process.exitCode=report.explanation==='Observed result is unexplained by these two comparisons'?1:0;
}catch(e){console.error('Group audit failed: '+e.message);process.exitCode=2;}
