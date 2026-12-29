import {readBoundedUtf8} from './audit-csv.mjs';
import {runIncrementalAgent} from './incremental-agent.mjs';
import {sqlIncremental} from './incremental-study.mjs';
import {incrementalModels} from './incremental-review.mjs';
const [path,model,flag,sqlPath,...extra]=process.argv.slice(2);
try{
 if(!path||!incrementalModels.includes(model)||extra.length||
  flag!==undefined&&(flag!=='--sql'||!sqlPath))
  throw Error('Usage: node run-incremental-agent.mjs observations.json simulated-model [--sql compiled.sql]');
 const episodes=JSON.parse(await readBoundedUtf8(path));
 const sourceSql=sqlPath?await readBoundedUtf8(sqlPath):null;
 const result=await runIncrementalAgent(episodes,({initial,incoming})=>sqlIncremental(model,initial,incoming),{sourceSql});
 console.log(JSON.stringify({tool:'Local SQLite simulation of '+model,...result},null,2));
 if(result.state!=='review')process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=2;}
