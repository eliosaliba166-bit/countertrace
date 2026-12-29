import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {planDeclaredProbes} from './declared-probe-planner.mjs';
const example=JSON.parse(await readFile(new URL('./example-declared-probes.json',import.meta.url),'utf8'));
const expressions={
 identity:'x',scale_tenth:'round(x / 10.0)',rounded_dollar:'min(round(x / 100.0),10)',
 offset:'x+100',threshold:'case when x >= 500 then x else 0 end',
 unknown_offset:'x+137',unknown_hidden:'case when x=1234 then 0 else x end'
};
const db=new DatabaseSync(':memory:'),rows=[];
try{
 for(const [id,expression] of Object.entries(expressions)){
  const query=db.prepare('select '+expression+' as y from (select ? as x)');
  const observe=x=>query.get(x).y;
  const spec=structuredClone(example);spec.observations=[{input:0,output:observe(0)}];
  let result=planDeclaredProbes(spec);const trace=[];
  for(let i=0;i<spec.budget&&result.state==='probe';i++){
   const input=result.next,output=observe(input);trace.push({input,output});
   spec.observations.push({input,output});result=planDeclaredProbes(spec);
  }
  const validations=[];
  if(result.state==='candidate')for(const input of result.validationInputs){
   const output=observe(input);validations.push({input,output});
   spec.observations.push({input,output});
  }
  const after=planDeclaredProbes(spec);
  const matched=after.state==='candidate'?example.hypotheses.find(h=>h.id===after.compatible[0]):null;
  const witnessSpec=matched?structuredClone(spec):null;
  if(witnessSpec&&!witnessSpec.observations.some(o=>o.input===1234))
   witnessSpec.observations.push({input:1234,output:observe(1234)});
  rows.push({id,declared:example.hypotheses.some(h=>h.id===id),selection:result.state,
   candidate:result.state==='candidate'?result.compatible[0]:null,
   afterValidation:after.state,trace,validations,
   hiddenWitness:{input:1234,output:observe(1234),stateAfterWitness:witnessSpec?planDeclaredProbes(witnessSpec).state:null}});
 }
}finally{db.close();}
const report={scope:'Seven locally authored SQLite expressions. The hidden-fault case differs at one unprobed input. This is a controlled study, not independent accuracy evidence.',
 declared:rows.filter(r=>r.declared).length,rows,dependencies:{}};
for(const file of ['evaluate-declared-probes.mjs','declared-probe-planner.mjs','example-declared-probes.json'])
 report.dependencies[file]=createHash('sha256').update(await readFile(new URL(file,import.meta.url))).digest('hex');
const url=new URL('./DECLARED-PROBE-EVIDENCE.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(url,JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(await readFile(url,'utf8')))!==JSON.stringify(report))
 throw Error('Declared probe receipt differs');
console.log(JSON.stringify(rows.map(({id,selection,candidate,afterValidation})=>({id,selection,candidate,afterValidation}))));
