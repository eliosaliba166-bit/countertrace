// Experimental harness. DuckDB CLI execution has not been verified in this workspace.
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parseCsv} from './cohort-audit.mjs';
import {planDeclaredProbes,predictDeclared} from './declared-probe-planner.mjs';
import {declaredJaffleHypotheses} from './jaffle-declared-workflow.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
const sqlBytes=readFileSync(new URL('./vendor/jaffle-shop/models-staging-stg_payments.sql',import.meta.url));
const seedBytes=readFileSync(new URL('./vendor/jaffle-shop/seeds-raw_payments.csv',import.meta.url));
function pinned(bytes,sha){
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==sha)throw Error('Pinned Git blob changed');
}
pinned(sqlBytes,'700cf7f4f657b7c42c679699d0005f97cec52f4b');
export const expressions={identity:'amount / 100',tenfold:'amount / 10.0',hundredth:'amount / 10000.0',
 tenth:'amount / 1000.0',plus100:'amount / 100.0 + 1',minus100:'amount / 100.0 - 1',
 double:'amount * 2 / 100.0',zero:'0',threshold:'case when amount >= 1500 then amount / 100.0 else 0 end',
 gate_1500_2:'case when amount >= 1500 then amount * 2 / 100.0 else amount / 100.0 end',
 unknown_validation:'case when amount = 1777 then 0 else amount / 100.0 end',
 unknown_holdout:'case when amount = 1234 then 0 else amount / 100.0 end',
 unknown_offset:'amount / 100.0 + 0.37'};
export function stageSql(id){
 if(!Object.hasOwn(expressions,id))throw Error('Unknown fixed mutation');
 const sql=sqlBytes.toString('utf8').replace(/\{#-?[\s\S]*?-?#\}/g,'')
  .replace("{{ ref('raw_payments') }}",'raw_payments');
 if(/[{}]/.test(sql)||sql.split('amount / 100').length!==2)throw Error('Unsupported pinned SQL');
 return sql.replace('amount / 100',expressions[id]);
}
export function runDuckdb(executable,sql){
 const p=spawnSync(executable,['-batch','-bail','-json',':memory:','-c',sql],
  {encoding:'utf8',timeout:30000,maxBuffer:16*1024*1024,windowsHide:true});
 if(p.error||p.status!==0)throw Error('DuckDB query failed: '+String(p.error?.message||p.stderr).slice(-700));
 return JSON.parse(p.stdout.trim());
}
const create='create table raw_payments(id bigint, order_id bigint, payment_method varchar, amount bigint);';
export function runDuckdbStudy(executable){
 const probes=[0,1,49,50,99,100,499,500,999,1000,1234,1499,1500,1777,1999,2000,2345,2500,2999,3000];
 const rows=[];
 for(const id of Object.keys(expressions)){
  const data=runDuckdb(executable,create+"insert into raw_payments select i,i,'test',i from range(0,3001) t(i);"+
   'select payment_id as input, cast(round(amount * 100) as bigint) as cents from ('+stageSql(id)+') order by payment_id;');
  if(data.length!==3001||data.some((r,i)=>r.input!==i||!Number.isSafeInteger(r.cents)))throw Error('Unexpected DuckDB domain');
  const spec={domain:[0,3000],budget:3,probes,hypotheses:declaredJaffleHypotheses,
   observations:[{input:0,output:data[0].cents}]};
  const trace=[spec.observations[0]];let plan;
  for(let i=0;i<=3;i++){
   spec.budget=Math.max(1,3-i);plan=planDeclaredProbes(spec);
   if(plan.state!=='probe'||i===3)break;
   const input=plan.next,observation={input,output:data[input].cents};trace.push(observation);spec.observations.push(observation);
  }
  let candidate=plan.state==='candidate'?plan.compatible[0]:null;
  const h=declaredJaffleHypotheses.find(x=>x.id===candidate);
  if(h)for(const input of plan.validationInputs){
   const observation={input,output:data[input].cents};trace.push(observation);
   if(predictDeclared(h,input)!==observation.output){candidate=null;break;}
  }
  const witness=candidate?data.find(r=>predictDeclared(h,r.input)!==r.cents)??null:null;
  rows.push({id,planState:plan.state,candidate,trace,fullDomainCounterexample:witness,
   domainSha256:hash(JSON.stringify(data))});
 }
 const csv=parseCsv(seedBytes.toString('utf8')),header=csv.shift();
 if(header.join(',')!=='id,order_id,payment_method,amount')throw Error('Unexpected seed schema');
 const values=csv.map(([id,order,method,amount])=>{
  if(!/^\d+$/.test(id)||!/^\d+$/.test(order)||!/^\d+$/.test(amount)||!/^[a-z_]+$/.test(method))throw Error('Unexpected seed value');
  return '('+id+','+order+",'"+method+"',"+amount+')';
 }).join(',');
 const seed=runDuckdb(executable,create+'insert into raw_payments values '+values+';'+
  'select payment_id,cast(round(amount * 100) as bigint) as cents from ('+stageSql('identity')+') order by payment_id;');
 const expected=new Map(csv.map(r=>[Number(r[0]),Number(r[3])]));
 const seedMismatches=seed.filter(r=>expected.get(r.payment_id)!==r.cents).length;
 if(seed.length!==expected.size)throw Error('Seed row count mismatch');
 return {scope:'Actual DuckDB CLI execution of pinned Jaffle SQL and fixed mutations. Jinja ref and comments are resolved locally. No dbt-duckdb adapter or production warehouse was run. Domain outputs are cached for replay of probes and exhaustive audits.',
  sqlSha256:hash(sqlBytes),seedSha256:hash(seedBytes),seedRows:seed.length,seedMismatches,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [exe,...flags]=process.argv.slice(2);
 if(!exe||flags.some(f=>f!=='--save'))throw Error('Pass a trusted DuckDB executable and optional --save');
 const report=runDuckdbStudy(exe);
 if(flags.includes('--save'))writeFileSync(new URL('DUCKDB-JAFFLE-STUDY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({seedRows:report.seedRows,seedMismatches:report.seedMismatches,
  rows:report.rows.map(({id,candidate,fullDomainCounterexample})=>({id,candidate,fullDomainCounterexample}))},null,2));
 if(report.seedMismatches)process.exitCode=1;
}


