import {createHash} from 'node:crypto';
// Restricted behavioral models for two-column incremental keys.
// Matching observations do not establish the actual adapter or root cause.
export const incrementalModels=['append','sql-equals-replace','null-safe-replace','sql-equals-add','null-safe-add'];
const key=r=>JSON.stringify([r.kind,r.name]);
const signature=rows=>JSON.stringify(rows.map(r=>JSON.stringify([r.kind,r.name,r.count])).sort());
function validateRows(rows,name,unique){
 if(!Array.isArray(rows)||rows.length>1000)throw Error('Invalid '+name);
 const keys=new Set();
 for(const r of rows){
  if(!r||![r.kind,r.name].every(x=>x===null||(typeof x==='string'&&x.length<=100))||
   !Number.isSafeInteger(r.count)||Math.abs(r.count)>1e9)throw Error('Invalid row in '+name);
  if(unique&&keys.has(key(r)))throw Error('Duplicate logical key in '+name);
  keys.add(key(r));
 }
}
export function predictIncremental(model,initial,incoming){
 if(!incrementalModels.includes(model))throw Error('Unknown model');
 validateRows(initial,'initial',false);validateRows(incoming,'incoming',true);
 const out=initial.map(r=>({...r}));
 if(model==='append')return [...out,...incoming.map(r=>({...r}))];
 const nullSafe=model.startsWith('null-safe'),add=model.endsWith('-add');
 for(const row of incoming){
  const matches=out.map((r,i)=>({r,i})).filter(({r})=>key(r)===key(row)&&
   (nullSafe||(r.kind!==null&&r.name!==null)));
  if(matches.length>1)return null;
  if(!matches.length)out.push({...row});
  else{
   const index=matches[0].i,count=add?out[index].count+row.count:row.count;
   if(!Number.isSafeInteger(count)||Math.abs(count)>1e9)throw Error('Count exceeds local bounds');
   out[index]={...row,count};
  }
 }
 return out;
}
const catalog=[
 {initial:[{kind:null,name:'onion',count:5}],incoming:[{kind:null,name:'onion',count:7}]},
 {initial:[{kind:'fruit',name:'apple',count:5}],incoming:[{kind:'fruit',name:'apple',count:7}]},
 {initial:[{kind:null,name:'onion',count:5}],incoming:[{kind:'vegetable',name:'onion',count:7}]}
];
export function reviewIncremental(packet){return reviewIncrementalEvidence([packet]);}
export function reviewIncrementalEvidence(episodes){
 if(!Array.isArray(episodes)||!episodes.length||episodes.length>20)throw Error('Expected 1 to 20 observations');
 let compatible=[...incrementalModels];
 const history=[];
 for(const episode of episodes){
  if(!episode||typeof episode!=='object')throw Error('Invalid observation');
  const {initial,incoming,observed}=episode;
  validateRows(observed,'observed',false);
  // Evaluate every model for validation even when earlier evidence excluded it.
  const predictions=incrementalModels.map(model=>({model,rows:predictIncremental(model,initial,incoming)}));
  const before=[...compatible];
  compatible=compatible.filter(model=>{
   const prediction=predictions.find(p=>p.model===model);
   return prediction.rows&&signature(prediction.rows)===signature(observed);
  });
  const sha256=createHash('sha256').update(JSON.stringify([
   signature(initial),signature(incoming),signature(observed)])).digest('hex');
  history.push({sha256,before,after:[...compatible],unsupported:predictions.filter(p=>p.rows===null).map(p=>p.model)});
 }
 const scope='Finite models of a two-column key and integer count. Observations must share the same configuration. Adapter behavior, intended update semantics and source completeness require verification. Fingerprints identify supplied rows only.';
 if(compatible.length<2)return {state:'abstain',compatible,history,scope,
  reason:compatible.length?'One listed behavior matches the supplied rows.':'No listed behavior matches the supplied rows.',canary:null};
 const pairs=[];
 for(let i=0;i<compatible.length;i++)for(let j=i+1;j<compatible.length;j++)pairs.push([compatible[i],compatible[j]]);
 const options=catalog.map((c,index)=>{
  const outputs=Object.fromEntries(compatible.map(m=>[m,predictIncremental(m,c.initial,c.incoming)]));
  const separated=pairs.filter(([a,b])=>outputs[a]&&outputs[b]&&signature(outputs[a])!==signature(outputs[b])).length;
  return {...c,index,outputs,separated,totalPairs:pairs.length};
 }).filter(c=>!episodes.some(e=>signature(e.initial)===signature(c.initial)&&
  signature(e.incoming)===signature(c.incoming)))
  .sort((a,b)=>b.separated-a.separated||a.index-b.index);
 const best=options[0];
 return {state:best?.separated?'propose':'abstain',compatible,history,scope,
  reason:best?.separated?'A local canary separates listed behaviors.':'Catalog cannot separate the remaining behaviors.',
  canary:best?.separated?best:null};
}
