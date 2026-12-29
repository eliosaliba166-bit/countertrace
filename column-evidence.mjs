// Expand a ranked source lead into column leads only where a failed test
// references a projected output with static source-column lineage.
export function expandColumnEvidence(project,observations,ranking){
 const support=new Map();
 for(const o of observations){
  if(o.type!=='test')continue;
  const model=project.tests?.[o.name],columns=project.testColumns?.[o.name]??[];
  for(const column of columns){
   for(const leaf of project.outputs?.[model]?.[column]??[]){
    const dot=leaf.indexOf('.');
    if(dot<1||dot===leaf.length-1)continue;
    const table=leaf.slice(0,dot),source='source.dt.'+table;
    if(!ranking.includes(source))continue;
    const node='column.dt.'+leaf;
    if(!support.has(node))support.set(node,{node,source,tests:[],outputs:[]});
    const e=support.get(node);
    if(!e.tests.includes(o.name))e.tests.push(o.name);
    if(!e.outputs.includes(model+'.'+column))e.outputs.push(model+'.'+column);
   }
  }
 }
 const evidence=[...support.values()].sort((a,b)=>b.tests.length-a.tests.length||a.node.localeCompare(b.node));
 const expanded=[];
 for(const node of ranking){
  // Keep the table as a separate possible cause. Column lineage alone
  // cannot distinguish a source fault from a transformation fault.
  expanded.push(...evidence.filter(e=>e.source===node).map(e=>e.node),node);
 }
 return {ranking:expanded,evidence,scope:'Static projection lineage is a lead, not proof of a faulty column.'};
}

// Reorder only existing candidates by the number of observed test outputs
// whose static projection depends on them. Preserve the original tie order.
export function rankProjectionRelevance(project,observations,ranking){
 const support=new Map();
 for(const o of observations){
  if(o.type!=='test')continue;
  const model=project.tests?.[o.name];
  for(const column of project.testColumns?.[o.name]??[]){
   const path=project.paths?.[model]?.[column];
   if(!path)continue;
   const nodes=[...path.models.map(n=>'model.dt.'+n),...path.sources.map(n=>'source.dt.'+n)];
   for(const node of nodes){
    if(!support.has(node))support.set(node,new Set());
    support.get(node).add(o.name+':'+column);
   }
  }
 }
 const evidence=[...support].map(([node,outputs])=>({node,outputs:[...outputs].sort()}));
 const ranked=[...ranking].sort((a,b)=>(support.get(b)?.size??0)-(support.get(a)?.size??0));
 return {ranking:ranked,evidence};
}

// Predicates can affect row membership even when their columns are absent
// from the SELECT list. This is a separate, experimental ordering signal.
export function rankPredicateRelevance(project,observations,ranking){
 const support=new Map();
 for(const o of observations){
  if(!['test','drift'].includes(o.type))continue;
  const kind=o.type==='drift'?'drift':project.testKinds?.[o.name];
  if(!['cardinality','comparison','drift'].includes(kind))continue;
  const start=o.type==='drift'?o.name:project.tests?.[o.name],seen=new Set(),queue=[start];
  while(queue.length&&seen.size<2000){
   const model=queue.pop();if(!model||seen.has(model))continue;
   seen.add(model);
   const predicates=(project.predicates?.[model]??[]).filter(p=>
    p.kind==='join'||(['cardinality','drift'].includes(kind)&&p.kind==='filter'));
   if(predicates.length){
    const node='model.dt.'+model;
    if(!support.has(node))support.set(node,[]);
    support.get(node).push({test:o.name,kind,clauses:[...new Set(predicates.map(p=>p.kind))]});
   }
   queue.push(...(project.models?.[model]??[]));
  }
 }
 return {ranking:[...ranking].sort((a,b)=>(support.get(b)?.length??0)-(support.get(a)?.length??0)),
  evidence:[...support].map(([node,tests])=>({node,tests}))};
}
