export function v3Cases(){
 const cases=[{id:'clean',sql:'a*(10000-d)/10000',fault:false}];
 for(let i=1;i<=8;i++){
  const a=2137+713*i,d=1471+839*i;
  const add=(family,predicate,witness)=>cases.push({id:family+'-'+i,fault:true,witness,
   sql:'case when '+predicate+' then 0 else a*(10000-d)/10000 end'});
  add('product','a*d='+(a*d),[a,d]);
  add('product-and-discount','a*d='+(a*d)+' and d='+d,[a,d]);
  add('product-and-amount',(a*d)+'=d*a and a='+a,[a,d]);
  add('square-control','a*a='+(a*a)+' and d='+d,[a,d]);
 }
 return cases;
}
