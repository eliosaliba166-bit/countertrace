// Mutate guard constants, comparisons and connectors in a pricing expression.
// Witnesses label faults and are never passed to the planner.
export function mutationCases(){
 let state=0x91f0ae31;
 const next=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0;};
 const rows=[{id:'clean',family:'clean',sql:'floor(a*(10000-d)/10000)',fault:false}];
 const add=(family,i,before,after,witness)=>rows.push({
  id:family+'-'+i,family,operator:family,before,after,witness,fault:true,
  sql:'case when '+after+' then 0 else floor(a*(10000-d)/10000) end'
 });
 for(let i=0;i<20;i++){
  const a=1500+next()%6500,d=500+next()%7500,m=101+next()%800,r=3+next()%50;
  const lo=a+3,hi=a+9;
  add('range-constant',i,'a between '+(lo-20)+' and '+(hi-20)+' and d='+d,
   'a between '+lo+' and '+hi+' and d='+d,[lo,d]);
  add('modulo-constant',i,'d%'+m+'='+(r-1),'d%'+m+'='+r,[a,r]);
  add('comparison-flip',i,'a>='+a,'a<'+a,[a-1,d]);
  add('connector-swap',i,'a='+a+' and d='+d,'a='+a+' or d='+d,[a,d+1]);
  add('sum-constant',i,'a+d='+(a+d-1)+' and a>d',
   'a+d='+(a+d)+' and a>d',a>d?[a,d]:[d,a]);
  const p=a>d?a:d+1,q=a>d?d:a;
  add('product-constant',i,'a*d='+(p*q-p)+' and d='+q,
   'a*d='+(p*q)+' and d='+q,[p,q]);
 }
 return rows;
}
