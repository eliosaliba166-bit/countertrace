import {readBoundedUtf8} from './audit-csv.mjs';
import {buildCaseReport,renderCaseReport} from './case-report.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const [manifest,orders,customers,joined,out,...extra]=process.argv.slice(2);
if(!manifest||!orders||!customers||!joined||!out||!(extra.length===0||extra.length===4&&extra[0]==='--dbt')){
 console.error('Usage: node investigate-case.mjs manifest.json orders.csv customers.csv joined.csv new-directory [--dbt manifest.json results.json capture-id]');process.exitCode=2;
}else try{
 const [m,o,c,j]=await Promise.all([manifest,orders,customers,joined].map(readBoundedUtf8));
 const dbt=extra.length?{manifest:JSON.parse(await readBoundedUtf8(extra[1])),
  results:JSON.parse(await readBoundedUtf8(extra[2])),declaredCaptureId:extra[3]}:undefined;
 const report=buildCaseReport(JSON.parse(m),{orders:o,customers:c,joined:j},{dbt});
 const html=renderCaseReport(report);
 await mkdir(out);
 await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 await writeFile(join(out,'report.html'),html,{flag:'wx'});
 console.log('Wrote report.json and report.html to the new directory.');
 process.exitCode=report.state==='abstain'?2:report.state==='review'?1:0;
}catch(e){console.error('Investigation failed: '+e.message);process.exitCode=2;}
