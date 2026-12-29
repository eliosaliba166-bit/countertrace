import {parseCsv} from './cohort-audit.mjs';
import {readBoundedUtf8} from './audit-csv.mjs';
import {reviewIncrementalEvidence} from './incremental-review.mjs';
import {incrementalReport} from './incremental-report.mjs';
import {pathToFileURL} from 'node:url';

function keyCell(s){
 if(s==='\\N')return null;
 if(s.startsWith('\\\\'))return s.slice(1);
 if(s.startsWith('\\'))throw Error('Escape a leading backslash by doubling it');
 return s;
}
export function incrementalCsvRows(text){
 if(typeof text!=='string'||!text.isWellFormed())throw Error('Invalid Unicode CSV');
 const [header,...rows]=parseCsv(text,{maxRows:1001,maxColumns:3,maxFieldLength:100});
 if(!header||header.length!==3||new Set(header).size!==3||
  !['kind','name','count'].every(k=>header.includes(k)))throw Error('Expected kind,name,count headers');
 const indexes=['kind','name','count'].map(k=>header.indexOf(k));
 return rows.map((row,i)=>{
  if(row.length!==3)throw Error('Wrong column count at row '+(i+2));
  const [kind,name,count]=indexes.map(j=>row[j]);
  if(!/^-?\d+$/.test(count)||!Number.isSafeInteger(Number(count))||Math.abs(Number(count))>1e9)
   throw Error('Invalid integer count at row '+(i+2));
  return {kind:keyCell(kind),name:keyCell(name),count:Number(count)};
 });
}
export function incrementalCsvEpisode({initial,incoming,observed}){
 const episode=Object.fromEntries(Object.entries({initial,incoming,observed}).map(([k,v])=>[k,incrementalCsvRows(v)]));
 // Enforce the same row and incoming-key contract as JSON intake.
 reviewIncrementalEvidence([episode]);return episode;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [initial,incoming,observed,mode,...extra]=process.argv.slice(2);
 try{
  if(!initial||!incoming||!observed||extra.length||mode&&!['--html','--json'].includes(mode))
   throw Error('Usage: node incremental-csv.mjs initial.csv incoming.csv observed.csv [--html|--json]');
  const texts=await Promise.all([initial,incoming,observed].map(readBoundedUtf8));
  const episode=incrementalCsvEpisode({initial:texts[0],incoming:texts[1],observed:texts[2]});
  process.stdout.write(mode==='--html'?incrementalReport(episode):JSON.stringify(episode,null,2)+'\n');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
