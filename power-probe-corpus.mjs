// Authored stress cases, not a blind or production holdout.
export function powerCases(){
 let state=0x684b1d2f;
 const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;};
 const rows=[{id:'clean',family:'clean',sql:'floor(a*(10000-d)/10000)',fault:false}];
 const ranges={3:[101,430],4:[21,95],5:[8,39],6:[5,21]};
 for(const degree of [3,4,5,6])for(let i=0;i<12;i++){
  const [lo,hi]=ranges[degree],root=lo+next()%(hi-lo+1),d=200+(next()%9400);
  const axis=i%2?'d':'a',other=axis==='a'?'d':'a';
  const term=Array(degree).fill(axis).join('*'),value=root**degree;
  const eq=i%3===0?value+'=('+term+')':'('+term+')='+value;
  const predicate=eq+' and '+other+'='+d;
  const witness=axis==='a'?[root,d]:[d,root];
  rows.push({id:'degree-'+degree+'-'+i,family:'degree-'+degree,fault:true,witness,
   sql:'case when '+predicate+' then 0 else floor(a*(10000-d)/10000) end'});
 }
 for(let i=0;i<8;i++){
  const root=40+next()%200,d=200+next()%9400,term='(a-17)';
  rows.push({id:'shifted-'+i,family:'shifted-control',fault:true,witness:[root+17,d],
   sql:'case when '+term+'*'+term+'*'+term+'='+root**3+' and d='+d+
    ' then 0 else floor(a*(10000-d)/10000) end'});
 }
 return rows;
}
