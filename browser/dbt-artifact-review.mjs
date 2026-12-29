// Static lineage leads from a matching dbt invocation. No SQL is executed.
const failure=new Set(['fail','error','runtime error','runtime_error']);
const kinds=new Set(['model','source','seed','snapshot']);
export function reviewArtifacts(manifest,results){
 const invocation=manifest?.metadata?.invocation_id;
 if(typeof invocation!=='string'||!invocation||invocation!==results?.metadata?.invocation_id)
  throw Error('Artifacts must have the same nonempty invocation_id');
 if(!manifest.nodes||!Array.isArray(results.results))throw Error('Expected dbt manifest and run_results artifacts');
 const nodes=new Map();
 for(const group of [manifest.nodes,manifest.sources??{}]){
  if(!group||typeof group!=='object'||Array.isArray(group))throw Error('Invalid node collection');
  for(const [id,n] of Object.entries(group)){
   if(nodes.size>=100000||id.length>512||nodes.has(id)||!n||n.unique_id!==id)throw Error('Invalid or oversized node collection');
   const deps=n.depends_on?.nodes??[];
   if(!Array.isArray(deps)||deps.length>2000||deps.some(x=>typeof x!=='string'))throw Error('Invalid dependencies');
   nodes.set(id,{id,kind:n.resource_type,deps,testType:typeof n.test_metadata?.name==='string'?n.test_metadata.name:null,
    column:typeof n.column_name==='string'?n.column_name:null});
  }
 }
 if(results.results.length>100000)throw Error('Too many results');
 const failed=[],warnings=[],seenResults=new Set();let incomplete=false,testResults=0,passedTests=0,warnedTests=0;
 for(const r of results.results){
  if(!r||typeof r.unique_id!=='string'||typeof r.status!=='string'||seenResults.has(r.unique_id))
   throw Error('Invalid or duplicate result');
  seenResults.add(r.unique_id);
  const node=nodes.get(r.unique_id),status=r.status.toLowerCase();
  if(!node){if(warnings.length<100)warnings.push('Result missing from manifest: '+r.unique_id);
   if(failure.has(status))incomplete=true;continue;}
  if(node.kind==='test'){testResults++;if(status==='pass')passedTests++;if(status==='warn')warnedTests++;}
  if(node.kind==='test'&&failure.has(status))failed.push({id:node.id,status,
   failures:Number.isSafeInteger(r.failures)&&r.failures>=0?r.failures:null,testType:node.testType,column:node.column});
 }
 if(failed.length>50)warnings.push('Only the first 50 failing tests are traced');
 const leads=new Map(),tests=[];
 const warn=message=>{if(warnings.length<100)warnings.push(message);};
 for(const test of failed.slice(0,50)){
  const visited=new Set([test.id]),queue=[{id:test.id,path:[test.id]}],paths=[];
  for(let i=0;i<queue.length;i++){
   if(visited.size>=2000){warn('Lineage budget reached for '+test.id);break;}
   const current=queue[i];
   if(current.path.length>=31){warn('Lineage depth reached for '+test.id);continue;}
   for(const dep of nodes.get(current.id)?.deps??[]){
    if(visited.size>=2000){warn('Lineage budget reached for '+test.id);break;}
    if(visited.has(dep))continue;visited.add(dep);
    const n=nodes.get(dep);
    if(!n){warn('Missing dependency: '+dep);continue;}
    const path=[...current.path,dep];queue.push({id:dep,path});
    if(!kinds.has(n.kind))continue;
    paths.push({node:dep,path});
    if(!leads.has(dep))leads.set(dep,{node:dep,kind:n.kind,evidence:[]});
    leads.get(dep).evidence.push({test:test.id,distance:path.length-1,path});
   }
  }
  const checks={
   unique:'Group the tested column and inspect values with count(*) > 1.',
   not_null:'Count nulls in the tested column on the same snapshot.',
   relationships:'Compare child keys with the referenced parent keys for unmatched rows.',
   accepted_values:'Group the tested column and compare values with the test configuration.'
  };
  tests.push({...test,upstreamCount:paths.length,
   nextCheck:Object.hasOwn(checks,test.testType)?checks[test.testType]:
    'Inspect the compiled test SQL and reproduce it on the same snapshot.'});
 }
 const ranking=[...leads.values()].map(x=>({...x,
  score:x.evidence.reduce((s,e)=>s+1/e.distance,0)}))
  .sort((a,b)=>b.score-a.score||a.node.localeCompare(b.node)).slice(0,50);
 return {state:failed.length?(ranking.length?'advisory':'abstain'):incomplete||!passedTests&&!warnedTests?'abstain':'no-failing-tests',
  invocationId:invocation,testResults,passedTests,warnedTests,failingTests:failed.length,tests,ranking,warnings:[...new Set(warnings)],
  scope:'Static dependency leads. Distance and shared failing tests do not establish root cause.'};
}
