import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {productCases} from './product-lab-cases.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=read('PRODUCT-LAB-PLANS.json'),artifact=JSON.parse(bytes);
for(const [n,h] of Object.entries(artifact.sources))if(sha(read(n))!==h)throw Error('Changed product plan source '+n);
const squareBytes=read('SQUARE-EXTENSION-PLANS.json'),square=JSON.parse(squareBytes);
for(const [n,h] of Object.entries(square.sources))if(sha(read(n))!==h)throw Error('Changed square plan source '+n);
export function runProductLab(id='discount',budget=8){
 const entry=productCases.find(c=>c[0]===id);
 if(!entry||![4,8,16].includes(budget))throw Error('Invalid product lab scenario');
 const db=new DatabaseSync(':memory:');
 try{
  const stmt=db.prepare('with input(a,d) as (select cast(?1 as integer),cast(?2 as integer)) select '+entry[1]+' as y from input');
  function run(pairs){
   const observations=[];let witness=null;
   for(const [a,d] of pairs.slice(0,budget)){
    const actual=stmt.get(a,d).y,expected=Math.floor(a*(10000-d)/10000);
    observations.push({a,d,actual,expected});
    if(actual!==expected){witness=observations.at(-1);break;}
   }
   return {observations,witness};
  }
  return {id,budget,sql:entry[1],v2:run(artifact.plans[id].v2),v4:run(artifact.plans[id].v4),
   v5:run(square.plans[id]),planSha256:sha(bytes),squarePlanSha256:sha(squareBytes)};
 }finally{db.close();}
}
