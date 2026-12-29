import {readFile,stat} from 'node:fs/promises';
import {triageDbt} from './dbt-triage.mjs';
import {contextDbt} from './dbt-context.mjs';
import {planDbtProbe} from './dbt-probe-plan.mjs';
import {rankDbtLearned} from './dbt-learned-rank.mjs';
import {robustDbtProbe} from './dbt-robust-probe.mjs';
async function read(path){
 const info=await stat(path);
 if(!info.isFile()||info.size>16*1024*1024)throw Error('Expected a file up to 16 MiB');
 return JSON.parse(await readFile(path,'utf8'));
}
try{
 const args=process.argv.slice(2),mode=['--context','--contrast','--plan','--learned','--robust-plan'].includes(args[0])?args.shift():null;
 if(args.length!==2)throw Error('Usage: node inspect-dbt-artifacts.mjs [--context|--contrast|--plan|--learned|--robust-plan] manifest.json run_results.json');
 const manifest=await read(args[0]),results=await read(args[1]);
 const report=mode==='--robust-plan'?robustDbtProbe(manifest,results):
  mode==='--learned'?rankDbtLearned(manifest,results):
  mode==='--plan'?planDbtProbe(manifest,results):
  mode?contextDbt(manifest,results,{usePassEvidence:mode==='--contrast'}):triageDbt(manifest,results);
 console.log(JSON.stringify(report,null,2));
 if(report.state!=='no observed failures')process.exitCode=1;
}catch(error){console.error(error.message);process.exitCode=2;}
