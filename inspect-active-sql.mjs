import {readBoundedUtf8} from './audit-csv.mjs';
import {diagnoseCents} from './active-sql-diagnosis.mjs';
import {pathToFileURL} from 'node:url';

// Replay only recorded observations. A missing observation becomes a request.
export function reviewRecordedCents(records,{budget=3}={}){
 if(!Array.isArray(records)||records.length>50)throw Error('Expected at most 50 recorded probes');
 const values=new Map();
 for(const r of records){
  if(!r||!Number.isSafeInteger(r.input)||r.input<0||r.input>3000||
   !Number.isSafeInteger(r.output)||values.has(r.input))throw Error('Invalid or duplicate observation');
  values.set(r.input,r.output);
 }
 const missing=Symbol('missing');let requested=null;
 try{
  return diagnoseCents(input=>{
   if(!values.has(input)){requested=input;throw missing;}
   return values.get(input);
  },{budget});
 }catch(error){
  if(error!==missing)throw error;
  return {state:'request',nextInput:requested,
   reason:'Supply the observed integer-cents output for this input in the local records.'};
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [path,...extra]=process.argv.slice(2);
  if(!path||extra.length)throw Error('Usage: node inspect-active-sql.mjs observations.json');
  console.log(JSON.stringify(reviewRecordedCents(JSON.parse(await readBoundedUtf8(path))),null,2));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
