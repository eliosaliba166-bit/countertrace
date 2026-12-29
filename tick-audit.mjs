// Read-only exact nanosecond sum audit. Tick values stay as decimal strings
// at the API boundary so JSON cannot silently round integers above 2^53.
const NAT=-(1n<<63n),MAX=(1n<<63n)-1n;
function tick(value){
 if(value==='NaT')return null;
 if(typeof value!=='string'||! /^-?(?:0|[1-9]\d{0,18})$/.test(value))
  throw Error('Ticks must be decimal integer strings or NaT');
 const n=BigInt(value);
 if(n<=NAT||n>MAX)throw Error('Tick outside valid nanosecond range');
 return n;
}
export function auditTickSum({ticks,observed,skipna=true,minCount=0}){
 if(!Array.isArray(ticks)||ticks.length>10000||typeof skipna!=='boolean'||
  !Number.isSafeInteger(minCount)||minCount<0)throw Error('Invalid tick audit options');
 const values=ticks.map(tick),actual=tick(observed),present=values.filter(v=>v!==null);
 const missing=values.length-present.length;
 const expected=present.length<minCount||(!skipna&&missing)?null:present.reduce((a,b)=>a+b,0n);
 if(expected!==null&&(expected<=NAT||expected>MAX))
  return {state:'abstain',reason:'Exact sum is outside the valid nanosecond range',
   rows:values.length,missing,requiresHumanApproval:true};
 const encode=v=>v===null?'NaT':v.toString(),matches=actual===expected;
 return {state:matches?'complete':'review',rows:values.length,missing,
  observed:encode(actual),expected:encode(expected),requiresHumanApproval:!matches,
  scope:'Recorded nanosecond ticks only. No pandas execution or pipeline changes.'};
}

// Compare recorded group totals independently. A matching mathematical
// grand total cannot establish that individual groups are correct.
export function auditTickGroups({groups,skipna=true,minCount=0}){
 if(!Array.isArray(groups)||!groups.length||groups.length>100)throw Error('Provide 1–100 groups');
 const ids=new Set(),results=[];let rows=0;
 for(const group of groups){
  if(!group||typeof group.id!=='string'||!group.id.trim()||group.id.length>80||ids.has(group.id)||
   !Array.isArray(group.ticks))throw Error('Groups require unique IDs and tick arrays');
  ids.add(group.id);rows+=group.ticks.length;
  if(rows>10000)throw Error('Too many ticks across groups');
  results.push({id:group.id,...auditTickSum({ticks:group.ticks,observed:group.observed,skipna,minCount})});
 }
 const comparable=results.every(r=>r.expected!==undefined&&r.expected!=='NaT'&&r.observed!=='NaT');
 let aggregate={comparable:false,matches:null};
 if(comparable){
  const expected=results.reduce((sum,r)=>sum+BigInt(r.expected),0n);
  const observed=results.reduce((sum,r)=>sum+BigInt(r.observed),0n);
  aggregate={comparable:true,matches:expected===observed,expected:expected.toString(),observed:observed.toString()};
 }
 const violations=results.filter(r=>r.state==='review').length;
 const abstentions=results.filter(r=>r.state==='abstain').length;
 return {state:abstentions?'abstain':violations?'review':'complete',rows,violations,abstentions,
  aggregate,aggregateMasksViolations:aggregate.matches===true&&violations>0,groups:results,
  requiresHumanApproval:!!(violations||abstentions),
  scope:'Recorded group sums in exact ticks. Group discrepancies do not identify the faulty input or cause.'};
}
