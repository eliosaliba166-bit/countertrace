import {guardEvidence} from './dbt-open-set-guard.mjs';
import {structuralGuard} from './dbt-structural-guard.mjs';
export const guardCases=['base','repeated','conflict'];
export function guardLab(name){
 if(!guardCases.includes(name))throw Error('Unknown guard scenario');
 const nodes={};
 for(const id of ['a','b','c'])nodes['model.'+id]={resource_type:'model'};
 for(const [id,deps] of [['t1',['model.a','model.b']],['t2',['model.b','model.c']],
  ['t3',['model.a']],['t4',['model.c']]])
  nodes[id]={resource_type:'test',depends_on:{nodes:deps}};
 const results=[{unique_id:'t1',status:'fail'},{unique_id:'t2',status:'fail'},
  {unique_id:'t3',status:'pass'},{unique_id:'t4',status:'pass'}];
 const copies=name==='repeated'?10:name==='conflict'?1:0;
 for(let i=0;i<copies;i++){
  const id='copy'+i;nodes[id]=structuredClone(nodes.t1);
  results.push({unique_id:id,status:name==='conflict'?'pass':'fail'});
 }
 const meta={invocation_id:'structural-guard-lab'};
 const manifest={metadata:meta,nodes},run={metadata:meta,results};
 return {name,original:guardEvidence(manifest,run),grouped:structuralGuard(manifest,run)};
}
export function guardLabReport(){return {scope:'Constructed dependency-signature examples. Repeated tests may have correlated outcomes. Equal topology does not imply equal SQL semantics. Weights are uncalibrated.',
 cases:guardCases.map(guardLab)};}
