import {triageDbt} from './dbt-triage.mjs';
export function projectionDemo(manifest,results){
 const original=triageDbt(manifest,results);
 const test=Object.entries(manifest.nodes).find(([,n])=>n.resource_type==='test'&&
  n.depends_on.nodes.some(id=>manifest.nodes[id]?.resource_type==='model'));
 if(!test)throw Error('No suitable test node');
 const mutant=structuredClone(results);
 mutant.results.find(x=>x.unique_id===test[0]).status='fail';
 const report=triageDbt(manifest,mutant);
 return {original:{state:original.state,coverage:original.coverage,issues:original.issues.length,
  repeatedDependencyNodes:Object.values(manifest.nodes).filter(n=>new Set(n.depends_on.nodes).size<n.depends_on.nodes.length).length},
  mutation:{test:test[0],state:report.state,failed:report.failed,ranked:report.ranked},
  scope:'Published dbt-expectations structural projection. The failure is a synthetic status mutation. No dbt command runs locally.'};
}
