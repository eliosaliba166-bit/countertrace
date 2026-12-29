export function v2Cases(){
 const cases=[{id:'clean',sql:'a*(10000-d)/10000',fault:false}];
 for(let i=1;i<=6;i++){
  const a=3100+i*607,d=900+i*907,m=97+i,r=10+i;
  const add=(family,predicate,witness)=>cases.push({id:family+'-'+i,fault:true,witness,
   sql:'case when '+predicate+' then 0 else a*(10000-d)/10000 end'});
  add('weighted-sum','2*a+d='+(2*a+d),[a,d]);
  add('difference','a-d='+(a-d)+' and d>0',[a,d]);
  add('modulo','a%'+m+'='+r+' and d='+d,[r,d]);
  add('linear-range','2*a+d between '+(2*a+d)+' and '+(2*a+d+10)+' and d='+d,[a,d]);
  add('nonlinear-control','a*d='+(a*d),[a,d]);
 }
 return cases;
}
export const contract=(a,d)=>Math.floor(a*(10000-d)/10000);
