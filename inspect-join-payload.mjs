import {readBoundedUtf8} from './audit-csv.mjs';
import {auditJoinPayloadCsv} from './join-payload-audit.mjs';
import {writeFile} from 'node:fs/promises';
const [orders,customers,joined,...extra]=process.argv.slice(2);
if(!orders||!customers||!joined||(extra.length&&!(extra.length===2&&extra[0]==='--output'&&extra[1]))){
 console.error('Usage: node inspect-join-payload.mjs orders.csv customers.csv joined.csv [--output new.json]');process.exitCode=2;
}else try{
 const [o,c,j]=await Promise.all([orders,customers,joined].map(readBoundedUtf8));
 const packet=auditJoinPayloadCsv({orders:o,customers:c,joined:j}),json=JSON.stringify(packet,null,2)+'\n';
 if(extra.length)await writeFile(extra[1],json,{flag:'wx'});else process.stdout.write(json);
 process.exitCode=packet.report.state==='review'?1:0;
}catch(e){console.error('Audit failed: '+e.message);process.exitCode=2;}
