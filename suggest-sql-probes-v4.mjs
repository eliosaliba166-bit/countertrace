import {spawnSync} from 'node:child_process';
import {readBoundedUtf8} from './audit-csv.mjs';
import {fileURLToPath} from 'node:url';
const [python,deps,path,raw='8',...extra]=process.argv.slice(2);
if(!python||!deps||!path||extra.length||!['4','8','16'].includes(raw)){
 console.error('Usage: node suggest-sql-probes.mjs <python> <sqlglot-target> <expression-file> [4|8|16]');
 process.exitCode=2;
}else{
 try{
  const sql=await readBoundedUtf8(path);
  if(sql.length>20000)throw Error('Expression exceeds 20,000 characters');
  const result=spawnSync(python,['-I',fileURLToPath(new URL('./sql-boundary-candidates-v4.py',import.meta.url)),'--deps',deps],
   {input:JSON.stringify([sql]),encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024,windowsHide:true});
  if(result.error||result.status!==0)throw Error('Parser unavailable or expression unsupported');
  const [plan]=JSON.parse(result.stdout);
  console.log(JSON.stringify({scope:'Suggested inputs only. SQL was parsed and never executed.',
   recognizedPredicates:plan.recognizedPredicates,probes:plan.pairs.slice(0,Number(raw))},null,2));
 }catch(error){console.error(String(error.message).slice(0,200));process.exitCode=1;}
}
