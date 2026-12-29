import {assessLineage} from './lineage-agent.mjs';
import {recordedClose} from './core.mjs';

// Exhaustive only over an explicitly declared finite input lattice.
export function verifyLineageDomain(spec,observe,domains,{maxCalls=10000}={}){
 if(typeof observe!=='function'||!domains||typeof domains!=='object'||Array.isArray(domains)||
  !Number.isSafeInteger(maxCalls)||maxCalls<1||maxCalls>10000)throw Error('Invalid domain verification options');
 const assessment=assessLineage(spec);
 const names=new Set(spec.stages.map(s=>s.name));
 for(const name of Object.keys(domains))if(!names.has(name))throw Error('Unknown domain stage');
 let calls=0;
 const decisions=assessment.decisions.map((d,i)=>{
  const result={stage:d.stage,state:'not checked',checked:0,domain:null,witness:null,proposal:null};
  const decline=reason=>({...result,state:'abstain',reason});
  if(d.state==='not needed')return {...result,state:'not needed'};
  if(d.state!=='review')return decline('Recorded assessment did not produce a candidate');
  const domain=Object.hasOwn(domains,d.stage)?domains[d.stage]:null;
  if(!domain)return decline('No declared finite domain');
  const {firstTick,lastTick,ticksPerUnit}=domain;
  if(!Number.isSafeInteger(firstTick)||!Number.isSafeInteger(lastTick)||
   !Number.isSafeInteger(ticksPerUnit)||ticksPerUnit<1||ticksPerUnit>1000000||
   firstTick>=lastTick||!Number.isSafeInteger(lastTick-firstTick+1))return decline('Invalid finite domain');
  const size=lastTick-firstTick+1,lo=firstTick/ticksPerUnit,hi=lastTick/ticksPerUnit;
  const [min,max]=d.proposal.validInputRange;
  if(lo<min||hi>max||size>9996)return decline('Domain exceeds recorded range or size limit');
  result.domain={firstTick,lastTick,ticksPerUnit,size};
  if(maxCalls-calls<size+4)return decline('Insufficient budget for complete domain and stability checks');
  const stage=spec.stages[i],sorted=[...stage.rows].sort((a,b)=>a.input-b.input);
  const query=x=>{
   if(calls>=maxCalls)throw Error('Call budget exhausted');
   calls++;const y=observe(stage.name,x);
   if(!Number.isFinite(y)||Math.abs(y)>1e15)throw Error('Invalid tool observation');
   return y;
  };
  try{
   for(const anchor of [sorted[0],sorted.at(-1)])
    if(!recordedClose(query(anchor.input),anchor.output,1))return decline('Live tool disagrees with recorded anchors');
   let first,last,previousInput=-Infinity;
   for(let tick=firstTick;tick<=lastTick;tick++){
    const input=tick/ticksPerUnit;
    if(input<=previousInput)return decline('Domain values are not distinguishable in floating point');
    previousInput=input;const observed=query(input);
    if(tick===firstTick)first=observed;
    last=observed;
    const corrected=d.proposal.scale*observed+d.proposal.offset,expected=stage.scale*input+stage.offset;
    result.checked++;
    if(!recordedClose(corrected,expected,1)){
     result.witness={tick,input,observed,corrected,expected};
     return decline('Candidate failed an enumerated domain value');
    }
   }
   if(!recordedClose(query(lo),first,1)||!recordedClose(query(hi),last,1))
    return decline('Repeated domain endpoints changed');
   return {...result,state:'review',reason:'All declared lattice values passed once and endpoints repeated',
    proposal:d.proposal};
  }catch(error){return decline(String(error.message||error));}
 });
 return {calls,maxCalls,decisions,scope:'Enumeration covers only the declared finite lattice and observed tool executions. It does not establish future behavior, continuous inputs or downstream replay.'};
}
