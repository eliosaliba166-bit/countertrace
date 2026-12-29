import {recordedClose} from './core.mjs';

// Read-only, one-to-one lineage audit of recorded stage outputs.
// Row identity is supplied by the operator and must be stable across stages.
export function auditLineage(spec){
 if(!spec||!Array.isArray(spec.stages)||!spec.stages.length||spec.stages.length>12)
  throw Error('Provide 1–12 recorded stages');
 const names=new Set();let total=0;
 const stages=spec.stages.map(s=>{
  if(!s||typeof s.name!=='string'||!s.name.trim()||s.name.length>80||names.has(s.name)||
   !Number.isFinite(s.scale)||Math.abs(s.scale)>1e6||!Number.isFinite(s.offset)||Math.abs(s.offset)>1e12||
   !Array.isArray(s.rows)||s.rows.length>5000)throw Error('Invalid stage or contract');
  names.add(s.name);total+=s.rows.length;if(total>10000)throw Error('Too many rows');
  const map=new Map();
  for(const r of s.rows){
   if(!r||typeof r.id!=='string'||!r.id.trim()||r.id.length>120||map.has(r.id)||
    !Number.isFinite(r.input)||!Number.isFinite(r.output)||Math.abs(r.input)>1e15||Math.abs(r.output)>1e15)
    throw Error('Rows require unique string IDs and bounded finite values');
   map.set(r.id,{id:r.id,input:r.input,output:r.output});
  }
  return {...s,map};
 });
 if(!stages[0].map.size)throw Error('The first stage must contain source rows');
 const source=stages[0].map,results=[];let previous=null;
 const checked=(a,b)=>{
  if(!Number.isFinite(b)||Math.abs(b)>1e15)throw Error('Contract output exceeds supported range');
  return recordedClose(a,b,1);
 };
 for(const [index,s] of stages.entries()){
  const counts={rows:s.map.size,localViolations:0,linkMismatches:0,missingSourceIds:0,
   unexpectedIds:0,missingPreviousIds:0};
  const witnesses=[];let witnessCount=0;
  const note=(kind,id,detail={})=>{witnessCount++;if(witnesses.length<12)witnesses.push({kind,id,...detail});};
  for(const id of source.keys())if(!s.map.has(id)){counts.missingSourceIds++;note('missing source ID',id);}
  if(previous)for(const id of previous.keys())if(!s.map.has(id))counts.missingPreviousIds++;
  for(const [id,r] of s.map){
   if(!source.has(id)){counts.unexpectedIds++;note('unexpected ID',id);}
   if(previous){
    const p=previous.get(id);
    if(!p){note('no preceding row',id);}
    else if(!checked(r.input,p.output)){
     counts.linkMismatches++;note('input differs from preceding output',id,{input:r.input,previousOutput:p.output});
    }
   }
   const expected=s.scale*r.input+s.offset;
   if(!checked(r.output,expected)){
    counts.localViolations++;note('local contract violation',id,{input:r.input,observed:r.output,expected});
   }
  }
  results.push({name:s.name,index,counts,witnesses,witnessesTruncated:witnessCount>12});
  previous=s.map;
 }
 const last=stages.at(-1).map;let finalViolations=0,missingFinal=0;const finalWitnesses=[];
 for(const [id,r] of source){
  const end=last.get(id);
  if(!end){missingFinal++;continue;}
  let expected=r.input;
  for(const s of stages){expected=s.scale*expected+s.offset;
   if(!Number.isFinite(expected)||Math.abs(expected)>1e15)throw Error('Contract chain exceeds supported range');}
  if(!checked(end.output,expected)){
   finalViolations++;if(finalWitnesses.length<12)finalWitnesses.push({id,observed:end.output,expected});
  }
 }
 const first=results.find(s=>s.counts.localViolations||s.counts.linkMismatches||
  s.counts.missingSourceIds||s.counts.unexpectedIds||s.counts.missingPreviousIds);
 return {scope:'Recorded one-to-one stages only. The first observed divergence is a lead, not proof of root cause.',
  sourceRows:source.size,firstObservedDivergence:first?.name??null,stages:results,
  final:{violations:finalViolations,missing:missingFinal,witnesses:finalWitnesses},
  requiresHumanReview:!!first||!!finalViolations||!!missingFinal};
}

export function lineageExample(){
 const inputs=[10,20,30,40];
 return {stages:[
  {name:'Convert units',scale:2,offset:0,rows:inputs.map((x,i)=>({id:String(i+1),input:x,output:2*x+5}))},
  {name:'Apply adjustment',scale:1,offset:8,rows:inputs.map((x,i)=>({id:String(i+1),input:2*x+5,output:2*x+8}))},
  {name:'Export',scale:1,offset:0,rows:inputs.map((x,i)=>({id:String(i+1),input:2*x+8,output:2*x+8}))}
 ]};
}
