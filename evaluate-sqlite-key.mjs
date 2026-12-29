import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {sqliteKeyExpression,encodeTextKey} from './sqlite-key-encoding.mjs';
import {auditSurrogateKeys} from './surrogate-key-audit.mjs';
const values=[null,'','a','a-b','b-c','c','_dbt_utils_surrogate_key_null_','é','😀','\0','N;','S2:'];
const rows=values.flatMap(a=>values.map(b=>[a,b]));
rows.push(...rows.filter((_,i)=>i%7===0));
const db=new DatabaseSync(':memory:');
let result;
try{
 db.exec('create table t(a text,b text)');
 const insert=db.prepare('insert into t values (?,?)');
 for(const row of rows)insert.run(...row);
 const sql=sqliteKeyExpression(['a','b']);
 const encoded=db.prepare(`select a,b,${sql} encoded from t`).all();
 if(encoded.some(r=>r.encoded!==encodeTextKey([r.a,r.b])))throw Error('SQLite/UTF-8 parity failure');
 const distinct=db.prepare(`select count(distinct ${sql}) n from t`).get().n;
 const tuples=new Set(rows.map(r=>JSON.stringify(r))).size;
 if(distinct!==tuples)throw Error('Encoding collapsed distinct tuples');
 result={scope:'Synthetic SQLite TEXT/null pairs only. No dbt adapter or production data executed.',rows:rows.length,distinctTuples:tuples,distinctSqliteEncodings:distinct,
  baseline:[false,true].map(nullAsEmpty=>({nullAsEmpty,collisionGroups:auditSurrogateKeys(rows,{nullAsEmpty}).collisionGroups})),
  encodingCollisionGroupsObserved:tuples-distinct,sqlExpression:sql};
}finally{db.close();}
const names=['sqlite-key-encoding.mjs','render-sqlite-key.mjs','sqlite-key-encoding-test.mjs','evaluate-sqlite-key.mjs','surrogate-key-audit.mjs'];
result.sourceHashes=Object.fromEntries(await Promise.all(names.map(async n=>[n,createHash('sha256').update(await readFile(new URL(n,import.meta.url))).digest('hex')])));
const path=new URL('SQLITE-KEY-EVIDENCE.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(path,JSON.stringify(result,null,2)+'\n');
else if(JSON.stringify(JSON.parse(await readFile(path)))!==JSON.stringify(result))throw Error('SQLite key evidence mismatch');
console.log(JSON.stringify(result));
