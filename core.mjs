import {planProbe} from './probe-planner.mjs';
// Bounded symbolic diagnosis. No arbitrary code is evaluated.
export const contracts = {
  temperature:{name:'Temperature · °C → °F', a:1.8,b:32, probes:[-40,-10,0,1,12.5,37,100], holdout:[-22.25,4.5,19.75,82]},
  mass:{name:'Mass · kg → lb', a:2.2046226218,b:0, probes:[0,0.5,1,2,10,45,100], holdout:[0.125,3.25,17.4,83]},
  volume:{name:'Volume · L → US gal', a:0.2641720524,b:0, probes:[0,0.5,1,2,10,45,100], holdout:[0.125,3.25,17.4,83]}
};
export const fixtures = ['correct','identity','missing offset','wrong scale','reversed','rounded input','unlisted affine','nonlinear unknown'];
export const expected = (c,x)=>c.a*x+c.b;
export function createContract(spec) {
  if(!spec || !Number.isFinite(spec.scale)||!Number.isFinite(spec.offset)||
    !Number.isFinite(spec.min)||!Number.isFinite(spec.max)||
    Math.abs(spec.scale)>1e6||Math.abs(spec.offset)>1e6||
    Math.abs(spec.min)>1e6||Math.abs(spec.max)>1e6||spec.scale===0||
    spec.max-spec.min<0.001) throw Error('Invalid custom contract or input range');
  const at=f=>spec.min+(spec.max-spec.min)*f;
  return {name:'Custom affine contract',a:spec.scale,b:spec.offset,
    probes:[0,.125,.25,.5,.75,1].map(at),holdout:[.0625,.375,.625,.875].map(at)};
}
export function fixture(c, fault, x) {
  switch(fault) {
    case 'correct': return expected(c,x);
    case 'identity': return x;
    case 'missing offset': return c.a*x;
    case 'wrong scale': return c.a*0.9*x+c.b;
    case 'reversed': return (x-c.b)/c.a;
    case 'rounded input': return c.a*Math.round(x)+c.b;
    case 'unlisted affine': return c.a*1.07*x+c.b+3;
    case 'nonlinear unknown': return expected(c,x)+0.013*x*x;
    default: throw Error('Unknown fixture');
  }
}
// Fixed absolute floor plus a small floating-point allowance. A broad
// relative tolerance can hide meaningful offsets on large-valued outputs.
export const numericallyClose=(a,b,reference=1)=>Number.isFinite(a)&&Number.isFinite(b)&&
  Math.abs(a-b)<=1e-7*Math.min(1,Math.abs(reference))+8*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b));
// Recorded lineage has no declared unit-specific tolerance. Limit roundoff
// allowance so large magnitudes cannot silently conceal material differences.
export const recordedClose=(a,b,reference=1)=>Number.isFinite(a)&&Number.isFinite(b)&&
  Math.abs(a-b)<=1e-5&&numericallyClose(a,b,reference);
export const contractMagnitude=c=>Math.max(Math.abs(c.b),...c.probes.map(x=>Math.abs(c.a*x+c.b)));
const comparator=c=>{
  const reference=contractMagnitude(c);
  return (a,b)=>numericallyClose(a,b,reference);
};
export function verifyProposal(c,proposal) {
  const close=comparator(c);
  if(!proposal||proposal.operation!=='affine'||!Number.isFinite(proposal.scale)||!Number.isFinite(proposal.offset))throw Error('Invalid proposal');
  const rows=c.holdout.map(x=>{
    const proposed=proposal.scale*x+proposal.offset, target=expected(c,x);
    return {x,proposed,target,passes:close(proposed,target)};
  });
  return {rows,passed:rows.filter(r=>r.passes).length,total:rows.length};
}
function hypotheses(c) {
  const close=comparator(c);
  const list=[
    ['contract',x=>expected(c,x)],['identity',x=>x],
    ['scale only',x=>c.a*x],['offset only',x=>x+c.b],
    ['scale 90%',x=>c.a*0.9*x+c.b],['scale 110%',x=>c.a*1.1*x+c.b],
    ['inverse',x=>(x-c.b)/c.a],['rounded input',x=>c.a*Math.round(x)+c.b]
  ];
  // Collapse hypotheses equivalent on all allowed probe inputs.
  const unique=[];
  for(const [name,fn] of list) if(!unique.some(h=>c.probes.every(x=>close(h.fn(x),fn(x))))) unique.push({name,fn});
  return unique;
}
export function diagnose(c, observe, budget=6, strategy='active', priorObservations=[]) {
  const close=comparator(c);
  if(!Number.isInteger(budget)||budget<0||budget>c.probes.length)throw Error('Invalid probe budget');
  let candidates=hypotheses(c), remaining=[...c.probes], trace=[];
  const cache=new Map(priorObservations);
  const query=x=>{if(!cache.has(x)){const y=observe(x);if(!Number.isFinite(y))throw Error('Non-finite observation');cache.set(x,y);}return cache.get(x)};
  for(let step=0;step<budget && remaining.length && candidates.length>1;step++) {
    // Choose the input that separates the most candidate pairs.
    const separation=x=>{
      let count=0;
      for(let i=0;i<candidates.length;i++) for(let j=0;j<i;j++)
        if(!close(candidates[i].fn(x),candidates[j].fn(x))) count++;
      return count;
    };
    // Calibration endpoints are required later, so probing them has no
    // additional query cost. Prefer them when they separate candidates.
    const priority=x=>separation(x)*(x===c.probes[0]||x===c.probes.at(-1)?100:1);
    if(strategy==='active') remaining.sort((a,b)=>priority(b)-priority(a));
    if(strategy==='planned'){
      // Calibration endpoints are queried later regardless. Use informative
      // endpoints first, then minimize worst-case additional probe steps.
      const endpoint=remaining.findIndex(x=>(x===c.probes[0]||x===c.probes.at(-1))&&separation(x)>0);
      const chosen=endpoint>=0?endpoint:planProbe(candidates,remaining,close).index;
      if(chosen<0)break;
      remaining.unshift(...remaining.splice(chosen,1));
    }
    const index=remaining.findIndex(x=>separation(x)>0);
    if(index<0) break;
    const [x]=remaining.splice(index,1);
    const observed=query(x), want=expected(c,x);
    const before=candidates.length;
    candidates=candidates.filter(h=>close(h.fn(x),observed));
    trace.push({x,observed,expected:want,before,after:candidates.length});
    if(!candidates.length) break;
  }
  // Independent holdout checks the proposed contract repair and current behavior.
  const holdout=c.holdout.map(x=>({x,observed:query(x),expected:expected(c,x)}));
  const violations=holdout.filter(t=>!close(t.observed,t.expected)).length;
  // Fit an affine explanation from two additional calibration points.
  const [x0,x1]=[c.probes[0],c.probes.at(-1)];
  const y0=query(x0), y1=query(x1), a=(y1-y0)/(x1-x0), b=y0-a*x0;
  candidates=candidates.filter(h=>close(h.fn(x0),y0) && close(h.fn(x1),y1) &&
    holdout.every(t=>close(h.fn(t.x),t.observed)));
  const identified=candidates.length===1 ? candidates[0].name : null;
  const affine={a,b,calibration:[{x:x0,y:y0},{x:x1,y:y1}],
    holdoutMatches:holdout.every(t=>close(a*t.x+b,t.observed)) &&
      trace.every(t=>close(a*t.x+b,t.observed))};
  const status=!candidates.length && affine.holdoutMatches && violations>0?'Affine deviation inferred':
    !candidates.length?'Outside hypothesis set':!identified?'Inconclusive':
    identified==='contract' && violations===0?'Contract matches sampled behavior':
    identified==='contract'?'Holdout failure':'Candidate fault identified';
  const proposal=['Candidate fault identified','Affine deviation inferred'].includes(status) && violations>0
    ? {operation:'affine',scale:c.a,offset:c.b,requiresHumanApproval:true} : null;
  return {status,identified,candidates:candidates.map(h=>h.name),trace,holdout,violations,affine,uniqueQueries:cache.size,
    repairAvailable:!!proposal,proposal,proposalVerification:proposal?verifyProposal(c,proposal):null};
}
// Audit user-provided observations without executing any pipeline code.
export function auditRecords(c, records) {
  const close=comparator(c);
  if(!Array.isArray(records)||records.length<2||records.length>500) throw Error('Provide 2–500 records');
  for(const r of records) if(!r || !Number.isFinite(r.input)||!Number.isFinite(r.output) ||
    Math.abs(r.input)>1e6 || Math.abs(r.output)>1e13) throw Error('Each record needs finite input and output numbers within range');
  const rows=records.map(r=>({input:r.input,observed:r.output,expected:expected(c,r.input),
    matches:close(r.output,expected(c,r.input))}));
  const compatible=hypotheses(c).filter(h=>rows.every(r=>close(h.fn(r.input),r.observed))).map(h=>h.name);
  // Descriptive least-squares fit for recorded observations. At least three
  // distinct inputs are required and agreement is checked on every row.
  const distinct=new Set(rows.map(r=>r.input)).size;
  let fit=null;
  if(distinct>=3){
    const meanX=rows.reduce((s,r)=>s+r.input,0)/rows.length;
    const meanY=rows.reduce((s,r)=>s+r.observed,0)/rows.length;
    const xx=rows.reduce((s,r)=>s+(r.input-meanX)**2,0);
    const xy=rows.reduce((s,r)=>s+(r.input-meanX)*(r.observed-meanY),0);
    const scale=xx>1e-12*rows.length*Math.max(1,meanX*meanX)?xy/xx:NaN;
    const offset=meanY-scale*meanX;
    if(Number.isFinite(scale)&&Number.isFinite(offset)){
      const residuals=rows.map(r=>r.observed-(scale*r.input+offset));
      fit={scale,offset,matchingRows:rows.filter(r=>close(r.observed,scale*r.input+offset)).length,
        meanAbsoluteResidual:residuals.reduce((s,v)=>s+Math.abs(v),0)/rows.length};
    }
  }
  const violations=rows.filter(r=>!r.matches).length;
  const errors=rows.map(r=>Math.abs(r.observed-r.expected));
  const summary={distinctInputs:distinct,maxAbsoluteError:Math.max(...errors),
    meanAbsoluteError:errors.reduce((a,b)=>a+b,0)/rows.length};
  return {rows,compatible,violations,summary,fit,
    note:'Compatibility is limited to the tested hypotheses and supplied observations.'};
}
