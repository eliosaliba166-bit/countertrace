import {contracts,fixtures,fixture,diagnose,expected} from './core.mjs';
import {writeFile} from 'node:fs/promises';
const cases=[];
for(const [contract,c] of Object.entries(contracts)){
 for(const fault of fixtures)cases.push({contract,c,name:fault,fn:x=>fixture(c,fault,x),shouldPass:fault==='correct'||(fault==='missing offset'&&c.b===0)});
 // New affine parameters and nonlinear curves outside the fixture catalog.
 for(let i=1;i<=20;i++){
  const a=c.a*(1+i/100), b=c.b+i/5;
  cases.push({contract,c,name:'generated affine '+i,fn:x=>a*x+b,shouldPass:false});
  cases.push({contract,c,name:'generated curve '+i,fn:x=>expected(c,x)+i*.001*x*x+1,shouldPass:false});
 }
}
const rows=[];
for(const item of cases){
 const row={contract:item.contract,case:item.name,shouldPass:item.shouldPass};
 for(const strategy of ['active','fixed']){
  const queries=new Set();
  const d=diagnose(item.c,x=>{queries.add(x);return item.fn(x)},6,strategy);
  row[strategy]={status:d.status,uniqueQueries:queries.size,probeSteps:d.trace.length,
    samplePass:d.status==='Contract matches sampled behavior',repair:d.repairAvailable};
 }
 rows.push(row);
}
const summary={cases:rows.length,strategies:{}};
for(const strategy of ['active','fixed']){
 summary.strategies[strategy]={
  correctPassDecisions:rows.filter(r=>r[strategy].samplePass===r.shouldPass).length,
  totalUniqueQueries:rows.reduce((s,r)=>s+r[strategy].uniqueQueries,0),
  totalProbeSteps:rows.reduce((s,r)=>s+r[strategy].probeSteps,0),
  repairProposals:rows.filter(r=>r[strategy].repair).length
 };
}
console.log(JSON.stringify(summary,null,2));
await writeFile(new URL('./BENCHMARK.json',import.meta.url),JSON.stringify({summary,rows},null,2)+'\n');
