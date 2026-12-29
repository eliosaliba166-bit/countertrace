import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {auditSurrogateKeys} from './surrogate-key-audit.mjs';
const db=new DatabaseSync(':memory:');
const sentinel='_dbt_utils_surrogate_key_null_';
const values=[null,'',sentinel,'a','b','a-b','b-c','c','é','a-','-b'];
const rows=values.flatMap(a=>values.map(b=>[a,b]));
// Repeat a subset to exercise duplicate tuples independently of collisions.
rows.push(...rows.filter((_,i)=>i%7===0));
const checks=[];
try{
 db.exec('create table keys(a text,b text)');
 const insert=db.prepare('insert into keys values(?,?)');
 for(const row of rows)insert.run(...row);
 for(const nullAsEmpty of [false,true]){
  const replacement=nullAsEmpty?'':sentinel;
  const query=db.prepare(`select count(*) n from (
   select coalesce(a,?)||'-'||coalesce(b,?) p from keys
   group by p having count(distinct json_array(a,b))>1)`);
  const sqlCollisions=query.get(replacement,replacement).n;
  const duplicates=db.prepare('select count(*) n from (select a,b from keys group by a,b having count(*)>1)').get().n;
  const audit=auditSurrogateKeys(rows,{nullAsEmpty});
  if(audit.collisionGroups!==sqlCollisions||audit.duplicateTupleGroups!==duplicates)throw Error('SQLite parity mismatch');
  checks.push({nullAsEmpty,sqlCollisions,duplicateTupleGroups:duplicates});
 }
}finally{db.close();}
const hash=b=>createHash('sha256').update(b).digest('hex');
const sourceHashes=Object.fromEntries(await Promise.all(['surrogate-key-audit.mjs','evaluate-surrogate-key.mjs']
 .map(async n=>[n,hash(await readFile(new URL(n,import.meta.url)))])));
const result={scope:'Synthetic string/null pairs compared with SQLite concatenation. No dbt adapter or production data executed.',
 rows:rows.length,checks,sourceHashes};
const path=new URL('SURROGATE-KEY-EVIDENCE.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(path,JSON.stringify(result,null,2)+'\n');
else if(JSON.stringify(JSON.parse(await readFile(path)))!==JSON.stringify(result))throw Error('Surrogate evidence mismatch');
console.log(JSON.stringify({rows:rows.length,checks}));
