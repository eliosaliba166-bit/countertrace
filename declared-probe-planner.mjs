// Bounded, declarative integer-transform investigation. No SQL is executed.
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function rounded(n,d,mode){
 const q=n/d,r=n%d;
 if(mode==='floor')return q-(r<0n?1n:0n);
 if(mode==='nearest-away'&&2n*(r<0n?-r:r)>=d)return q+(n<0n?-1n:1n);
 return q;
}
function validate(spec){
 if(!spec||!Array.isArray(spec.domain)||spec.domain.length!==2||
  !integer(spec.domain[0],-1000000,1000000)||!integer(spec.domain[1],spec.domain[0],1000000)||
  !Array.isArray(spec.hypotheses)||spec.hypotheses.length<1||spec.hypotheses.length>32||
  !Array.isArray(spec.probes)||spec.probes.length<1||spec.probes.length>32||
  !Array.isArray(spec.observations)||spec.observations.length>32||
  !integer(spec.budget,1,3))throw Error('Invalid bounded study');
 const [lo,hi]=spec.domain,ids=new Set();
 for(const h of spec.hypotheses){
  if(!h||typeof h.id!=='string'||!(/^[a-zA-Z0-9_-]{1,64}$/).test(h.id)||ids.has(h.id)||
   !Array.isArray(h.segments)||h.segments.length<1||h.segments.length>8)throw Error('Invalid hypothesis');
  ids.add(h.id);let previous=lo-1;
  for(const [i,s] of h.segments.entries()){
   if(!s||!integer(s.from,lo,hi)||s.from<=previous||(i===0&&s.from!==lo)||
    !integer(s.multiplier,-10000,10000)||!integer(s.divisor,1,10000)||
    !integer(s.offset,-1000000,1000000)||!['trunc','floor','nearest-away','float-nearest-away'].includes(s.rounding)||
    (s.min!==undefined&&!integer(s.min,-100000000000,100000000000))||
    (s.max!==undefined&&!integer(s.max,s.min??-100000000000,100000000000)))throw Error('Invalid segment');
   previous=s.from;
  }
 }
 const input=x=>integer(x,lo,hi);
 if(spec.probes.some(x=>!input(x))||new Set(spec.probes).size!==spec.probes.length)throw Error('Invalid probes');
 const used=new Set();
 for(const o of spec.observations){
  if(!o||!input(o.input)||!integer(o.output,-100000000000,100000000000)||used.has(o.input))
   throw Error('Invalid or duplicate observation');
  used.add(o.input);
 }
}
export function predictDeclared(h,input){
 const s=h.segments.findLast(s=>s.from<=input);
 if(!s)throw Error('Input outside declared domain');
 // Some SQL expressions divide in floating point before multiplying.
 // This mode preserves that operation order for the pinned SQLite example.
 let y;
 if(s.rounding==='float-nearest-away'){
  const value=(input/s.divisor)*s.multiplier;
  y=BigInt(Math.sign(value)*Math.round(Math.abs(value)))+BigInt(s.offset);
 }else y=rounded(BigInt(input)*BigInt(s.multiplier),BigInt(s.divisor),s.rounding)+BigInt(s.offset);
 if(s.min!==undefined&&y<BigInt(s.min))y=BigInt(s.min);
 if(s.max!==undefined&&y>BigInt(s.max))y=BigInt(s.max);
 const value=Number(y);
 if(!Number.isSafeInteger(value)||Math.abs(value)>100000000000)throw Error('Predicted output out of bounds');
 return value;
}
export function planDeclaredProbes(spec){
 validate(spec);
 const observed=new Set(spec.observations.map(o=>o.input));
 let candidates=spec.hypotheses.filter(h=>spec.observations.every(o=>predictDeclared(h,o.input)===o.output));
 const base={compatible:candidates.map(h=>h.id),observations:spec.observations.length,
  scope:'Declared integer transforms only. Matching observations do not establish cause or correctness.'};
 if(!candidates.length)return {...base,state:'abstain',reason:'No declared hypothesis matches',next:null};
 const probes=spec.probes.filter(x=>!observed.has(x)),memo=new Map();
 if(candidates.length===1){
  if(!spec.observations.length)return {...base,state:'validate',reason:'No observations yet',next:probes[0]??null};
  return {...base,state:'candidate',reason:'One declared hypothesis matches the observations',next:null,
   validationInputs:probes.slice(0,2)};
 }
 // Minimize worst-case remaining candidates across the requested horizon.
 // Ties prefer smaller sum of squared branch sizes, then the catalog order.
 function solve(ids,available,steps){
  if(!steps||!available.length||ids.length<2)return {worst:ids.length,loss:ids.length**2,input:null};
  const key=ids.join(',')+'|'+available.join(',')+'|'+steps;
  if(memo.has(key))return memo.get(key);
  let best={worst:ids.length,loss:ids.length**2,input:null};
  for(const x of available){
   const groups=new Map();
   for(const id of ids){
    const y=predictDeclared(spec.hypotheses[id],x);
    if(!groups.has(y))groups.set(y,[]);
    groups.get(y).push(id);
   }
   if(groups.size<2)continue;
   const rest=available.filter(v=>v!==x),children=[...groups.values()].map(g=>solve(g,rest,steps-1));
   const worst=Math.max(...children.map(c=>c.worst)),loss=children.reduce((s,c)=>s+c.loss,0);
   if(worst<best.worst||(worst===best.worst&&loss<best.loss))best={worst,loss,input:x};
  }
  memo.set(key,best);return best;
 }
 const ids=candidates.map(h=>spec.hypotheses.indexOf(h));
 const choice=solve(ids,probes,spec.budget);
 return {...base,state:choice.input===null?'ambiguous':'probe',
  reason:choice.input===null?'No remaining catalog probe separates the candidates':'Run the suggested input in an authorized test environment',
  next:choice.input,worstRemaining:choice.worst};
}
