import {prepareDbtLab,labScenarios} from './run-dbt-lab.mjs';
import {investigateBoundaries} from './boundary-investigator.mjs';
import {staticPolicy} from './dbt-static-policy.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const [python,scratch,...flags]=process.argv.slice(2);
if(!python||!scratch||flags.some(f=>f!=='--save'))throw Error('Pass Python, existing scratch directory and optional --save');
const contract=JSON.parse(await readFile(new URL('./example-boundary-contract.json',import.meta.url),'utf8'));
const [up,down]=contract.boundaries.map(b=>b.test);
const rows=[];
for(const scenario of labScenarios){
 const lab=await prepareDbtLab(python,scratch,scenario);
 lab.command(['test'],[0,1]);
 const manifest=await lab.artifact('manifest.json'),full=await lab.artifact('run_results.json');
 if(manifest.metadata.invocation_id!==full.metadata.invocation_id||manifest.metadata.adapter_type!=='sqlite')throw Error('Unexpected dbt artifacts');
 const statuses=new Map(full.results.map(r=>[r.unique_id,r.status]));
 if(![up,down,'test.shop.orders_match_raw','test.shop.raw_valid'].every(id=>['pass','fail'].includes(statuses.get(id))))throw Error('Missing test result');
 const incident={...full,results:full.results.filter(r=>['test.shop.orders_match_raw','test.shop.raw_valid'].includes(r.unique_id))};
 const target=statuses.get(up)==='fail'?up:statuses.get(down)==='fail'?down:null;
 const budgets=[];
 for(const budget of [1,2]){
  let checks=0;
  const result=await investigateBoundaries(manifest,incident,contract,async test=>({test,status:statuses.get(test),runId:'replay-'+(++checks)}),
   {maxChecks:budget,costBudget:budget*2,timeoutMs:2000,stopAfterFirst:true,preconditions:['test.shop.raw_valid']});
  const localized=result.localized[0]??null;
  budgets.push({budget,planner:{localized,checks,correct:localized!==null&&localized===target},
   upstreamFirst:staticPolicy([up,down],budget,statuses,up,down,target),downstreamFirst:staticPolicy([down,up],budget,statuses,up,down,target)});
 }
 rows.push({scenario,invocationId:full.metadata.invocation_id,dbtVersion:full.metadata.dbt_version,
  manifestSha256:createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
  resultsSha256:createHash('sha256').update(JSON.stringify(full)).digest('hex'),
  statuses:{up:statuses.get(up),down:statuses.get(down),incident:statuses.get('test.shop.orders_match_raw'),precondition:statuses.get('test.shop.raw_valid')},target,budgets});
 console.log(scenario+' recorded');
}
const aggregate=[1,2].map(budget=>({budget,policies:Object.fromEntries(['planner','upstreamFirst','downstreamFirst'].map(policy=>{
 const values=rows.map(r=>r.budgets.find(b=>b.budget===budget)[policy]);
 return [policy,{correct:values.filter(v=>v.correct).length,localized:values.filter(v=>v.localized!==null).length,
  checks:values.reduce((n,v)=>n+v.checks,0)}];
}))}));
const source={};
for(const name of ['evaluate-dbt-static-baseline.mjs','dbt-static-policy.mjs','boundary-investigator.mjs','contract-coverage-planner.mjs','dbt-feedback.mjs','run-dbt-lab.mjs','example-boundary-contract.json'])
 source[name]=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
const report={scope:'Actual local dbt Core/SQLite test outcomes on seven authored scenarios. Policies replay the same complete test snapshot with equal check budgets and stop on supported localization. Target is earliest failing declared boundary, not causal ground truth. Correct counts only supported localizations, excluding clean cases. No independent incidents or operator study.',source,rows,aggregate};
if(flags.includes('--save'))await writeFile(new URL('./DBT-STATIC-BASELINE-EVIDENCE.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(aggregate,null,2));
