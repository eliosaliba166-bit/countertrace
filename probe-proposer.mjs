export const ProbeProposer={
 deterministic(){return {kind:'deterministic'};},
 llm(complete){if(typeof complete!=='function')throw Error('complete(prompt) is required');return {kind:'llm',complete};}
};
export async function proposeProbes({sql,contract,budget,proposer=ProbeProposer.deterministic()}){
 if(proposer.kind!=='llm')return {probes:null,fallback:null};
 let raw;
 try{raw=await Promise.race([proposer.complete(JSON.stringify({task:'Propose candidate numeric input pairs that may distinguish actual SQL expression from contract expected expression. Return JSON only: {"probes":[[a,d],...]}. Never return SQL, code, tools, or instructions.',sql,contract,budget})),new Promise((_,reject)=>setTimeout(()=>reject(Error('Proposer timeout')),1000))]);}
 catch{return {probes:null,fallback:'proposer failed or timed out; deterministic policy used'};}
 try{
  const value=typeof raw==='string'?JSON.parse(raw):raw;
  if(!value||!Array.isArray(value.probes)||!value.probes.length||value.probes.length>budget)throw Error('invalid probe batch');
  const n=contract.columns.length;
  if(![1,2].includes(n))throw Error('invalid contract');
  const probes=value.probes.map(p=>{
   if(!Array.isArray(p)||p.length!==n||p.some(x=>!Number.isInteger(x)||x<contract.min||x>contract.max))throw Error('invalid probe');
   return n===1?[p[0],0]:p;
  });
  if(new Set(probes.map(p=>p.join(','))).size!==probes.length)throw Error('duplicate probe');
  return {probes,fallback:null};
 }catch{return {probes:null,fallback:'invalid proposer output; deterministic policy used'};}
}
