import {DatabaseSync} from 'node:sqlite';
import {planDeclaredProbes,predictDeclared} from './declared-probe-planner.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const lo=-3000,hi=3000,probes=[-2500,-1499,-501,-50,-1,0,1,49,249,250,499,500,999,1000,1499,1500,2500];
const segment=(multiplier=1,divisor=1,offset=0,from=lo,rounding='trunc')=>({from,multiplier,divisor,offset,rounding});
const fixtures=[
 {id:'identity',segments:[segment()],sql:'x'},
 ...[2,10,100].map(n=>({id:'scale'+n,segments:[segment(1,n,0,lo,'nearest-away')],sql:'round(x / '+n+'.0)'})),
 ...[-100,50,100].map(n=>({id:'offset'+(n<0?'m'+(-n):n),segments:[segment(1,1,n)],sql:'x + ('+n+')'})),
 ...[250,500,1000,1500].flatMap(t=>[0,2].map(m=>({id:'gate'+t+'_'+m,
  segments:[segment(),segment(m,1,0,t)],sql:'case when x >= '+t+' then x * '+m+' else x end'})))
];
const hypotheses=fixtures.map(({id,segments})=>({id,segments}));
// Fixed boundary policy uses the same declared breakpoints and catalog as the planner.
const boundary=[-2500,2500,249,250,499,500,999,1000,1499,1500,1,-1,49,-50,-501,-1499];
function random(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function run(observe,policy,seed){
 const rng=random(seed),spec={domain:[lo,hi],budget:2,probes,hypotheses,observations:[{input:0,output:observe(0)}]};
 let calls=0;
 while(calls<2){
  const plan=planDeclaredProbes({...spec,budget:2-calls});
  if(plan.state!=='probe')break;
  const used=new Set(spec.observations.map(o=>o.input)),available=probes.filter(x=>!used.has(x));
  const x=policy==='adaptive'?plan.next:policy==='random'?available[Math.floor(rng()*available.length)]:
   policy==='boundary'?boundary.find(x=>available.includes(x)):policy==='bisect'?available[Math.floor((available.length-1)/2)]:null;
  if(x==null)break;
  spec.observations.push({input:x,output:observe(x)});calls++;
 }
 const compatible=hypotheses.filter(h=>spec.observations.every(o=>predictDeclared(h,o.input)===o.output));
 return {candidate:compatible.length===1?compatible[0].id:null,calls};
}
export function evaluateHeadlineBaselines(){
 const db=new DatabaseSync(':memory:'),rows=[];
 try{
  for(const f of fixtures){
   const q=db.prepare('select '+f.sql+' as y from (select ? as x)'),observe=x=>q.get(x).y;
   for(const policy of ['adaptive','random','boundary','bisect'])
    for(const seed of policy==='random'?Array.from({length:100},(_,i)=>i+1):[1])
     rows.push({id:f.id,policy,seed,...run(observe,policy,seed)});
  }
 }finally{db.close();}
 const metrics=Object.fromEntries(['adaptive','random','boundary','bisect'].map(p=>{
  const group=rows.filter(r=>r.policy===p);
  return [p,{runs:group.length,correct:group.filter(r=>r.candidate===r.id).length,
   wrong:group.filter(r=>r.candidate&&r.candidate!==r.id).length,calls:group.reduce((n,r)=>n+r.calls,0)}];
 }));
 const sources=Object.fromEntries(['compare-headline-baselines.mjs','declared-probe-planner.mjs',
  'compare-declared-probe-policies.mjs'].map(n=>[n,createHash('sha256').update(readFileSync(new URL(n,import.meta.url))).digest('hex')]));
 return {scope:'Same fifteen authored SQLite transforms and two-selection budget as the headline study. No validation calls. Random repeats each case 100 times. Boundary uses known breakpoints; bisection splits catalog positions without a monotonicity assumption. No independent incidents.',sources,metrics,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=evaluateHeadlineBaselines(),url=new URL('HEADLINE-EXTERNAL-BASELINES.json',import.meta.url),text=JSON.stringify(report,null,2)+'\n';
 if(process.argv.includes('--write'))writeFileSync(url,text);
 if(process.argv.includes('--verify')&&readFileSync(url,'utf8')!==text)throw Error('Headline baseline differs');
 console.log(JSON.stringify(report.metrics));
}
