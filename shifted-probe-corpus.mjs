export function shiftedCases(){
 let state=0x71d9a202;
 const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;};
 const rows=[{id:'clean',family:'clean',sql:'floor(a*(10000-d)/10000)',fault:false}];
 const limits={2:[100,500],3:[30,200],4:[10,90],5:[5,35],6:[3,20]};
 for(const degree of [2,3,4,5,6])for(let i=0;i<10;i++){
  const [lo,hi]=limits[degree],root=lo+next()%(hi-lo+1);
  const offset=600+next()%8000,otherValue=200+next()%9400;
  const axis=i%2?'d':'a',other=axis==='a'?'d':'a';
  const negative=degree%2===0&&i%3===0,coordinate=offset+(negative?-root:root);
  const term='('+axis+'-'+offset+')',product=Array(degree).fill(term).join('*');
  const value=root**degree,eq=i%3===0?value+'=('+product+')':'('+product+')='+value;
  rows.push({id:'shift-'+degree+'-'+i,family:'shift-'+degree,fault:true,
   witness:axis==='a'?[coordinate,otherValue]:[otherValue,coordinate],
   sql:'case when '+eq+' and '+other+'='+otherValue+
    ' then 0 else floor(a*(10000-d)/10000) end'});
 }
 for(let i=0;i<8;i++){
  const a=400+next()%600,d=20+next()%60;
  rows.push({id:'mixed-'+i,family:'mixed-control',fault:true,witness:[a,d],
   sql:'case when a*d+a='+(a*d+a)+' and d='+d+
    ' then 0 else floor(a*(10000-d)/10000) end'});
 }
 return rows;
}
