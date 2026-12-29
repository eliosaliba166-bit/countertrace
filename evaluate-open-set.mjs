import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {contextDbt} from './dbt-context.mjs';
import {learnedDbtProbe} from './dbt-learned-probe.mjs';
import {guardedLearnedDbtProbe} from './dbt-open-set-guard.mjs';
import {failLikelihood,probeInformation} from './dbt-robust-probe.mjs';

function distances(nodes,start){
 const ds=new Map([[start,0]]),q=[start];
 for(let i=0;i<q.length;i++)for(const p of nodes[q[i]]?.depends_on?.nodes??[])
  if(!ds.has(p)){ds.set(p,ds.get(q[i])+1);q.push(p);}
 return ds;
}
export function openSetStudy(){
 let seed=1782259;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;};
 const groups=[];
 for(const config of [
  {name:'Branching',noise:.08,propagation:.8,unknown:.1,missing:.2,chain:.3},
  {name:'Long chains',noise:.18,propagation:.5,unknown:.2,missing:.35,chain:.9},
  {name:'Sparse and noisy',noise:.35,propagation:.3,unknown:.35,missing:.5,chain:.5}
 ]){
  const g={regime:config.name,cases:0,unknown:0,unsupported:0,baselineQueries:0,guardedQueries:0,
   unknownBaseline:0,unknownGuarded:0,unsupportedBaseline:0,unsupportedGuarded:0,
   supportedBaseline:0,supportedGuarded:0,baselineBits:0,guardedBits:0};
  for(let trial=0;trial<300;trial++){
   const ids=Array.from({length:9},(_,i)=>'model.m'+i),nodes={};
   for(const [i,id] of ids.entries()){
    const deps=[];
    if(i)deps.push(ids[rand()<config.chain?i-1:Math.floor(rand()*i)]);
    if(i>1&&rand()<.25){const p=ids[Math.floor(rand()*i)];if(!deps.includes(p))deps.push(p);}
    nodes[id]={resource_type:'model',depends_on:{nodes:deps}};
   }
   const tests=[],ds=new Map();
   for(let j=0;j<18;j++){
    const id='test.t'+j,deps=[ids[Math.floor(rand()*ids.length)]];
    if(rand()<.35){const p=ids[Math.floor(rand()*ids.length)];if(!deps.includes(p))deps.push(p);}
    nodes[id]={resource_type:'test',depends_on:{nodes:deps}};tests.push(id);ds.set(id,distances(nodes,id));
   }
   const root=rand()<config.unknown?null:ids[Math.floor(rand()*ids.length)];
   const observed=[],unrun=[];
   for(const [j,id] of tests.entries()){
    const fail=rand()<failLikelihood(root?ds.get(id).get(root):undefined,config);
    if(j<10&&rand()>=config.missing)observed.push({id,fail});else unrun.push(id);
   }
   const meta={invocation_id:'open-set'},manifest={metadata:meta,nodes};
   const results={metadata:meta,results:observed.map(o=>({unique_id:o.id,status:o.fail?'fail':'pass'}))};
   const context=contextDbt(manifest,results,{usePassEvidence:true});
   const supported=!!root&&context.context.some(c=>c.node===root);
   const baseline=learnedDbtProbe(manifest,results).recommendation;
   const guarded=guardedLearnedDbtProbe(manifest,results).recommendation;
   const roots=[...ids,null],prior=[...ids.map(()=> (1-config.unknown)/ids.length),config.unknown];
   const p=roots.map((r,i)=>prior[i]*observed.reduce((v,o)=>{
    const f=failLikelihood(r?ds.get(o.id).get(r):undefined,config);return v*(o.fail?f:1-f);
   },1));
   const total=p.reduce((a,b)=>a+b,0),posterior=p.map(x=>x/total);
   const gain=q=>q&&unrun.includes(q.test)?probeInformation(posterior,
    roots.map(r=>r?ds.get(q.test).get(r):undefined),config):0;
   g.cases++;g.unknown+=Number(!root);g.unsupported+=Number(!supported);
   g.baselineQueries+=Number(!!baseline);g.guardedQueries+=Number(!!guarded);
   g.unknownBaseline+=Number(!root&&!!baseline);g.unknownGuarded+=Number(!root&&!!guarded);
   g.unsupportedBaseline+=Number(!supported&&!!baseline);g.unsupportedGuarded+=Number(!supported&&!!guarded);
   g.supportedBaseline+=Number(supported&&!!baseline);g.supportedGuarded+=Number(supported&&!!guarded);
   g.baselineBits+=gain(baseline);g.guardedBits+=gain(guarded);
  }
  g.baselineBits/=g.cases;g.guardedBits/=g.cases;groups.push(g);
 }
 return {scope:'Fresh synthetic open-set stress episodes. Unsupported means the true root is absent from the selector context or unknown. A recommendation is a proposed test, not a claimed root. Expected bits use the full generating posterior. Guard assumptions are uncalibrated.',seed:1782259,groups};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=openSetStudy(),file=new URL('./DBT-OPEN-SET-STUDY.json',import.meta.url);
 if(process.argv.includes('--save'))await writeFile(file,JSON.stringify(report,null,2)+'\n');
 else if(JSON.stringify(report)!==JSON.stringify(JSON.parse(await readFile(file,'utf8'))))throw Error('Open-set study differs');
 console.log(JSON.stringify(report,null,2));
}
