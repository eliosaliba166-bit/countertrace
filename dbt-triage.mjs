// Offline artifact triage. Dependency edges describe possible impact only.
// No SQL, code, commands or network requests are executed.
export function triageDbt(manifest,results){
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const id=v=>typeof v==='string'&&v.length>0&&v.length<=300;
 if(!object(manifest?.nodes)||!object(results)||!Array.isArray(results.results)||
  !id(manifest.metadata?.invocation_id)||!id(results.metadata?.invocation_id))
  throw Error('Expected manifest nodes, run results and invocation IDs');
 if(manifest.metadata.invocation_id!==results.metadata.invocation_id)
  throw Error('Artifact invocation IDs differ. Use artifacts from the same dbt invocation.');
 const nodes=new Map(Object.entries(manifest.nodes));
 for(const [key,node] of Object.entries(manifest.sources??{})){
  if(nodes.has(key))throw Error('Duplicate node ID');
  nodes.set(key,node);
 }
 if(nodes.size>2000||results.results.length>4000)throw Error('Artifact exceeds local limits');
 const children=new Map([...nodes.keys()].map(k=>[k,[]])),parents=new Map(),issues=[];
 let edges=0;
 for(const [key,node] of nodes){
  if(!id(key)||!object(node)||!id(node.resource_type))throw Error('Invalid manifest node');
  const rawDeps=node.depends_on?.nodes??[];
  if(!Array.isArray(rawDeps)||rawDeps.some(d=>!id(d)))
   throw Error('Invalid dependency list');
  // dbt can reference the same model more than once in a node.
  const deps=[...new Set(rawDeps)];
  edges+=deps.length;if(edges>20000)throw Error('Too many dependencies');
  parents.set(key,deps);
  for(const dep of deps){
   if(!nodes.has(dep)){issues.push('Missing dependency '+dep+' for '+key);continue;}
   children.get(dep).push(key);
  }
 }
 // Kahn's algorithm detects cycles without recursive stack growth.
 const degree=new Map([...parents].map(([k,p])=>[k,p.filter(x=>nodes.has(x)).length]));
 const queue=[...degree].filter(([,n])=>n===0).map(([k])=>k);
 for(let i=0;i<queue.length;i++)for(const child of children.get(queue[i])){
  degree.set(child,degree.get(child)-1);if(degree.get(child)===0)queue.push(child);
 }
 if(queue.length!==nodes.size)issues.push('Dependency graph contains a cycle');
 const statuses=new Map(),allowed=new Set(['success','pass','error','fail','warn','skipped','runtime error']);
 for(const r of results.results){
  if(!object(r)||!id(r.unique_id)||typeof r.status!=='string')throw Error('Invalid run result');
  if(statuses.has(r.unique_id))throw Error('Duplicate run result '+r.unique_id);
  const status=r.status.toLowerCase();statuses.set(r.unique_id,status);
  if(!nodes.has(r.unique_id))issues.push('Unknown result node '+r.unique_id);
  if(!allowed.has(status))issues.push('Unrecognized status for '+r.unique_id);
 }
 const failed=[...statuses].filter(([,s])=>['error','fail','runtime error'].includes(s))
  .map(([node,status])=>({node,status})).sort((a,b)=>a.node.localeCompare(b.node));
 const candidates=new Map();
 const add=(node,reason)=>{
  if(nodes.get(node)?.resource_type!=='model')return;
  if(!candidates.has(node))candidates.set(node,new Set());
  candidates.get(node).add(reason);
 };
 for(const failure of failed){
  const type=nodes.get(failure.node)?.resource_type;
  if(type==='model')add(failure.node,failure.node);
  if(type==='test')for(const p of parents.get(failure.node)??[])add(p,failure.node);
 }
 if(candidates.size>100)throw Error('Too many investigation candidates');
 const ranked=[];
 if(!issues.length)for(const [node,reasons] of candidates){
  const visited=new Set([node]),todo=[node];
  for(let i=0;i<todo.length;i++)for(const child of children.get(todo[i])??[])
   if(!visited.has(child)){visited.add(child);todo.push(child);}
  ranked.push({node,observedFailures:[...reasons].sort(),
   downstreamModels:[...visited].filter(k=>k!==node&&nodes.get(k)?.resource_type==='model').length,
   downstreamFailures:failed.filter(f=>f.node!==node&&!reasons.has(f.node)&&visited.has(f.node)).map(f=>f.node)});
 }
 ranked.sort((a,b)=>b.downstreamFailures.length-a.downstreamFailures.length||
  b.downstreamModels-a.downstreamModels||a.node.localeCompare(b.node));
 const coverage={manifestNodes:nodes.size,reportedNodes:statuses.size,
  unreportedNodes:[...nodes.keys()].filter(k=>!statuses.has(k)).length,
  warnings:[...statuses].filter(([,s])=>s==='warn').map(([k])=>k).sort(),
  skipped:[...statuses].filter(([,s])=>s==='skipped').map(([k])=>k).sort()};
 return {state:issues.length?'abstain':failed.length?'review':'no observed failures',
  invocationId:manifest.metadata.invocation_id,issues,failed,ranked,coverage,
  scope:'Artifact dependency reachability suggests investigation order. It cannot prove root cause or row-level impact. Unexecuted nodes have unknown status.'};
}
