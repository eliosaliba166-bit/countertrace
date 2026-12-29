import {incrementalModels,predictIncremental,reviewIncrementalEvidence} from './incremental-review.mjs';

const signature=rows=>JSON.stringify(rows.map(r=>JSON.stringify([r.kind,r.name,r.count])).sort());
// Finite, deliberately small experiments. Each batch has unique keys.
export function canaryCatalog(){
 const keys=[[null,'apple'],['fruit','apple'],['fruit',null]];
 const rows=[[]];
 for(const [kind,name] of keys)for(const count of [1,2])rows.push([{kind,name,count}]);
 return rows.flatMap(initial=>rows.map(incoming=>({initial,incoming})));
}

export function planCanaries(models=incrementalModels){
 if(!Array.isArray(models)||new Set(models).size!==models.length||
  models.some(m=>!incrementalModels.includes(m)))throw Error('Invalid candidate set');
 const catalog=canaryCatalog().map((probe,index)=>({...probe,index,
  predictions:Object.fromEntries(models.map(m=>[m,predictIncremental(m,probe.initial,probe.incoming)]))}));
 const memo=new Map();
 function solve(remaining,budget){
  if(remaining.length<2)return {depth:0,totalCalls:0,model:remaining[0]??null};
  if(!budget)return null;
  const key=budget+':'+remaining.join('|');if(memo.has(key))return memo.get(key);
  let best=null;
  for(const probe of catalog){
   const groups=new Map();let supported=true;
   for(const m of remaining){
    const rows=probe.predictions[m];if(!rows){supported=false;break;}
    const sig=signature(rows);if(!groups.has(sig))groups.set(sig,[]);
    groups.get(sig).push(m);
   }
   if(!supported||groups.size<2)continue;
   const branches=[...groups].map(([observed,group])=>({observed,models:group,next:solve(group,budget-1)}));
   if(branches.some(b=>!b.next))continue;
   const depth=1+Math.max(...branches.map(b=>b.next.depth));
   const totalCalls=remaining.length+branches.reduce((n,b)=>n+b.next.totalCalls,0);
   const size=probe.initial.length+probe.incoming.length;
   if(!best||totalCalls<best.totalCalls||totalCalls===best.totalCalls&&
    (depth<best.depth||depth===best.depth&&size<best.size)){
    best={depth,totalCalls,size,probe:{initial:probe.initial,incoming:probe.incoming},branches};
   }
  }
  memo.set(key,best);return best;
 }
 if(models.length<2)return solve([...models],0);
 for(let budget=1;budget<models.length;budget++){
  const solution=solve([...models],budget);if(solution)return solution;
 }
 return null;
}

export function planFromEvidence(episodes){
 const review=reviewIncrementalEvidence(episodes);
 return {compatible:review.compatible,scope:review.scope,
  plan:review.compatible.length>1?planCanaries(review.compatible):null,
  validation:review.compatible.length===1?validationCanaries().filter(p=>!episodes.some(e=>
   signature(e.initial)===signature(p.initial)&&signature(e.incoming)===signature(p.incoming))):[],
  warning:'Optimal only over the declared finite catalog and behaviors. Execute proposed probes in an isolated test environment. An unlisted output requires review.'};
}

// These probes are outside the planning catalog. They can falsify a surviving
// model on fresh recorded evidence and never authorize a production change.
export function validationCanaries(){
 return [
  {initial:[{kind:'fruit',name:'apple',count:5}],incoming:[{kind:'fruit',name:'apple',count:7}]},
  {initial:[{kind:null,name:'apple',count:11}],incoming:[{kind:null,name:'apple',count:13}]}
 ];
}
