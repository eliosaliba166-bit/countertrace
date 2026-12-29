// Deterministic synthetic stress cases. The generator is public and reproducible.
export function stressProductCases(){
 let state=0x4c71a5d3;
 const rand=(lo,hi)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return lo+state%(hi-lo+1);};
 const cases=[];
 for(let i=0;i<16;i++){
  const a=rand(500,8500),d=rand(500,8500),p=a*d,m=rand(31,97),rem=a%m;
  const add=(family,predicate)=>cases.push({id:family+'-'+i,family,witness:[a,d],
   sql:'case when '+predicate+' then 0 else a*(10000-d)/10000 end'});
  add('product','a*d='+p);
  add('range','a*d='+p+' and a between '+(a-2)+' and '+(a+2)+' and d between '+(d-2)+' and '+(d+2));
  add('modulo','a*d='+p+' and a%'+m+'='+rem+' and d>0');
  add('square','a*a='+(a*a)+' and d='+d);
  add('negative','not (a*d='+(p+1)+') and a='+a+' and d='+d);
 }
 return cases;
}
