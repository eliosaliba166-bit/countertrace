import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {planDeclaredProbes,predictDeclared} from './declared-probe-planner.mjs';
const lo=-3000,hi=3000,probes=[-2500,-1499,-501,-50,-1,0,1,49,50,249,250,499,500,999,1000,1499,1500,2500];
const segment=(multiplier=1,divisor=1,offset=0,from=lo,rounding='trunc')=>({from,multiplier,divisor,offset,rounding});
const fixtures=[
 {id:'identity',segments:[segment()],sql:'x'},
 ...[2,10,100].map(n=>({id:'scale'+n,segments:[segment(1,n,0,lo,'nearest-away')],sql:'round(x / '+n+'.0)'})),
 ...[-100,50,100].map(n=>({id:'offset'+(n<0?'m'+(-n):n),segments:[segment(1,1,n)],sql:'x + ('+n+')'})),
 ...[250,500,1000,1500].flatMap(t=>[0,2].map(m=>({
  id:'gate'+t+'_'+m,segments:[segment(),segment(m,1,0,t)],
  sql:'case when x >= '+t+' then x * '+m+' else x end'})))
];
const hypotheses=fixtures.map(({id,segments})=>({id,segments}));
// Exhaustive nonadaptive schedule with the same two-selection budget.
function fixedSchedule(spec){
 const ids=hypotheses.filter(h=>spec.observations.every(o=>predictDeclared(h,o.input)===o.output));
 const inputs=probes.filter(x=>!spec.observations.some(o=>o.input===x));
 let best=null;
 for(const x of inputs)for(const y of inputs){
  if(x===y)continue;
  const groups=new Map();
  for(const h of ids){
   const key=JSON.stringify([predictDeclared(h,x),predictDeclared(h,y)]);
   groups.set(key,(groups.get(key)??0)+1);
  }
  const sizes=[...groups.values()],worst=Math.max(...sizes),loss=sizes.reduce((s,n)=>s+n*n,0);
  if(!best||worst<best.worst||(worst===best.worst&&loss<best.loss))best={inputs:[x,y],worst,loss};
 }
 return best.inputs;
}
const db=new DatabaseSync(':memory:'),rows=[];
try{
 for(const fixture of fixtures){
  const query=db.prepare('select '+fixture.sql+' as y from (select ? as x)'),observe=x=>query.get(x).y;
  for(const policy of ['adaptive','fixed']){
   const spec={domain:[lo,hi],budget:2,probes,hypotheses,observations:[{input:0,output:observe(0)}]};
   const schedule=policy==='fixed'?fixedSchedule(spec):null;
   let result=planDeclaredProbes(spec),calls=0;
   while(result.state==='probe'&&calls<2){
    const input=schedule?schedule[calls]:result.next;
    spec.observations.push({input,output:observe(input)});calls++;
    spec.budget=Math.max(1,2-calls);
    result=planDeclaredProbes(spec);
   }
   rows.push({id:fixture.id,policy,calls,state:result.state,
    correct:result.state==='candidate'&&result.compatible[0]===fixture.id,
    observations:spec.observations});
  }
 }
}finally{db.close();}
const metrics=Object.fromEntries(['adaptive','fixed'].map(p=>{
 const r=rows.filter(x=>x.policy===p);
 return [p,{cases:r.length,correct:r.filter(x=>x.correct).length,
  wrong:r.filter(x=>x.state==='candidate'&&!x.correct).length,
  meanSelectionCalls:r.reduce((s,x)=>s+x.calls,0)/r.length}];
}));
const report={scope:'Locally authored SQLite transforms, uniform declared family. Both policies receive the same initial observation and two selection calls. Fixed schedules are optimized exhaustively for worst remaining group, then squared group sizes. No unknown faults or production outcomes are measured here.',
 metrics,rows,dependencies:{}};
for(const name of ['compare-declared-probe-policies.mjs','declared-probe-planner.mjs'])
 report.dependencies[name]=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
const receipt=new URL('./DECLARED-PROBE-POLICIES.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(receipt,JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(await readFile(receipt,'utf8')))!==JSON.stringify(report))
 throw Error('Policy comparison receipt differs');
console.log(JSON.stringify(metrics));
