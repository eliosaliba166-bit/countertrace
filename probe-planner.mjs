// Minimax search over a small, declared set of candidate functions and inputs.
// The caller supplies its numeric comparison policy. This is a planning aid,
// not evidence that a function outside the candidate set has been identified.
export function planProbe(candidates,inputs,close){
 if(candidates.length>12||inputs.length>8)throw Error('Probe planning exceeds search bounds');
 if(candidates.length<2||!inputs.length)return {index:-1,worstCase:0};
 const values=inputs.map(x=>candidates.map(h=>h.fn(x)));
 if(values.some(row=>row.some(v=>!Number.isFinite(v))))throw Error('Non-finite hypothesis prediction');
 const memo=new Map();
 function solve(ids,available){
  if(ids.length<2||!available.length)return {index:-1,worstCase:0};
  const key=ids.join(',')+'|'+available.join(',');
  if(memo.has(key))return memo.get(key);
  let best={index:-1,worstCase:Infinity,branches:0};
  for(const index of available){
   const signatures=new Map();
   for(const id of ids){
    const compatible=ids.filter(other=>close(values[index][id],values[index][other]));
    signatures.set(compatible.join(','),compatible);
   }
   const groups=[...signatures.values()];
   if(groups.some(group=>group.length===ids.length))continue;
   const next=available.filter(i=>i!==index);
   const worstCase=1+Math.max(...groups.map(group=>solve(group,next).worstCase));
   if(worstCase<best.worstCase||(worstCase===best.worstCase&&groups.length>best.branches))
    best={index,worstCase,branches:groups.length};
  }
  if(best.index<0)best={index:-1,worstCase:0,branches:0};
  memo.set(key,best);return best;
 }
 const {index,worstCase}=solve(candidates.map((_,i)=>i),inputs.map((_,i)=>i));
 return {index,worstCase};
}
