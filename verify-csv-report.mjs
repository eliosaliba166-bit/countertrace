import {isDeepStrictEqual} from 'node:util';
import {createCsvFileAudit,readBoundedUtf8} from './audit-csv.mjs';

export function verifyCsvAudit(saved,recomputed){
 if(!saved||saved.formatVersion!==2)throw Error('Unsupported CSV audit format');
 return isDeepStrictEqual(saved,recomputed);
}
async function readStdin(){
 const chunks=[];let length=0;
 for await(const chunk of process.stdin){
  length+=chunk.length;if(length>16*1024*1024)throw Error('Report exceeds 16 MiB');
  chunks.push(chunk);
 }
 return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Buffer.concat(chunks));
}
// Run this CLI only when invoked directly, including on Windows.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const [report,orders,payments,outputs,...extra]=process.argv.slice(2);
 if(!report||!orders||!payments||!outputs||extra.length){
  console.error('Usage: node verify-csv-report.mjs report.json|- orders.csv payments.csv outputs.csv');
  process.exitCode=2;
 }else try{
  const saved=JSON.parse(await (report==='-'?readStdin():readBoundedUtf8(report)));
  const recomputed=await createCsvFileAudit({orders,payments,outputs});
  const matches=verifyCsvAudit(saved,recomputed);
  console.log(JSON.stringify({matches,scope:'Recomputed from supplied exports. Matching does not authenticate the source.'}));
  process.exitCode=matches?0:1;
 }catch(error){console.error('Verification failed: '+error.message);process.exitCode=2;}
}
