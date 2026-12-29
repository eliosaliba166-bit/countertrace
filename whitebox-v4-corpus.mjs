export function v4Cases(){
 const cases=[{id:'clean',sql:'a*(10000-d)/10000',fault:false}];
 for(let i=1;i<=8;i++){
  const a=1439+947*i,d=631+1031*i;
  const add=(family,predicate,witness)=>cases.push({id:family+'-'+i,fault:true,witness,
   sql:'case when '+predicate+' then 0 else a*(10000-d)/10000 end'});
  add('product','a*d='+(a*d),[a,d]);
  add('product-with-discount','d='+d+' and d*a='+(a*d),[a,d]);
  add('product-with-amount','a='+a+' and '+(a*d)+'=a*d',[a,d]);
  add('square-control','a*a='+(a*a)+' and d='+d,[a,d]);
 }
 return cases;
}
