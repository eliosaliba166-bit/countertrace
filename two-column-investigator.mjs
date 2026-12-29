// Finite, declared hypotheses for an integer-cents / basis-points contract.
// The investigator only receives observed outputs, never the SQL or case ID.
export const twoColumnHypotheses=[
 {id:'net',predict:(a,d)=>Math.trunc(a*(10000-d)/10000)},
 {id:'gross',predict:(a,d)=>a},
 {id:'discount-only',predict:(a,d)=>Math.trunc(a*d/10000)},
 {id:'round',predict:(a,d)=>Math.round(a*(10000-d)/10000)},
 {id:'reverse',predict:(a,d)=>Math.trunc(a*(10000+d)/10000)},
 {id:'cap',predict:(a,d)=>Math.trunc(a*(10000-Math.min(d,2000))/10000)},
 {id:'threshold',predict:(a,d)=>Math.trunc(a*(10000-(a>=5000?d:0))/10000)},
 {id:'percent',predict:(a,d)=>Math.trunc(a*(100-d)/100)},
];

export function makePairPool(){
 const amounts=[0,1,2,99,100,101,999,1000,4999,5000,5001,9999,10000];
 const discounts=[0,1,49,50,99,100,1999,2000,2001,4999,5000,9999,10000];
 return amounts.flatMap(a=>discounts.map(d=>[a,d]));
}
const key=([a,d])=>a+','+d;
export function planTwoColumn(observations,pool=makePairPool()){
 if(!Array.isArray(observations)||observations.length>100||!Array.isArray(pool)||pool.length>1000)
  throw Error('Invalid bounded probe input');
 const valid=([a,d])=>Number.isSafeInteger(a)&&a>=0&&a<=10000&&Number.isSafeInteger(d)&&d>=0&&d<=10000;
 if(pool.some(p=>!Array.isArray(p)||p.length!==2||!valid(p))||
  observations.some(o=>!o||!valid([o.amount,o.discount])||!Number.isSafeInteger(o.output)))throw Error('Invalid pair: '+JSON.stringify(observations.at(-1)));
 const used=new Set(observations.map(o=>key([o.amount,o.discount])));
 if(used.size!==observations.length)throw Error('Duplicate observation');
 const compatible=twoColumnHypotheses.filter(h=>observations.every(o=>h.predict(o.amount,o.discount)===o.output));
 if(!compatible.length)return {state:'abstain',compatible:[],next:null};
 if(compatible.length===1)return {state:'candidate',compatible:[compatible[0].id],next:null};
 // Minimize worst-case remaining hypotheses, then total squared partition size.
 let best=null;
 for(const pair of pool){
  if(used.has(key(pair)))continue;
  const groups=new Map();
  for(const h of compatible){const y=h.predict(...pair);groups.set(y,(groups.get(y)??0)+1);}
  const worst=Math.max(...groups.values()),squares=[...groups.values()].reduce((s,n)=>s+n*n,0);
  if(worst===compatible.length)continue;
  if(!best||worst<best.worst||(worst===best.worst&&squares<best.squares))best={pair,worst,squares};
 }
 return {state:best?'probe':'abstain',compatible:compatible.map(h=>h.id),next:best?.pair??null};
}

export function investigateTwoColumn(observe,{budget=4,pool=makePairPool()}={}){
 if(typeof observe!=='function'||!Number.isInteger(budget)||budget<1||budget>20)throw Error('Invalid budget');
 const observations=[];
 let plan=planTwoColumn(observations,pool);
 while(plan.state==='probe'&&observations.length<budget){
  const [amount,discount]=plan.next,output=observe(amount,discount);
  observations.push({amount,discount,output});
  plan=planTwoColumn(observations,pool);
 }
 return {...plan,state:plan.state==='probe'?'abstain':plan.state,observations};
}

// A candidate is provisional. Challenge it with points spread over the
// two-dimensional domain, including points unused by the selection phase.
export function investigateTwoColumnChallenged(observe,{budget=4,pool=makePairPool()}={}){
 const initial=investigateTwoColumn(observe,{budget,pool});
 if(initial.state!=='candidate')return initial;
 const candidate=twoColumnHypotheses.find(h=>h.id===initial.compatible[0]);
 const observations=[...initial.observations],used=new Set(observations.map(o=>key([o.amount,o.discount])));
 while(observations.length<budget){
  let best=null,distance=-1;
  for(const p of pool){
   if(used.has(key(p)))continue;
   const nearest=Math.min(...observations.map(o=>((p[0]-o.amount)/10000)**2+((p[1]-o.discount)/10000)**2));
   if(nearest>distance){distance=nearest;best=p;}
  }
  if(!best)break;
  const [amount,discount]=best,output=observe(amount,discount);
  if(!Number.isSafeInteger(output))throw Error('Invalid challenge output');
  observations.push({amount,discount,output});used.add(key(best));
  if(candidate.predict(amount,discount)!==output)
   return {state:'abstain',compatible:[],next:null,observations};
 }
 return {state:'candidate',compatible:[candidate.id],next:null,observations};
}
