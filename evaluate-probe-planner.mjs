import {contracts,createContract,expected,diagnose} from './core.mjs';
import {writeFile} from 'node:fs/promises';
let seed=730125;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const rows=[];
for(let i=0;i<180;i++){
 const c=i%4===0?createContract({scale:.1+random()*8,offset:random()*30-15,
  min:-10-random()*50,max:10+random()*100}):Object.values(contracts)[i%3];
 const delta=.1+random()*12,scale=.7+random()*.6;
 const variants=[['clean',false,x=>expected(c,x)],['offset',true,x=>expected(c,x)+delta],
  ['scale',true,x=>c.a*scale*x+c.b],['rounded',true,x=>expected(c,Math.round(x))],
  ['quadratic',true,x=>expected(c,x)+delta*x*x/100],
  ['threshold',true,x=>expected(c,x)+(x>25?delta:0)],
  ['unlisted affine',true,x=>expected(c,x)+delta*x/17+delta],
  ['hidden outside range',true,x=>expected(c,x)+(x>1000?delta:0)]];
 for(const [fault,faulty,fn] of variants){
  const result={fault,faulty};
  for(const strategy of ['active','fixed','planned']){
   let calls=0;const report=diagnose(c,x=>{calls++;return fn(x)},6,strategy);
   result[strategy]={status:report.status,calls,steps:report.trace.length,
    pass:report.status==='Contract matches sampled behavior',repair:report.repairAvailable};
  }
  rows.push(result);
 }
}
const strategies={};
for(const name of ['active','fixed','planned'])strategies[name]={
 calls:rows.reduce((n,r)=>n+r[name].calls,0),steps:rows.reduce((n,r)=>n+r[name].steps,0),
 falsePasses:rows.filter(r=>r.faulty&&r[name].pass).length,
 falseAlarms:rows.filter(r=>!r.faulty&&!r[name].pass).length,
 repairs:rows.filter(r=>r[name].repair).length};
const result={scope:'Seeded synthetic deterministic functions. Planning optimizes a finite hypothesis set, not arbitrary faults.',
 seed:730125,cases:rows.length,strategies,
 plannedStatusDifferences:rows.filter(r=>r.planned.status!==r.active.status).length,
 plannedMoreCalls:rows.filter(r=>r.planned.calls>r.active.calls).length,
 plannedFewerCalls:rows.filter(r=>r.planned.calls<r.active.calls).length};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./PROBE-PLANNER-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
