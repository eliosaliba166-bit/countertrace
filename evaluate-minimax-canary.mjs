import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {incrementalModels,predictIncremental,reviewIncrementalEvidence} from './incremental-review.mjs';
import {sqlIncremental} from './incremental-study.mjs';
import {canaryCatalog,planCanaries,validationCanaries} from './minimax-canary.mjs';
const sig=rows=>JSON.stringify(rows.map(r=>JSON.stringify([r.kind,r.name,r.count])).sort());

export function evaluateCanaries(){
 let sqlChecks=0,sqlMismatches=0,subsets=0,paths=0,wrongLeaves=0,unknownRejected=0;
 const catalog=canaryCatalog();
 for(const p of catalog)for(const model of incrementalModels){
  const expected=predictIncremental(model,p.initial,p.incoming);
  const actual=sqlIncremental(model,p.initial,p.incoming);sqlChecks++;
  if(!expected||sig(expected)!==sig(actual))sqlMismatches++;
 }
 const baselinePaths=[];
 for(const truth of incrementalModels){
  const episodes=[{initial:[],incoming:[],observed:[]}];
  let review=reviewIncrementalEvidence(episodes),calls=0;
  while(review.canary&&calls<10){
   const {initial,incoming}=review.canary;
   episodes.push({initial,incoming,observed:sqlIncremental(truth,initial,incoming)});
   calls++;review=reviewIncrementalEvidence(episodes);
  }
  baselinePaths.push({truth,calls,remaining:review.compatible});
 }
 const subsetResults=[];
 for(let mask=1;mask<1<<incrementalModels.length;mask++){
  const models=incrementalModels.filter((_,i)=>mask&(1<<i)),plan=planCanaries(models);
  if(!plan)throw Error('Unseparated subset');subsets++;
  subsetResults.push({models,depth:plan.depth,totalCalls:plan.totalCalls});
  for(const truth of models){
   let node=plan,episodes=[];
   while(node.probe){
    const {initial,incoming}=node.probe;
    const observed=sqlIncremental(truth,initial,incoming);
    episodes.push({initial,incoming,observed});
    const branch=node.branches.find(b=>b.observed===sig(observed));
    if(!branch)throw Error('SQL output has no predicted branch');
    node=branch.next;
   }
   paths++;
   if(node.model!==truth||episodes.length>plan.depth)wrongLeaves++;
   if(episodes.length){
    const bad=structuredClone(episodes);bad[0].observed=[{kind:'unlisted',name:'fault',count:987}];
    if(reviewIncrementalEvidence(bad).compatible.length===0)unknownRejected++;
   }
  }
 }
 // A deliberately unseen behavior changes output only for larger counts.
 // The planning catalog cannot expose it. Fresh held-out probes can.
 const hiddenSql=(model,initial,incoming)=>{
  const rows=sqlIncremental(model,initial,incoming);
  return incoming.some(r=>r.count>=5)?rows.map(r=>({...r,count:r.count+1})):rows;
 };
 let hiddenAccepted=0,hiddenRejectedAfterValidation=0;
 for(const truth of incrementalModels){
  let node=planCanaries();const episodes=[];
  while(node.probe){
   const {initial,incoming}=node.probe,observed=hiddenSql(truth,initial,incoming);
   episodes.push({initial,incoming,observed});
   node=node.branches.find(b=>b.observed===sig(observed))?.next;
   if(!node)throw Error('Unexpected hidden behavior in catalog');
  }
  if(node.model===truth)hiddenAccepted++;
  for(const {initial,incoming} of validationCanaries())
   episodes.push({initial,incoming,observed:hiddenSql(truth,initial,incoming)});
  if(!reviewIncrementalEvidence(episodes).compatible.length)hiddenRejectedAfterValidation++;
 }
 return {scope:'Finite catalog and five declared behaviors. SQLite independently realizes the same semantics. No dbt or production execution.',
  catalogSize:catalog.length,sqlChecks,sqlMismatches,subsets,paths,wrongLeaves,unknownRejected,
  baselinePaths,hiddenAccepted,hiddenRejectedAfterValidation,fullPlan:planCanaries(),subsetResults};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const r=evaluateCanaries();
 if(process.argv.includes('--write'))writeFileSync(new URL('./MINIMAX-CANARY-STUDY.json',import.meta.url),JSON.stringify(r,null,2)+'\n');
 console.log(JSON.stringify({...r,fullPlan:{depth:r.fullPlan.depth,totalCalls:r.fullPlan.totalCalls},subsetResults:undefined},null,2));
 if(r.sqlMismatches||r.wrongLeaves)process.exitCode=1;
}
