import {readBoundedUtf8} from './audit-csv.mjs';
import {gateCapture} from './capture-gate.mjs';
import {writeFile} from 'node:fs/promises';
const [manifest,orders,customers,joined,...extra]=process.argv.slice(2);
if(!manifest||!orders||!customers||!joined||(extra.length&&!(extra.length===2&&extra[0]==='--output'&&extra[1]))){
 console.error('Usage: node inspect-capture.mjs manifest.json orders.csv customers.csv joined.csv [--output new.json]');process.exitCode=2;
}else try{
 const [m,o,c,j]=await Promise.all([manifest,orders,customers,joined].map(readBoundedUtf8));
 const report=gateCapture(JSON.parse(m),{orders:o,customers:c,joined:j}),json=JSON.stringify(report,null,2)+'\n';
 if(extra.length)await writeFile(extra[1],json,{flag:'wx'});else process.stdout.write(json);
 process.exitCode=report.state==='abstain'?2:report.audit.report.state==='review'?1:0;
}catch(e){console.error('Capture check failed: '+e.message);process.exitCode=2;}
