import {auditRelationalFiles} from './relational-csv.mjs';
import {writeFile} from 'node:fs/promises';
const [orders,customers,joined,...extra]=process.argv.slice(2);
if(!orders||!customers||!joined||(extra.length&&!(extra.length===2&&extra[0]==='--output'&&extra[1]))){
 console.error('Usage: node inspect-relational-csv.mjs orders.csv customers.csv joined.csv [--output new-packet.json]');process.exitCode=2;
}else try{
 const packet=await auditRelationalFiles({orders,customers,joined});
 const json=JSON.stringify(packet,null,2)+'\n';
 if(extra.length)await writeFile(extra[1],json,{flag:'wx',encoding:'utf8'});
 else process.stdout.write(json);
 process.exitCode=packet.report.state==='review'?1:0;
}catch(error){console.error('Audit failed: '+error.message);process.exitCode=2;}
