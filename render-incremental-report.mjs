import {writeFile} from 'node:fs/promises';
import {readBoundedUtf8} from './audit-csv.mjs';
import {incrementalReport} from './incremental-report.mjs';
const args=process.argv.slice(2);
try{
 const input=args.shift(),output=args[0]&&!args[0].startsWith('--')?args.shift():null;
 let sqlPath=null;
 if(args.length){if(args.length!==2||args[0]!=='--sql')throw Error('Invalid arguments');sqlPath=args[1];}
 if(!input)throw Error('Usage: node render-incremental-report.mjs observations.json [new-report.html] [--sql compiled.sql]');
 const sourceSql=sqlPath?await readBoundedUtf8(sqlPath):null;
 const html=incrementalReport(JSON.parse(await readBoundedUtf8(input)),{sourceSql});
 if(output)await writeFile(output,html,{flag:'wx'});else process.stdout.write(html);
}catch(e){console.error(e.message);process.exitCode=1;}
