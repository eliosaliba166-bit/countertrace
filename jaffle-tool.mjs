import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export const jaffleTools=['jaffle upstream','jaffle scale mutation','jaffle rounding mutation'];
export async function openJaffleTool(tool){
 if(!jaffleTools.includes(tool))throw Error('Unknown Jaffle tool');
 const bytes=await readFile(new URL('./vendor/jaffle-shop/models-staging-stg_payments.sql',import.meta.url));
 const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 if(blob!=='700cf7f4f657b7c42c679699d0005f97cec52f4b')throw Error('Upstream SQL hash mismatch');
 const ref="{{ ref('raw_payments') }}",source=bytes.toString('utf8');
 if(source.split(ref).length!==2)throw Error('Unexpected SQL reference');
 let sql=source.replace(/\{#[-\s]*[\s\S]*?#\}/g,'').replace(ref,'raw_payments');
 if(/[{}]/.test(sql)||sql.split('amount / 100').length!==2)throw Error('Unexpected upstream SQL');
 if(tool==='jaffle scale mutation')sql=sql.replace('amount / 100','amount / 10');
 if(tool==='jaffle rounding mutation')sql=sql.replace('amount / 100','round(amount / 100, 0)');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table raw_payments(id integer, order_id integer, payment_method text, amount real)');
  const put=db.prepare("insert into raw_payments values(1,1,'test',?)"),query=db.prepare(sql);
  return {observe:x=>{db.exec('delete from raw_payments');put.run(x);return query.get().amount;},close:()=>db.close()};
 }catch(error){db.close();throw error;}
}
