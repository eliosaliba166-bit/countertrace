import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {jaffleCases,declaredJaffleHypotheses,runDeclaredJaffleStep} from './jaffle-declared-workflow.mjs';
const rows=jaffleCases.map(id=>{
 const before=runDeclaredJaffleStep(id,6,false),after=runDeclaredJaffleStep(id,6,true),
  audited=runDeclaredJaffleStep(id,6,false,true);
 return {id,declared:declaredJaffleHypotheses.some(h=>h.id===id),
  before:{state:before.state,candidate:before.candidate??null,trace:before.trace},
  after:{state:after.state,candidate:after.candidate??null,challenge:after.challenge??null,trace:after.trace},
  audited:{state:audited.state,candidate:audited.candidate??null,audit:audited.audit??null}};
});
const report={scope:'Fixed mutations of pinned Jaffle payment staging SQL executed in local SQLite. Outputs are rounded to cents. No production incidents or independent user outcomes.',
 metrics:{cases:rows.length,declared:rows.filter(r=>r.declared).length,
  declaredCorrect:rows.filter(r=>r.declared&&r.after.candidate===r.id).length,
  unknownAcceptedBefore:rows.filter(r=>!r.declared&&r.before.state==='candidate').map(r=>r.id),
  unknownAcceptedAfter:rows.filter(r=>!r.declared&&r.after.state==='candidate').map(r=>r.id),
  unknownAcceptedAfterAudit:rows.filter(r=>!r.declared&&r.audited.state==='candidate').map(r=>r.id),
  auditInputsCompared:rows.reduce((sum,r)=>sum+(r.audited.audit?.checked??0),0),
  auditSqlStatements:rows.reduce((sum,r)=>sum+(r.audited.audit?.sqlStatements??0),0),
  auditInputsQueried:rows.reduce((sum,r)=>sum+(r.audited.audit?.queriedInputs??0),0)},
 rows,dependencies:{}};
for(const name of ['evaluate-jaffle-declared-workflow.mjs','jaffle-declared-workflow.mjs','jaffle-active-sql.mjs',
 'declared-probe-planner.mjs','vendor/jaffle-shop/models-staging-stg_payments.sql'])
 report.dependencies[name]=createHash('sha256').update(await readFile(new URL(name,import.meta.url))).digest('hex');
const url=new URL('./JAFFLE-DECLARED-WORKFLOW.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(url,JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(await readFile(url,'utf8')))!==JSON.stringify(report))
 throw Error('SQL workflow receipt differs');
console.log(JSON.stringify(report.metrics));

