import {assessLineage} from './lineage-agent.mjs';
import {readFile,writeFile} from 'node:fs/promises';
let seed=239771;const initial=seed;
const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
const counts={};
for(const kind of ['clean','offset','scale','affine','nonlinear','holdout fault','broken link','constant','hidden between samples']){
 const c={cases:100,modelReview:0,plainReview:0,modelAbstain:0,plainAbstain:0,
  modelFreshFailures:0,plainFreshFailures:0,modelVetoes:0,modelVetoReasons:{}};
 for(let k=0;k<c.cases;k++){
  const scale=1+rand()*3,offset=1+rand()*4;
  const f=x=>kind==='offset'?2*x+offset:kind==='scale'?scale*x:
   kind==='affine'?scale*x+offset:kind==='nonlinear'?2*x+x*x/10:
   kind==='holdout fault'?2*x+offset+(x%3===0?8:0):
   kind==='constant'?7:kind==='hidden between samples'?2*x+offset+(x%1===0?0:9):2*x;
  const rows=Array.from({length:18},(_,i)=>({id:String(i),input:i,output:f(i)}));
  const next=rows.map(r=>({id:r.id,input:r.output,output:r.output}));
  if(kind==='broken link')next[0].input++;
  const spec={stages:[{name:'Convert',scale:2,offset:0,rows},
   {name:'Export',scale:1,offset:0,rows:next}]};
  const model=assessLineage(spec).decisions[0];
  const plain=assessLineage(spec,{useModel:false}).decisions[0];
  for(const [name,d] of [['model',model],['plain',plain]]){
   if(d.state==='review'){
    c[name+'Review']++;
    if([.5,3.25,8.5,16.5].some(x=>Math.abs(d.proposal.scale*f(x)+d.proposal.offset-2*x)>1e-6))
     c[name+'FreshFailures']++;
   }else if(d.state==='abstain')c[name+'Abstain']++;
  }
  if(plain.state==='review'&&model.state!=='review'){
   c.modelVetoes++;const key=(model.reason??'unknown')+' · '+(model.model?.state??'none')+':'+(model.model?.label??'none');
   c.modelVetoReasons[key]=(c.modelVetoReasons[key]??0)+1;
  }
 }
 counts[kind]=c;
}
const evidence={scope:'Synthetic stage records with known generating functions. Compare the local model veto against the same held-out affine check without model advice. Fresh probes are independent of recorded integer inputs. Hidden between-sample faults intentionally evade both. No production validation.',seed:initial,counts};
const spec=JSON.parse(await readFile(new URL('./jaffle-lineage-example.json',import.meta.url),'utf8'));
evidence.jaffle=assessLineage(spec).decisions.map(d=>({stage:d.stage,state:d.state,validation:d.validation,model:d.model,proposal:d.proposal}));
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./LINEAGE-AGENT-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
