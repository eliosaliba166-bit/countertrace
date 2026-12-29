import {triageDbt} from './dbt-triage.mjs';
import {contextDbt} from './dbt-context.mjs';
import {writeFile} from 'node:fs/promises';
let state=918273;
const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
const groups=[];
for(const visibility of ['dense','sparse','root unobserved']){
 const n={visibility,cases:0,rootCandidates:0,graphTop1:0,alphabeticalTop1:0,graphTop3:0,alphabeticalTop3:0,
  contextCandidates:0,contextTop1:0,contextTop3:0,contextCandidateTotal:0,contrastTop1:0,contrastTop3:0};
 for(let trial=0;trial<500;trial++){
  const nodes={},results=[],labels=Array.from({length:12},(_,i)=>String(i).padStart(2,'0'));
  for(let i=labels.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[labels[i],labels[j]]=[labels[j],labels[i]];}
  const ids=labels.map(label=>'model.demo.m'+label);
  const root=2+Math.floor(random()*5),descendants=new Set([root]);
  for(let i=0;i<ids.length;i++){
   const deps=i===0?[]:[ids[random()<.75?i-1:Math.floor(random()*i)]];
   if(i>1&&random()<.5){const extra=ids[Math.floor(random()*(i-1))];if(!deps.includes(extra))deps.push(extra);}
   nodes[ids[i]]={resource_type:'model',depends_on:{nodes:deps}};
   if(deps.some(d=>descendants.has(ids.indexOf(d))))descendants.add(i);
   const test='test.demo.t'+String(i).padStart(2,'0');
   nodes[test]={resource_type:'test',depends_on:{nodes:[ids[i]]}};
   const fails=i===root?visibility!=='root unobserved':
    descendants.has(i)?random()<(visibility==='dense'?.8:.2):random()<.12;
   if(fails)results.push({unique_id:test,status:'fail'});
   else if(i!==root||visibility!=='root unobserved')results.push({unique_id:test,status:'pass'});
  }
  const manifest={metadata:{invocation_id:'sim'},nodes},run={metadata:{invocation_id:'sim'},results};
  const report=triageDbt(manifest,run),context=contextDbt(manifest,run).context.map(c=>c.node);
  const contrast=contextDbt(manifest,run,{usePassEvidence:true}).context.map(c=>c.node);
  const graph=report.ranked.map(r=>r.node),alphabet=[...graph].sort(),target=ids[root];
  n.cases++;n.rootCandidates+=Number(graph.includes(target));
  n.graphTop1+=Number(graph[0]===target);n.alphabeticalTop1+=Number(alphabet[0]===target);
  n.graphTop3+=Number(graph.slice(0,3).includes(target));n.alphabeticalTop3+=Number(alphabet.slice(0,3).includes(target));
  n.contextCandidates+=Number(context.includes(target));n.contextTop1+=Number(context[0]===target);
  n.contextTop3+=Number(context.slice(0,3).includes(target));n.contextCandidateTotal+=context.length;
  n.contrastTop1+=Number(contrast[0]===target);n.contrastTop3+=Number(contrast.slice(0,3).includes(target));
 }
 groups.push(n);
}
const report={scope:'Synthetic DAGs with an injected root and random test failures. Graph and bounded ancestor-context rankings are deterministic. The root-unobserved group deliberately omits its direct failure. Reachability is not causal proof; this is not a production or AI advantage study.',seed:918273,groups};
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./DBT-TRIAGE-EVALUATION.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
