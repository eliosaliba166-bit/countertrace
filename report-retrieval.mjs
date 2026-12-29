// Read-only lexical retrieval of candidate report SQL for a business request.
const stop=new Set(('the a an of to in on for and or is are was were with by from as at that this these '+
 'show me list find give get all each how many much what which who where when than their there '+
 'select where join left right inner outer full cross on group order by having distinct count sum avg '+
 'min max case when then else end as cast date integer numeric text null not is asc desc limit '+
 'stg rpt int fct dim raw').split(/\s+/));
function terms(text){
 return (String(text??'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().match(/[a-z]+|\d+/g)??[])
  .map(t=>t.length>4&&t.endsWith('s')&&!t.endsWith('ss')?t.slice(0,-1):t)
  .filter(t=>t.length>2&&!stop.has(t));
}
export function retrieveReports(request,candidates,{method='bm25'}={}){
 if(typeof request!=='string'||request.length>12000||!Array.isArray(candidates)||candidates.length>200||
  !['bm25','jaccard'].includes(method))throw Error('Invalid retrieval input');
 const ids=new Set();
 const docs=candidates.map(c=>{
  if(!c||typeof c.id!=='string'||!c.id||ids.has(c.id)||typeof c.sql!=='string'||c.sql.length>200000)
   throw Error('Invalid candidate report');
  ids.add(c.id);
  const tokens=terms(c.sql),freq=new Map();
  for(const t of tokens)freq.set(t,(freq.get(t)??0)+1);
  return {id:c.id,freq,length:tokens.length};
 });
 const q=[...new Set(terms(request))],average=docs.reduce((s,d)=>s+d.length,0)/(docs.length||1)||1;
 const df=new Map(q.map(t=>[t,docs.filter(d=>d.freq.has(t)).length]));
 return docs.map(d=>{
  const matched=q.filter(t=>d.freq.has(t));
  let score=0;
  if(method==='jaccard')score=matched.length/(new Set([...q,...d.freq.keys()]).size||1);
  else for(const t of matched){
   const f=d.freq.get(t),n=df.get(t),idf=Math.log(1+(docs.length-n+.5)/(n+.5));
   score+=idf*f*2.2/(f+1.2*(.25+.75*d.length/average));
  }
  return {id:d.id,score,matched};
 }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
}
