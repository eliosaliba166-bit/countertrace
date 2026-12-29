import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sqlCases} from './two-column-sql.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=read('SQL-AWARE-PLANS.json'),artifact=JSON.parse(bytes),fingerprint=sha(bytes);
for(const [name,hash] of Object.entries(artifact.sources))if(sha(read(name))!==hash)throw Error('SQL plan source changed: '+name);
export function runSqlAwareScenario(id='rare-pair',budget=8){
 const entry=sqlCases.find(c=>c[0]===id),plan=artifact.plans[id];
 if(!entry||!plan||![4,8,16].includes(budget))throw Error('Invalid scenario');
 const db=new DatabaseSync(':memory:');
 try{
  const stmt=db.prepare('with input(a,d) as (select cast(?1 as integer),cast(?2 as integer)) select '+entry[1]+' as y from input');
  const observations=[];let witness=null;
  for(const [amount,discount] of plan.pairs.slice(0,budget)){
   const actual=stmt.get(amount,discount).y,expected=Math.floor(amount*(10000-discount)/10000);
   observations.push({amount,discount,actual,expected});
   if(actual!==expected){witness=observations.at(-1);break;}
  }
  return {scenario:id,scope:'Fixed local SQL mutation. Suggested pairs were generated from SQL predicates. No causal proof.',
   state:witness?'violation':'sampled-match',recognizedPredicates:plan.recognizedPredicates,
   planSha256:fingerprint,observations,witness};
 }finally{db.close();}
}
