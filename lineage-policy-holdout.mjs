import {fixture,fixed} from './generated-lineage-challenge.mjs';
import {investigateBoundaries} from './boundary-investigator.mjs';
import {investigateBoundaries as experimental} from './boundary-investigator-experimental.mjs';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';

// New seeds, same synthetic generator. This is not an independent dataset.
const rows=[];
for(let seed=28001;seed<=28120;seed++){
 const f=fixture(seed);
 try{
  const outcomes={};
  for(const strategy of ['priority','max-checks']){
   const run=strategy==='max-checks'?experimental:investigateBoundaries;
   const r=await run(f.manifest,f.results,f.contract,f.observe,
    {maxChecks:3,costBudget:5,stopAfterFirst:true,strategy});
   const indices=r.localized.map(id=>f.contract.boundaries.findIndex(b=>b.test===id));
   outcomes[strategy]={hit:indices.length>0,invalid:indices.filter(i=>i<0||!f.truth[i]).length,
    checks:r.observations.length,cost:r.spent};
  }
  const b=fixed(f,3,5);
  rows.push({seed,faulty:f.truth.some(Boolean),...outcomes,fixed:{hit:b.found,checks:b.checks,cost:b.spent}});
 }finally{f.close();}
}
const faulty=rows.filter(r=>r.faulty);
const policies=['priority','max-checks','fixed'];
const metrics=Object.fromEntries(policies.map(p=>[p,{
 hits:faulty.filter(r=>r[p].hit).length,
 checks:rows.reduce((s,r)=>s+r[p].checks,0),cost:rows.reduce((s,r)=>s+r[p].cost,0),
 invalid:rows.reduce((s,r)=>s+(r[p].invalid??0),0),
 budgetViolations:rows.filter(r=>r[p].checks>3||r[p].cost>5).length
}]));
const paired={maxChecksOnly:faulty.filter(r=>r['max-checks'].hit&&!r.priority.hit).length,
 priorityOnly:faulty.filter(r=>r.priority.hit&&!r['max-checks'].hit).length};
const report={scope:'Fresh seeds of the same synthetic SQLite tree generator. Uniform fault assumption for max-checks; no independent or production evidence.',
 design:{seeds:'28001–28120 inclusive',maxChecks:3,costBudget:5,stopAfterFirst:true},
 cases:rows.length,faulty:faulty.length,clean:rows.length-faulty.length,metrics,paired,rows,dependencies:{}};
for(const file of ['lineage-policy-holdout.mjs','generated-lineage-challenge.mjs','boundary-investigator.mjs','boundary-investigator-experimental.mjs',
 'contract-coverage-planner.mjs','dbt-feedback.mjs'])
 report.dependencies[file]=createHash('sha256').update(await readFile(new URL(file,import.meta.url))).digest('hex');
const receipt=new URL('./LINEAGE-POLICY-HOLDOUT.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(receipt,JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(await readFile(receipt,'utf8')))!==JSON.stringify(report))
 throw Error('Holdout receipt differs');
console.log(JSON.stringify({cases:rows.length,faulty:faulty.length,metrics,paired}));
if(Object.values(metrics).some(m=>m.invalid||m.budgetViolations))process.exitCode=1;
