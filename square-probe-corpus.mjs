export function squareProbeCases(){
 let seed=0x751bd03a;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return 600+seed%7801;};
 const cases=[{id:'clean',family:'clean',sql:'a*(10000-d)/10000',fault:false}];
 for(let i=0;i<12;i++){
  const a=rand(),d=rand();
  const add=(family,predicate)=>cases.push({id:family+'-'+i,family,fault:true,witness:[a,d],
   sql:'case when '+predicate+' then 0 else a*(10000-d)/10000 end'});
  add('amount-square','a*a='+(a*a)+' and d='+d);
  add('discount-square',(d*d)+'=d*d and a='+a);
  add('square-range','a*a='+(a*a)+' and d between '+(d-1)+' and '+(d+1));
  add('product','a*d='+(a*d)+' and d='+d);
  add('cube-control','a*a*a='+(a*a*a)+' and d='+d);
 }
 return cases;
}
