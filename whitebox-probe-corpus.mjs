// Fixed authored cases for the white-box study. The latter families exercise
// predicates the literal-column extractor cannot interpret.
export function whiteboxCases(){
 const cases=[{id:'clean',sql:'a*(10000-d)/10000',fault:false}];
 for(let i=1;i<=6;i++){
  const a=2100+i*731,d=1100+i*811;
  const add=(family,sql,witness)=>cases.push({id:family+'-'+i,sql,fault:true,witness});
  add('range','case when a between '+a+' and '+(a+20)+' and d between '+d+' and '+(d+30)+' then 0 else a*(10000-d)/10000 end',[a,d]);
  add('point','case when a='+a+' and d='+d+' then 0 else a*(10000-d)/10000 end',[a,d]);
  add('threshold','case when a>'+a+' and d>='+d+' then a else a*(10000-d)/10000 end',[a+1,d]);
  add('sum-gate','case when a+d='+(a+d)+' then 0 else a*(10000-d)/10000 end',[a,d]);
  add('mod-gate','case when a%'+(101+i)+'='+(i+1)+' and d='+d+' then 0 else a*(10000-d)/10000 end',[i+1,d]);
 }
 return cases;
}
export const contract=(a,d)=>Math.floor(a*(10000-d)/10000);
