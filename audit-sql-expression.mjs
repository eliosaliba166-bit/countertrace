import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readBoundedUtf8} from './audit-csv.mjs';
const [python,sqlglot,duckdb,path,raw='8',...extra]=process.argv.slice(2);
if(!python||!sqlglot||!duckdb||!path||!['4','8','16'].includes(raw)||extra.length){
 console.error('Usage: node audit-sql-expression.mjs <python> <sqlglot-target> <duckdb-target> <expression-file> [4|8|16]');
 process.exitCode=2;
}else{
 try{
  const expression=await readBoundedUtf8(path);
  if(expression.length>20000)throw Error('Expression exceeds 20,000 characters');
  const p=spawnSync(python,['-I',fileURLToPath(new URL('audit-sql-expression.py',import.meta.url)),
   '--sqlglot',sqlglot,'--duckdb',duckdb],{input:JSON.stringify({expression,budget:Number(raw)}),
   encoding:'utf8',timeout:30000,maxBuffer:1024*1024,windowsHide:true});
  if(p.error||p.status!==0)throw Error(p.stdout?.trim()||'Local audit failed');
  console.log(JSON.stringify(JSON.parse(p.stdout),null,2));
 }catch(e){console.error(String(e.message).slice(0,240));process.exitCode=1;}
}
