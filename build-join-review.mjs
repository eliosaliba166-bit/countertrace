import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {planJoinCanary} from './join-canary.mjs';

export function joinReviewScenarios(){
 const orders=[{rid:'r1',orderId:'o1',customerId:'c1'},
  {rid:'r2',orderId:'o1',customerId:'c1'},{rid:'r3',orderId:'o2',customerId:null}];
 const customers=[{id:'c1'}];
 const cases=[
  ['Ambiguous clean output','All listed models explain the same clean output.',
   {orders:orders.slice(0,1),customers,joined:[{rid:'r1'}]}],
  ['Missing reference','The output excludes the missing reference and retains both duplicate business keys.',
   {orders,customers,joined:[{rid:'r1'},{rid:'r2'}]}],
  ['Unrecognized output','An output ID has no corresponding source record.',
   {orders,customers,joined:[{rid:'r1'},{rid:'unexpected'}]}],
  ['Duplicate key retained','Inner and left joins both retain the two valid records.',
   {orders:orders.slice(0,2),customers,joined:[{rid:'r1'},{rid:'r2'}]}],
  ['One compatible model','First-per-order matches among the listed models only.',
   {orders:orders.slice(0,2),customers,joined:[{rid:'r1'}]}]
 ];
 return cases.map(([name,description,snapshot])=>({name,description,snapshot,plan:planJoinCanary(snapshot)}));
}
export async function renderJoinReview(scenarios=joinReviewScenarios()){
 if(!Array.isArray(scenarios)||!scenarios.length||scenarios.length>20)throw Error('Expected 1 to 20 scenarios');
 const template=await readFile(new URL('./join-review.template.html',import.meta.url),'utf8');
 if(template.split('__COUNTERTRACE_DATA__').length!==2)throw Error('Invalid template');
 const data=JSON.stringify(scenarios).replaceAll('<','\\u003c');
 return template.replace('__COUNTERTRACE_DATA__',()=>data);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const file=new URL('./join-review.html',import.meta.url),html=await renderJoinReview();
 if(process.argv.includes('--write'))await writeFile(file,html);
 else if(await readFile(file,'utf8')!==html)throw Error('Join review page is stale');
 console.log(JSON.stringify({verified:true,scenarios:joinReviewScenarios().length,
  scope:'Offline static page generated from the local planner.'}));
}
