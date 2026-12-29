import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {staticPolicy} from './dbt-static-policy.mjs';
const file=new URL('./DBT-STATIC-BASELINE-EVIDENCE.json',import.meta.url);
const report=JSON.parse(await readFile(file,'utf8'));
const [up,down]=JSON.parse(await readFile(new URL('./example-boundary-contract.json',import.meta.url),'utf8')).boundaries.map(b=>b.test);
const refresh=process.argv.includes('--refresh');
for(const name of Object.keys(report.source)){
 const digest=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
 if(refresh)report.source[name]=digest;else assert.equal(report.source[name],digest,name);
}
for(const row of report.rows){
 const statuses=new Map([[up,row.statuses.up],[down,row.statuses.down]]);
 for(const b of row.budgets){
  for(const [name,order] of [['upstreamFirst',[up,down]],['downstreamFirst',[down,up]]]){
   const value=staticPolicy(order,b.budget,statuses,up,down,row.target);
   if(refresh)b[name]=value;else assert.deepEqual(b[name],value);
  }
  assert.equal(b.planner.correct,b.planner.localized!==null&&b.planner.localized===row.target);
 }
}
const aggregate=[1,2].map(budget=>({budget,policies:Object.fromEntries(['planner','upstreamFirst','downstreamFirst'].map(policy=>{
 const values=report.rows.map(r=>r.budgets.find(b=>b.budget===budget)[policy]);
 return [policy,{correct:values.filter(v=>v.correct).length,localized:values.filter(v=>v.localized!==null).length,checks:values.reduce((n,v)=>n+v.checks,0)}];
}))}));
if(refresh){
 report.scope='Actual local dbt Core/SQLite test outcomes on seven authored scenarios. Policies replay the same complete test snapshot with equal check budgets and stop on supported localization. Target is earliest failing declared boundary, not causal ground truth. Correct counts only supported localizations, excluding clean cases. No independent incidents or operator study.';
 report.aggregate=aggregate;await writeFile(file,JSON.stringify(report,null,2)+'\n');
}else assert.deepEqual(report.aggregate,aggregate);
console.log(JSON.stringify(aggregate));
