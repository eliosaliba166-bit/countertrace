import {assessLineage} from './lineage-agent.mjs';
import {recordedClose} from './core.mjs';

// A trusted synchronous observer is supplied by the local operator. This
// function only reads values and never changes a pipeline or a recorded file.
export function verifyLineageLive(spec,observe,{maxCalls=40,seed=0,freshProbes=4}={}){
 if(typeof observe!=='function'||!Number.isInteger(maxCalls)||maxCalls<1||maxCalls>100||
  !Number.isInteger(freshProbes)||freshProbes<1||freshProbes>32||
  !Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid live verification options');
 const assessment=assessLineage(spec);
 let calls=0,state=seed>>>0;
 const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
 const decisions=assessment.decisions.map((d,i)=>{
  const result={stage:d.stage,state:'not checked',reason:null,rows:[],proposal:null};
  const decline=reason=>({...result,state:'abstain',reason});
  if(d.state==='not needed')return {...result,state:'not needed',reason:'No local violation observed'};
  if(d.state!=='review')return decline('Recorded assessment did not produce a candidate');
  // Two recorded anchors, fresh inputs and one repeat of a new input.
  if(maxCalls-calls<freshProbes+3)return decline('Insufficient remaining call budget');
  const stage=spec.stages[i],sorted=[...stage.rows].sort((a,b)=>a.input-b.input);
  const lo=sorted[0].input,hi=sorted.at(-1).input,used=new Set(sorted.map(r=>r.input));
  const query=x=>{
   if(calls>=maxCalls)throw Error('Call budget exhausted');
   calls++;const y=observe(stage.name,x);
   if(!Number.isFinite(y)||Math.abs(y)>1e15)throw Error('Non-finite or out-of-range observation');
   return y;
  };
  try{
   for(const anchor of [sorted[0],sorted.at(-1)]){
    const observed=query(anchor.input);
    result.rows.push({kind:'recorded anchor',input:anchor.input,observed,expected:anchor.output,
     passes:recordedClose(observed,anchor.output,1)});
    if(!result.rows.at(-1).passes)return decline('Live tool disagrees with recorded anchors');
   }
   let first=null;
   for(let k=0;k<freshProbes;k++){
    let x;
    for(let attempt=0;attempt<20;attempt++){
     const candidate=lo+(hi-lo)*(k+.1+.8*random())/freshProbes;
     if(Number.isFinite(candidate)&&candidate>lo&&candidate<hi&&!used.has(candidate)){x=candidate;break;}
    }
    if(x===undefined)return decline('Cannot select distinct fresh inputs');
    used.add(x);
    const observed=query(x),corrected=d.proposal.scale*observed+d.proposal.offset;
    const expected=stage.scale*x+stage.offset,passes=recordedClose(corrected,expected,1);
    result.rows.push({kind:'fresh correction',input:x,observed,corrected,expected,passes});
    if(!passes)return decline('Candidate failed a fresh tool observation');
    if(first===null)first={x,observed};
   }
   const repeated=query(first.x),stable=recordedClose(repeated,first.observed,1);
   result.rows.push({kind:'repeat',input:first.x,observed:repeated,expected:first.observed,passes:stable});
   if(!stable)return decline('Repeated fresh observation changed');
   return {...result,state:'review',reason:'Fresh probes passed within the recorded input range',
    proposal:d.proposal};
  }catch(error){return decline(String(error.message||error));}
 });
 return {seed,maxCalls,freshProbes,calls,decisions,scope:'Trusted local read-only tool observations at sampled inputs. No changes applied. Fresh probes do not prove behavior elsewhere or validate downstream replay.'};
}
