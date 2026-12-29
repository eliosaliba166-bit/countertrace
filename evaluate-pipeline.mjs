import {writeFile} from 'node:fs/promises';
import {inspectPipeline} from './pipeline.mjs';
// Targeted synthetic challenge. The baseline sees only final outputs.
let seed=34921;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const close=(a,b)=>Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(a),Math.abs(b));
const rows=[];
for(let i=0;i<40;i++){
 const delta=1+random()*20;
 for(const kind of ['clean','single scale','cancelled offsets','nonlinear','hidden outside range']){
  let calls=0;
  const stages=[
   {name:'Scale',scale:1.8,offset:0,transform:x=>1.8*x},
   {name:'Offset',scale:1,offset:32,transform:x=>x+32},
   {name:'Export',scale:1,offset:0,transform:x=>x}
  ];
  if(kind==='single scale')stages[0].transform=x=>1.8*x*.9;
  if(kind==='cancelled offsets'){
   stages[0].transform=x=>1.8*x+delta;
   stages[1].transform=x=>x+32-delta;
  }
  if(kind==='nonlinear')stages[2].transform=x=>x+delta*x*x/1000;
  if(kind==='hidden outside range')stages[2].transform=x=>x+(x>1000?delta:0);
  const baselineStages=stages.map(s=>({...s}));
  const instrumented=stages.map(s=>({...s,transform:x=>{calls++;return s.transform(x)}}));
  const result=inspectPipeline(instrumented);
  let contractCalls=0,lo=-40,hi=100;
  const contractSuspects=[];
  for(const s of baselineStages){
   for(const x of [lo,(lo+hi)/2,hi]){
    contractCalls++;
    if(!close(s.transform(x),s.scale*x+s.offset)){
     if(!contractSuspects.includes(s.name))contractSuspects.push(s.name);
    }
   }
   const ends=[s.scale*lo+s.offset,s.scale*hi+s.offset];
   lo=Math.min(...ends);hi=Math.max(...ends);
  }
  const labelled={clean:[],'single scale':['Scale'],'cancelled offsets':['Scale','Offset'],
   nonlinear:['Export'],'hidden outside range':['Export']}[kind];
  const exact=names=>JSON.stringify([...names].sort())===JSON.stringify([...labelled].sort());
  // Fresh inputs are not used in the inspection or its preview.
  const fresh=[-37.125,-3.75,28.125,96.375];
  const previewAvailable=!!result.preview;
  const freshPass=previewAvailable&&fresh.every(x=>{
   const actual=baselineStages.reduce((v,s,i)=>{
    const p=result.stages[i].proposal;
    return p?p.scale*v+p.offset:s.transform(v);
   },x);
   const target=baselineStages.reduce((v,s)=>s.scale*v+s.offset,x);
   return close(actual,target);
  });
  let baselineCalls=0,baselineDetected=false;
  for(const x of [-31.25,0.5,34.5,87.5]){
   let observed=x,target=x;
   for(const s of baselineStages){observed=s.transform(observed);target=s.scale*target+s.offset;baselineCalls++}
   if(!close(observed,target))baselineDetected=true;
  }
  rows.push({kind,stageDetected:result.suspectStages.length>0,baselineDetected,
   agentExact:exact(result.suspectStages),contractExact:exact(contractSuspects),
   contractDetected:contractSuspects.length>0,previewAvailable,freshPass,contractCalls,stageCalls:calls,baselineCalls});
 }
}
const byKind=Object.fromEntries([...new Set(rows.map(r=>r.kind))].map(kind=>{
 const group=rows.filter(r=>r.kind===kind);
 return [kind,{cases:group.length,stageDetected:group.filter(r=>r.stageDetected).length,
  baselineDetected:group.filter(r=>r.baselineDetected).length,
  stageContractDetected:group.filter(r=>r.contractDetected).length,
  agentExactLocalization:group.filter(r=>r.agentExact).length,
  stageContractExactLocalization:group.filter(r=>r.contractExact).length,
  previewsAvailable:group.filter(r=>r.previewAvailable).length,
  previewsPassingFreshInputs:group.filter(r=>r.freshPass).length,
  stageContractCalls:group.reduce((s,r)=>s+r.contractCalls,0),
  stageCalls:group.reduce((s,r)=>s+r.stageCalls,0),baselineCalls:group.reduce((s,r)=>s+r.baselineCalls,0)}];
}));
const result={scope:'Generated affine pipelines and injected faults. Counts include stage callback invocations during inspection and preview. Hidden out-of-range faults remain undetected. Baseline observes final outputs only.',
 seed:34921,cases:rows.length,byKind,
 totals:{stageCalls:rows.reduce((s,r)=>s+r.stageCalls,0),baselineCalls:rows.reduce((s,r)=>s+r.baselineCalls,0),
  stageContractCalls:rows.reduce((s,r)=>s+r.contractCalls,0)}};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./PIPELINE-EVALUATION.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
