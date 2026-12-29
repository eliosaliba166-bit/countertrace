// Authored synthetic SQL mutation grammar. Families are split before fitting.
export function generatedCases(split){
 if(!['train','test'].includes(split))throw Error('Invalid split');
 const out=[];
 for(let i=1;i<=6;i++){
  const add=(family,sql,witness)=>out.push({id:family+'-'+i,family,sql,witness});
  const t=500+i*700,d=300+i*600;
  if(split==='train'){
   add('scale','a*(10000-d)*'+(i+1)+'/10000',[100,0]);
   add('offset','a*(10000-d)/10000+'+i,[0,0]);
   add('cap-discount','a*(10000-min(d,'+d+'))/10000',[10000,d+1]);
   add('amount-threshold','a*(10000-case when a>='+t+' then d else 0 end)/10000',[1,10000]);
   add('discount-threshold','a*(10000-case when d>='+d+' then d else 0 end)/10000',[10000,1]);
   add('round-bias','(a*(10000-d)+'+(i*1000)+')/10000',[1,1]);
   add('discount-scale','a*(10000-d*'+(i+1)+')/10000',[100,100]);
   add('fee','a*(10000-d)/10000+case when d>0 then '+i+' else 0 end',[100,100]);
  }else{
   add('joint-gate','case when a>='+t+' and d>='+d+' then a else a*(10000-d)/10000 end',[t,d]);
   add('discount-band','case when d between '+d+' and '+(d+100)+' then a else a*(10000-d)/10000 end',[10000,d]);
   add('minimum-net','max('+t+',a*(10000-d)/10000)',[0,0]);
   add('round-discount','a-((a*d+'+(i*1000)+')/10000)',[1,1]);
   add('amount-cap','min(a,'+t+')*(10000-d)/10000',[t+1,0]);
   add('quantized-discount','a*(10000-(d/'+(i+1)+')*'+(i+1)+')/10000',[10000,1]);
   add('single-pair','case when a='+(7000+i*113)+' and d='+(8000+i*137)+' then 0 else a*(10000-d)/10000 end',
    [7000+i*113,8000+i*137]);
  }
 }
 return out;
}
export const netContract=(a,d)=>Math.floor(a*(10000-d)/10000);
