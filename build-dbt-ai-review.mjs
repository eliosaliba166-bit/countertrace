import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {dbtAiReview} from './dbt-ai-review.mjs';
const read=async n=>JSON.parse(await readFile(new URL(n,import.meta.url),'utf8'));
export async function renderDbtAiReview(){
 const [manifest,results,study,stress,openSet]=await Promise.all(['examples/dbt-manifest.json','examples/dbt-run-results.json',
  'DBT-LEARNED-PROBE-STUDY.json','DBT-PROBE-STRESS.json','DBT-OPEN-SET-STUDY.json'].map(read));
 const clean=structuredClone(results);
 clean.results.forEach(r=>{r.status='success';});
 const partial=structuredClone(results);
 partial.results=partial.results.filter(r=>r.unique_id!=='test.shop.order_totals');
 const ids=['model.a','model.b','model.c','model.d'],nodes=Object.fromEntries(ids.map(id=>[id,{resource_type:'model'}]));
 nodes['test.common']={resource_type:'test',depends_on:{nodes:ids}};
 const observed=[{unique_id:'test.common',status:'fail'}];
 for(const [i,mask] of [13,13,5,9,12,10,10,13,14].entries()){
  const id='test.t'+i;nodes[id]={resource_type:'test',depends_on:{nodes:ids.filter((_,j)=>mask&(1<<j))}};
  if(i<4)observed.push({unique_id:id,status:i===1?'fail':'pass'});
 }
 const meta={invocation_id:'illustrative-disagreement'};
 const cases=[{name:'Illustrative disagreement',review:dbtAiReview({metadata:meta,nodes},{metadata:meta,results:observed})},
  ...[['Two failed tests',results],['One observed failure',partial],['Healthy control',clean]]
   .map(([name,r])=>({name,review:dbtAiReview(manifest,r)}))];
 const template=await readFile(new URL('./dbt-ai-review.template.html',import.meta.url),'utf8');
 const payload=JSON.stringify({cases,study:study.groups,stress:stress.groups,openSet:openSet.groups}).replaceAll('<','\\u003c');
 if(template.split('__AI_REVIEW_DATA__').length!==2)throw Error('Invalid template');
 return template.replace('__AI_REVIEW_DATA__',()=>payload);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const page=new URL('./dbt-ai-review.html',import.meta.url),html=await renderDbtAiReview();
 if(process.argv.includes('--write'))await writeFile(page,html);
 else if(await readFile(page,'utf8')!==html)throw Error('AI review page is stale');
 console.log(JSON.stringify({verified:true,scope:'Generated local AI comparison page.'}));
}
