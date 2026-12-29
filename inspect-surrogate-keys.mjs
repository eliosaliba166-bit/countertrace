import {readBoundedUtf8} from './audit-csv.mjs';
import {auditSurrogateKeys} from './surrogate-key-audit.mjs';
const [path,...extra]=process.argv.slice(2);
try{
 if(!path||extra.length)throw Error('Usage: node inspect-surrogate-keys.mjs keys.json');
 const input=JSON.parse(await readBoundedUtf8(path));
 const report=auditSurrogateKeys(input.rows,{nullAsEmpty:input.nullAsEmpty??false});
 console.log(JSON.stringify(report,null,2));if(report.collisionGroups)process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=2;}
