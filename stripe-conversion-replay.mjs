// Synthetic reconstruction of the double-conversion mechanism described in
// Fivetran's dbt_stripe v1.6.0 release notes. No upstream dbt code is executed.
import {DatabaseSync} from 'node:sqlite';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {auditLineage} from './lineage.mjs';

export function replayStripeConversion(convertValues){
 if(typeof convertValues!=='boolean')throw Error('Expected a conversion flag');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table payments(id text primary key,cents integer not null)');
  const insert=db.prepare('insert into payments values(?,?)');
  const amounts=[-12345,-100,0,1,99,100,4995,12000,987654];
  for(const [i,cents] of amounts.entries())insert.run(String(i+1),cents);
  const rows=db.prepare(`select id,cents,
   case when ? then cents/100.0 else cents end as staging,
   case when ? then (cents/100.0)/100.0 else cents end as metric
   from payments order by cast(id as integer)`).all(Number(convertValues),Number(convertValues));
  const scale=convertValues ? 0.01 : 1;
  const spec={stages:[
   {name:'Staging conversion',scale,offset:0,rows:rows.map(r=>({id:r.id,input:r.cents,output:r.staging}))},
   {name:'Metric calculation',scale:1,offset:0,rows:rows.map(r=>({id:r.id,input:r.staging,output:r.metric}))}
  ]};
  const audit=auditLineage(spec);
  const sql=db.prepare(`select count(*) n from payments where
   abs((case when ? then (cents/100.0)/100.0 else cents end) -
       (case when ? then cents/100.0 else cents end)) > 0.000001`).get(Number(convertValues),Number(convertValues));
  return {convertValues,rows:rows.length,firstObservedDivergence:audit.firstObservedDivergence,
   stageViolations:audit.stages.map(s=>s.counts.localViolations),finalViolations:audit.final.violations,
   sqlBaselineViolations:sql.n,witnesses:audit.stages[1].witnesses.slice(0,3)};
 }finally{db.close();}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const result={scope:'Synthetic USD double-conversion replay inspired by dbt_stripe v1.6.0. No dbt or upstream model execution.',
  source:'https://github.com/fivetran/dbt_stripe/blob/main/CHANGELOG.md',
  cases:[false,true].map(replayStripeConversion)};
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--save'))await writeFile(new URL('./STRIPE-CONVERSION-REPLAY.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
}
