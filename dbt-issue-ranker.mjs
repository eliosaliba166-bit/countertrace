const stop=new Set(['the','a','an','in','on','of','to','and','is','must','not','null','no','test','model','fct','stg','dim','failed']);
function tokens(text){
 return new Set((String(text).toLowerCase().match(/[a-z0-9]+/g)??[]).filter(t=>t.length>2&&!stop.has(t)));
}
// Candidate evidence comes from a bounded lineage search. Issue mentions
// are optional leads, never proof. No issue is executed or treated as policy.
function defaultReference(node){
 const parts=node.split('.'),kind=parts[0],name=parts.at(-1);
 return kind==='model'?'model:'+name:kind==='source'?'table:'+name:null;
}
export function issueLeads(issues,observations,candidates,{referenceForNode=defaultReference}={}){
 const query=tokens(observations.map(o=>o.name??'').join(' '));
 return candidates.map(c=>{
  const reference=referenceForNode(c.node);
  const leads=[];
  for(const issue of issues){
   if(!issue.mentions.includes(c.node)&&(!reference||!issue.mentions.includes(reference)))continue;
   const words=tokens(issue.title+' '+issue.body),overlap=[...query].filter(t=>words.has(t));
   if(overlap.length<2)continue;
   leads.push({id:issue.id,overlap,weight:overlap.length/Math.max(1,query.size)});
  }
  const base=c.evidence.reduce((s,e)=>s+1/(1+e.distance)**2,0)-
   c.passingTests.reduce((s,e)=>s+.15/(1+e.distance)**2,0);
  return {...c,score:base+.35*Math.max(0,...leads.map(l=>l.weight)),leads};
 }).sort((a,b)=>b.score-a.score||a.node.localeCompare(b.node));
}
// Rank fusion preserves learned order when no issue has a matching lead.
export function fuseIssueLeads(learned,issueRanked){
 if(!issueRanked.some(c=>c.leads.length))return learned.map(c=>c.node);
 const issuePosition=new Map(issueRanked.map((c,i)=>[c.node,i+1]));
 return learned.map((c,i)=>({node:c.node,score:1/(10+i+1)+1/(10+issuePosition.get(c.node))}))
  .sort((a,b)=>b.score-a.score||a.node.localeCompare(b.node)).map(c=>c.node);
}
