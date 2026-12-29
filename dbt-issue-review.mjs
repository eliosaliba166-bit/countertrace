import {rankDbtSources} from './dbt-source-review.mjs';
import {issueLeads,fuseIssueLeads} from './dbt-issue-ranker.mjs';
export function reviewDbtIssues(manifest,results,issues){
 if(!Array.isArray(issues)||issues.length>1000)throw Error('Expected at most 1000 issue records');
 const ids=new Set();
 for(const i of issues){
  if(!i||typeof i.id!=='string'||!i.id||i.id.length>100||ids.has(i.id)||
   typeof i.title!=='string'||i.title.length>500||typeof i.body!=='string'||i.body.length>8000||
   !Array.isArray(i.mentions)||i.mentions.length>30||i.mentions.some(m=>typeof m!=='string'||m.length>300))
   throw Error('Invalid or duplicate issue record');
  ids.add(i.id);
 }
 const base=rankDbtSources(manifest,results);
 if(base.state==='abstain')return {state:'abstain',reason:base.reason,ranking:[]};
 const observations=results.results.filter(r=>['fail','error','runtime error'].includes(r.status.toLowerCase()))
  .map(r=>({name:manifest.nodes[r.unique_id]?.name??r.unique_id.split('.').at(-1)}));
 const leads=issueLeads(issues,observations,base.ranked);
 const order=fuseIssueLeads(base.ranked,leads),byNode=new Map(leads.map(c=>[c.node,c]));
 return {state:'advisory',reason:'Experimental fusion of synthetic-trained ordering and optional issue leads.',
  ranking:order.map(node=>({node,leads:byNode.get(node).leads,evidence:byNode.get(node).evidence,
   passingTests:byNode.get(node).passingTests})),
  scope:'Issue text and mentions are unverified leads. No issue instructions or SQL are executed.'};
}
