import {readBoundedUtf8} from './audit-csv.mjs';
import {planAutonomousJoin} from './autonomous-join-agent.mjs';
const [snapshot,observations,...extra]=process.argv.slice(2);
if(!snapshot||extra.length){
 console.error('Usage: node inspect-autonomous-join.mjs snapshot.json [observations.json]');process.exitCode=2;
}else try{
 const input=JSON.parse(await readBoundedUtf8(snapshot));
 const seen=observations?JSON.parse(await readBoundedUtf8(observations)):[];
 const plan=planAutonomousJoin(input,seen,3);
 console.log(JSON.stringify(plan,null,2));process.exitCode=plan.state==='candidate'?0:1;
}catch(e){console.error('Join planning failed: '+e.message);process.exitCode=2;}
