import {readBoundedUtf8} from './audit-csv.mjs';
import {auditTwoColumnExport} from './two-column-export-audit.mjs';
const [path,...flags]=process.argv.slice(2);
if(!path||flags.some(f=>!['--full','--budget=4','--budget=8','--budget=16'].includes(f))||
 flags.filter(f=>f.startsWith('--budget=')).length>1||flags.filter(f=>f==='--full').length>1){
 console.error('Usage: node audit-two-column-export.mjs <csv> [--budget=4|8|16] [--full]');process.exitCode=2;
}else{
 try{
  const budget=Number(flags.find(f=>f.startsWith('--budget='))?.split('=')[1]??8);
  console.log(JSON.stringify(auditTwoColumnExport(await readBoundedUtf8(path),{budget,full:flags.includes('--full')}),null,2));
 }catch(error){console.error(String(error.message).slice(0,200));process.exitCode=1;}
}
