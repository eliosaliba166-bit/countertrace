import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {recordedClose} from './core.mjs';

// Strict CSV parsing with quoted commas, escaped quotes and embedded newlines.
export function parseCsv(text,{maxRows=Infinity,maxColumns=Infinity,maxFieldLength=Infinity}={}){
 text=text.replace(/^\uFEFF/,'');
 const rows=[];let row=[],field='',quoted=false,closed=false;
 const append=c=>{field+=c;if(field.length>maxFieldLength)throw Error('CSV field limit exceeded');};
 const cell=()=>{if(row.length>=maxColumns)throw Error('CSV column limit exceeded');row.push(field);field='';closed=false;};
 const line=()=>{if(rows.length>=maxRows)throw Error('CSV row limit exceeded');cell();rows.push(row);row=[];};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){
   if(c==='"'){if(text[i+1]==='"'){append('"');i++;}else{quoted=false;closed=true;}}
   else append(c);
  }else if(c==='"'){
   if(field||closed)throw Error('Unexpected quote');quoted=true;
  }else if(c===',')cell();
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;line();}
  else {if(closed)throw Error('Unexpected character after closing quote');append(c);}
 }
 if(quoted)throw Error('Unclosed quoted field');
 if(field||closed||row.length)line();
 return rows;
}
const sum=()=>({value:0,correction:0});
function add(s,x){const y=x-s.correction,t=s.value+y;s.correction=(t-s.value)-y;s.value=t;}
function bucket(){return {count:0,violations:0,maxAbsoluteError:0,firstViolation:null,worstViolation:null,
 expected:sum(),observed:sum(),signed:sum(),absolute:sum()};}
function include(b,actual,want,pass,index,input){
 b.count++;if(!pass)b.violations++;
 const error=actual-want;
 if(!pass){
  const witness={row:index+1,input,observed:actual,expected:want};
  if(!b.firstViolation)b.firstViolation=witness;
  if(!b.worstViolation||Math.abs(error)>Math.abs(b.worstViolation.observed-b.worstViolation.expected))b.worstViolation=witness;
 }
 b.maxAbsoluteError=Math.max(b.maxAbsoluteError,Math.abs(error));
 add(b.expected,want);add(b.observed,actual);add(b.signed,error);add(b.absolute,Math.abs(error));
}
function summarize(b){
 return {count:b.count,violations:b.violations,maxAbsoluteError:b.maxAbsoluteError,
  meanAbsoluteError:b.absolute.value/b.count,signedError:b.signed.value,
  firstViolation:b.firstViolation,worstViolation:b.worstViolation,
  expectedSum:b.expected.value,observedSum:b.observed.value,
  aggregateMatches:recordedClose(b.observed.value,b.expected.value,Math.max(Math.abs(b.expected.value),Math.abs(b.observed.value))),
  cancellationRatio:b.absolute.value?Math.abs(b.signed.value)/b.absolute.value:null};
}
// Fit observed = slope * input + intercept on training rows. Preview an
// inverse correction only when separate held-out rows support both mappings.
function repairPreview(rows,scale,offset,violations){
 const decline=reason=>({state:'abstain',reason});
 if(!violations)return {state:'not needed'};
 const distinct=[...new Set(rows.map(r=>r.input))].sort((a,b)=>a-b);
 if(distinct.length<6)return decline('At least six distinct inputs are required for a train/holdout split');
 const reserved=new Set(distinct.filter((_,i)=>i%3===0));
 const train=rows.filter(r=>!reserved.has(r.input)),holdout=rows.filter(r=>reserved.has(r.input));
 const meanX=train.reduce((s,r)=>s+r.input,0)/train.length;
 const meanY=train.reduce((s,r)=>s+r.output,0)/train.length;
 const xx=train.reduce((s,r)=>s+(r.input-meanX)**2,0);
 if(xx<=1e-12*train.length*Math.max(1,meanX*meanX))return decline('Training inputs are insufficiently separated');
 const xy=train.reduce((s,r)=>s+(r.input-meanX)*(r.output-meanY),0);
 const slope=xy/xx,intercept=meanY-slope*meanX;
 const spread=Math.max(...train.map(r=>r.input))-Math.min(...train.map(r=>r.input));
 const yMagnitude=Math.max(...train.map(r=>Math.abs(r.output)),Number.MIN_VALUE);
 if(!Number.isFinite(slope)||!Number.isFinite(intercept)||Math.abs(slope)*spread<=1e-12*yMagnitude)
  return decline('Observed mapping cannot be safely inverted');
 const correctionScale=scale/slope,correctionOffset=offset-correctionScale*intercept;
 if(!Number.isFinite(correctionScale)||!Number.isFinite(correctionOffset)||
  Math.abs(correctionScale)>1e12||Math.abs(correctionOffset)>1e15)return decline('Correction is outside supported bounds');
 const observedReference=Math.max(...rows.map(r=>Math.abs(r.output)));
 const targetReference=Math.max(...rows.map(r=>Math.abs(scale*r.input+offset)));
 const trainingMatches=train.filter(r=>recordedClose(r.output,slope*r.input+intercept,observedReference)).length;
 if(trainingMatches!==train.length)return decline('Training rows do not support an affine mapping');
 const fitMatches=holdout.filter(r=>recordedClose(r.output,slope*r.input+intercept,observedReference)).length;
 const corrected=holdout.filter(r=>recordedClose(correctionScale*r.output+correctionOffset,scale*r.input+offset,targetReference)).length;
 if(fitMatches!==holdout.length||corrected!==holdout.length)
  return decline('Held-out rows do not support the affine correction');
 return {state:'review',requiresHumanApproval:true,trainingRows:train.length,holdoutRows:holdout.length,
  trainingMatches,fitMatches,corrected,validInputRange:[distinct[0],distinct.at(-1)],observedReference,
  targetContract:{scale,offset,reference:targetReference},
  observedFit:{slope,intercept},correction:{scale:correctionScale,offset:correctionOffset}};
}
// Preview a value within the observed range. This never writes to a pipeline.
export function previewCorrection(preview,{input,observed}){
 if(preview?.state!=='review'||!Array.isArray(preview.validInputRange)||preview.validInputRange.length!==2||
  preview.validInputRange.some(v=>!Number.isFinite(v))||preview.validInputRange[0]>preview.validInputRange[1]||
  !Number.isFinite(input)||!Number.isFinite(observed)||
  input<preview.validInputRange[0]||input>preview.validInputRange[1]||
  !Number.isFinite(preview.observedFit?.slope)||!Number.isFinite(preview.observedFit?.intercept)||
  !Number.isFinite(preview.observedReference)||
  !Number.isFinite(preview.targetContract?.scale)||!Number.isFinite(preview.targetContract?.offset)||
  !Number.isFinite(preview.targetContract?.reference)||
  !Number.isFinite(preview.correction?.scale)||!Number.isFinite(preview.correction?.offset))
  throw Error('Correction unavailable or input outside observed range');
 if(!recordedClose(observed,preview.observedFit.slope*input+preview.observedFit.intercept,preview.observedReference))
  throw Error('Observation differs from the validated fit');
 const result=preview.correction.scale*observed+preview.correction.offset;
 if(!Number.isFinite(result))throw Error('Non-finite correction');
 const target=preview.targetContract.scale*input+preview.targetContract.offset;
 if(!recordedClose(result,target,preview.targetContract.reference))
  throw Error('Correction fails the target contract at this input');
 return result;
}
export function auditCohorts(records,{scale,offset=0}){
 if(!Number.isFinite(scale)||!Number.isFinite(offset)||!Array.isArray(records)||!records.length||records.length>10000)
  throw Error('Provide a finite contract and 1–10000 records');
 const all=bucket(),groups=new Map();
 for(const [i,r] of records.entries()){
  if(!r||typeof r.group!=='string'||!r.group.trim()||r.group.length>100||
   !Number.isFinite(r.input)||!Number.isFinite(r.output)||Math.abs(r.input)>1e9||Math.abs(r.output)>1e15)
   throw Error('Invalid record at row '+(i+1));
  const want=scale*r.input+offset;
  if(!Number.isFinite(want)||Math.abs(want)>1e15)throw Error('Expected output outside supported range');
  if(!groups.has(r.group)){
   if(groups.size>=500)throw Error('Too many groups');
   groups.set(r.group,{...bucket(),rows:[]});
  }
  const pass=recordedClose(r.output,want,Math.max(Math.abs(scale*r.input),Math.abs(offset)));
  const group=groups.get(r.group);group.rows.push({input:r.input,output:r.output});
  include(all,r.output,want,pass,i,r.input);include(group,r.output,want,pass,i,r.input);
 }
 const global=summarize(all);
 return {scope:'Pointwise affine contract. Aggregate agreement can hide cancelling row errors.',
  global,groups:[...groups].map(([group,b])=>({group,...summarize(b),repairPreview:repairPreview(b.rows,scale,offset,b.violations)}))
   .sort((a,b)=>b.violations-a.violations||b.maxAbsoluteError-a.maxAbsoluteError||a.group.localeCompare(b.group)),
  aggregateMasksViolations:global.aggregateMatches&&global.violations>0};
}
export function csvRecords(text){
 const rows=parseCsv(text),header=rows.shift();
 if(!header||new Set(header).size!==header.length)throw Error('Missing or duplicate CSV headers');
 const indexes=['group','input','output'].map(h=>header.indexOf(h));
 if(indexes.some(i=>i<0))throw Error('CSV requires group,input,output headers');
 const number=s=>{
  if(typeof s!=='string'||!s.trim()||!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s.trim()))
   throw Error('Invalid numeric CSV value');
  return Number(s);
 };
 return rows.map(row=>{
  if(row.length!==header.length)throw Error('CSV column count mismatch');
  return {group:row[indexes[0]],input:number(row[indexes[1]]),output:number(row[indexes[2]])};
 });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const [path,scale,offset]=process.argv.slice(2);
 if(!path||scale===undefined||offset===undefined||!scale.trim()||!offset.trim())
  throw Error('Usage: node cohort-audit.mjs <trusted-local.csv> <scale> <offset>');
 if((await stat(path)).size>5*1024*1024)throw Error('CSV exceeds 5 MiB');
 const result=auditCohorts(csvRecords(await readFile(path,'utf8')),{scale:Number(scale),offset:Number(offset)});
 console.log(JSON.stringify(result,null,2));
}
