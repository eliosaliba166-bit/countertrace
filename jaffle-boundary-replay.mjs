import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parseCsv} from './cohort-audit.mjs';
import {reviewPaymentBoundary} from './payment-boundary.mjs';

const blobs={
 'LICENSE':'8dada3edaf50dbc082c9a125058f25def75e625a',
 'models-staging-stg_payments.sql':'700cf7f4f657b7c42c679699d0005f97cec52f4b',
 'seeds-raw_payments.csv':'a587baab5955d158a8892e0f79c3ace43d372828'
};
export function replayJaffleBoundary(){
 const contents={};
 for(const [name,sha] of Object.entries(blobs)){
  const bytes=readFileSync(new URL('./vendor/jaffle-shop/'+name,import.meta.url));
  const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(hash!==sha)throw Error('Pinned upstream blob mismatch: '+name);
  contents[name]=bytes.toString('utf8');
 }
 const ref="{{ ref('raw_payments') }}";
 const raw=contents['models-staging-stg_payments.sql'];
 if(raw.split(ref).length!==2)throw Error('Unexpected upstream reference');
 const sql=raw.replace(/\{#-?[\s\S]*?-?#\}/g,'').replace(ref,'raw_payments');
 if(/[{}]/.test(sql)||sql.split('amount / 100').length!==2)throw Error('Unsupported upstream SQL');
 const csv=parseCsv(contents['seeds-raw_payments.csv']);
 if(JSON.stringify(csv.shift())!==JSON.stringify(['id','order_id','payment_method','amount']))
  throw Error('Unexpected upstream seed schema');
 const rows=csv.map(([id,order,method,amount])=>{
  if(![id,order,amount].every(x=>Number.isSafeInteger(Number(x))))throw Error('Invalid seed');
  return {id:String(id),order:Number(order),method,cents:Number(amount)};
 });
 if(!rows.length||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid seed identities');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table raw_payments(id integer primary key,order_id integer,payment_method text,amount real)');
  const insert=db.prepare('insert into raw_payments values(?,?,?,?)');
  const snap=rows=>({asOf:'pinned-seed-replay',rows:rows.map(r=>({id:r.id,cents:r.cents}))});
  const cases={};
  for(const name of ['clean','source','transform','both','compensating']){
   const source=rows.map(r=>({...r}));
   if(name==='source'||name==='both')source[0].cents+=100;
   if(name==='compensating')source[0].cents*=10;
   const query=name==='compensating'?sql.replace('amount / 100',
    'case when id = '+Number(source[0].id)+' then amount / 1000 else amount / 100 end'):
    ['transform','both'].includes(name)?sql.replace('amount / 100','amount / 10'):sql;
   db.exec('delete from raw_payments');
   for(const r of source)insert.run(Number(r.id),r.order,r.method,r.cents);
   const output=db.prepare(query).all().map(r=>{
    const cents=Math.round(r.amount*100);
    if(!Number.isSafeInteger(cents)||Math.abs(r.amount*100-cents)>1e-7)
     throw Error('Output cannot be represented as integer cents');
    return {id:String(r.payment_id),cents};
   });
   const packet={contract:'one-to-one-cents',reference:snap(rows),source:snap(source),
    output:{asOf:'pinned-seed-replay',rows:output}};
   const review=reviewPaymentBoundary(packet);
   const final=reviewPaymentBoundary({...packet,source:packet.reference}).counts.transform;
   cases[name]={finding:review.finding,sourceDifferences:review.counts.source,
    transformDifferences:review.counts.transform,finalDifferences:final};
  }
  return {source:'https://github.com/dbt-labs/jaffle_shop_duckdb',blobs,seedRows:rows.length,
   scope:'Pinned upstream SQL executed in SQLite with REAL amounts and a resolved Jinja reference. Faults are local mutations. The pinned seed is a reference for this replay only. No dbt or DuckDB execution.',
   cases};
 }finally{db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=replayJaffleBoundary();
 if(process.argv.includes('--write'))writeFileSync(new URL('./JAFFLE-BOUNDARY-REPLAY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}
