import {readFile,stat} from 'node:fs/promises';
import {triageRelational} from './relational-triage.mjs';
try{
 const path=process.argv[2];if(!path||process.argv.length!==3)throw Error('Usage: node inspect-relational-snapshot.mjs snapshot.json');
 const info=await stat(path);if(!info.isFile()||info.size>16*1024*1024)throw Error('Expected a JSON file up to 16 MiB');
 const report=triageRelational(JSON.parse(await readFile(path,'utf8')));
 console.log(JSON.stringify(report,null,2));if(report.state==='review')process.exitCode=1;
}catch(error){console.error(error.message);process.exitCode=2;}
