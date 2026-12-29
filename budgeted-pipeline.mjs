import {numericallyClose} from './core.mjs';

// Screen declared stage contracts, then spend remaining calls investigating
// observed failures. Endpoint screens never certify arbitrary transformations.
export function inspectBudgetedPipeline(stages,{min,max,maxCalls=32}={}){
 if(!Array.isArray(stages)||!stages.length||stages.length>12||
  !Number.isFinite(min)||!Number.isFinite(max)||min>=max||
  !Number.isInteger(maxCalls)||maxCalls<1||maxCalls>100)throw Error('Invalid inspection request');
 const names=new Set(),entries=[];
 for(const stage of stages){
  if(!stage||typeof stage.name!=='string'||!stage.name||names.has(stage.name)||
   typeof stage.transform!=='function'||!Number.isFinite(stage.scale)||!Number.isFinite(stage.offset))
   throw Error('Invalid stage');
  names.add(stage.name);
  const points=[...[min,max].sort((a,b)=>Math.abs(b)-Math.abs(a)),(min+max)/2];
  const ref=Math.max(Math.abs(stage.scale*min),Math.abs(stage.scale*max),Math.abs(stage.offset));
  if(!Number.isFinite(ref)||ref>1e15||new Set(points).size!==3)throw Error('Stage range unsupported');
  entries.push({name:stage.name,transform:stage.transform,scale:stage.scale,offset:stage.offset,
   points,ref,rows:[],error:null});
  const a=stage.scale*min+stage.offset,b=stage.scale*max+stage.offset;
  min=Math.min(a,b);max=Math.max(a,b);
 }
 let calls=0;
 const probe=(entry,index)=>{
  if(calls>=maxCalls||entry.error)return false;
  const x=entry.points[index];calls++;
  try{
   const observed=entry.transform(x),expected=entry.scale*x+entry.offset;
   if(!Number.isFinite(observed))throw Error('Non-finite observation');
   entry.rows.push({x,observed,expected,passes:numericallyClose(observed,expected,entry.ref)});
  }catch(error){entry.error=String(error.message||error);}
  return true;
 };
 for(const entry of entries)probe(entry,0);
 for(const entry of entries)probe(entry,1);
 // Investigate only observed failures. Clean screens retain limited coverage.
 for(const entry of entries){
  if(entry.rows.some(r=>!r.passes)&&entry.rows.length===2)probe(entry,2);
 }
 const results=entries.map(e=>({name:e.name,rows:e.rows,error:e.error,
  state:e.error?'tool error':!e.rows.length?'untested':e.rows.some(r=>!r.passes)?
   (e.rows.length===3?'violation investigated':'violation partial'):
   'screened only'}));
 return {calls,maxCalls,results,scope:'Declared stage inputs only. Screened stages may contain unobserved faults.',
  requiresHumanReview:true,observedViolations:results.filter(r=>r.state.startsWith('violation')).map(r=>r.name)};
}

export function budgetedExample(maxCalls=20){
 const stages=Array.from({length:8},(_,i)=>({name:'Stage '+(i+1),scale:1,offset:0,
  transform:x=>x+(i===2?3:i===5?-3:0)}));
 return {screen:inspectBudgetedPipeline(stages,{min:-10,max:20,maxCalls}),
  full:inspectFullPipeline(stages,{min:-10,max:20}),
  early:inspectEarlyExitPipeline(stages,{min:-10,max:20,maxCalls:24})};
}

// Fixed three-point comparison using the same declared ranges and probe order.
export function inspectFullPipeline(stages,{min,max}){
 let calls=0;const flagged=[];
 for(const stage of stages){
  const ref=Math.max(Math.abs(stage.scale*min),Math.abs(stage.scale*max),Math.abs(stage.offset));
  let failed=false;
  for(const x of [min,max,(min+max)/2]){
   calls++;if(!numericallyClose(stage.transform(x),stage.scale*x+stage.offset,ref))failed=true;
  }
  if(failed)flagged.push(stage.name);
  const a=stage.scale*min+stage.offset,b=stage.scale*max+stage.offset;
  min=Math.min(a,b);max=Math.max(a,b);
 }
 return {calls,flagged};
}

/* Finite probe agreement with the three-point baseline assumes deterministic
   callbacks. Stop a stage after its first observed violation. */
export function inspectEarlyExitPipeline(stages,{min,max,maxCalls=36}={}){
 if(!Array.isArray(stages)||!stages.length||stages.length>12||
  !Number.isFinite(min)||!Number.isFinite(max)||min>=max||
  !Number.isInteger(maxCalls)||maxCalls<1||maxCalls>100)throw Error('Invalid inspection request');
 const names=new Set(),plan=[];
 for(const s of stages){
  if(!s||typeof s.name!=='string'||!s.name||names.has(s.name)||
   typeof s.transform!=='function'||!Number.isFinite(s.scale)||!Number.isFinite(s.offset))throw Error('Invalid stage');
  names.add(s.name);
  const ref=Math.max(Math.abs(s.scale*min),Math.abs(s.scale*max),Math.abs(s.offset));
  if(!Number.isFinite(ref)||ref>1e15)throw Error('Stage range unsupported');
  plan.push({stage:s,ref,points:[...new Set([min,max,(min+max)/2]) ]});
  const a=s.scale*min+s.offset,b=s.scale*max+s.offset;
  if(!Number.isFinite(a)||!Number.isFinite(b))throw Error('Stage range unsupported');
  min=Math.min(a,b);max=Math.max(a,b);
 }
 let calls=0;
 const results=plan.map(({stage,ref,points})=>{
  const rows=[];let error=null,state='untested';
  for(const x of points){
   if(calls>=maxCalls)break;
   calls++;
   try{
    const observed=stage.transform(x),expected=stage.scale*x+stage.offset;
    if(!Number.isFinite(observed))throw Error('Non-finite observation');
    const passes=numericallyClose(observed,expected,ref);
    rows.push({x,observed,expected,passes});
    if(!passes){state='violation observed';break;}
    state='partial';
   }catch(e){error=String(e.message||e);state='tool error';break;}
  }
  if(state==='partial'&&rows.length===points.length)state='three-point pass';
  return {name:stage.name,state,rows,planned:points.length,error};
 });
 return {calls,maxCalls,results,observedViolations:results.filter(r=>r.state==='violation observed').map(r=>r.name),
  requiresHumanReview:true,scope:'Finite declared probes only. A pass does not establish correctness between probes.'};
}
