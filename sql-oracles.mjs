import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Local reimplementation of NoREC and TLP ideas. SQL fragments are fixed here.
const predicates=['amount > 0','amount = 0','amount between -10 and 10',
 'amount % 3 = 0',"method = 'card'",'amount is null','amount > 0 and method = \'card\''];
const projection='order_id, amount, method';
function bag(rows){
 const counts=new Map();
 for(const r of rows){const key=JSON.stringify([r.order_id,r.amount,r.method]);counts.set(key,(counts.get(key)??0)+1);}
 return [...counts].sort(([a],[b])=>a.localeCompare(b));
}
export function checkLocalOracles({seed=1,mutation='none'}={}){
 if(!Number.isSafeInteger(seed)||seed<1||seed>1000000||!['none','omit-null','distinct','count-null'].includes(mutation))
  throw Error('Invalid oracle study options');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table payments(order_id integer, amount integer, method text)');
  const insert=db.prepare('insert into payments values(?,?,?)');let s=seed;
  const random=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s;};
  for(let i=0;i<80;i++){
   const id=random()%9,amount=random()%5===0?null:(random()%41)-20,method=random()%3===0?null:random()%2?'card':'cash';
   insert.run(id,amount,method);
  }
  const base=db.prepare('select '+projection+' from payments').all(),rows=[];
  for(const predicate of predicates){
   const selected=db.prepare('select count(*) as n from payments where '+predicate).get().n;
   const reference=db.prepare('select coalesce(sum(case when '+predicate+' then 1 else 0 end),0) as n from payments').get().n;
   const tested=mutation==='count-null'?db.prepare('select count('+predicate+') as n from payments').get().n:selected;
   const parts=['('+predicate+')','not ('+predicate+')'];
   if(mutation!=='omit-null')parts.push('('+predicate+') is null');
   const union=mutation==='distinct'?' union ':' union all ';
   const partitioned=db.prepare(parts.map(p=>'select '+projection+' from payments where '+p).join(union)).all();
   rows.push({predicate,noRec:{selected:tested,reference,match:tested===reference},
    tlp:{baseRows:base.length,partitionRows:partitioned.length,match:JSON.stringify(bag(base))===JSON.stringify(bag(partitioned))}});
  }
  return {seed,mutation,rows};
 }finally{db.close();}
}
export function runOracleStudy(){
 const cases=[];
 for(const seed of [1,17,42,91])for(const mutation of ['none','omit-null','distinct','count-null'])
  cases.push(checkLocalOracles({seed,mutation}));
 const sources={'sql-oracles.mjs':createHash('sha256').update(readFileSync(new URL('sql-oracles.mjs',import.meta.url))).digest('hex')};
 return {scope:'SQLite in-memory oracle consistency on generated nullable duplicate rows. Mutations deliberately alter oracle queries as positive controls. No DBMS bug or production correctness is established.',sources,cases};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=runOracleStudy(),url=new URL('SQL-ORACLE-EVIDENCE.json',import.meta.url);
 if(process.argv.includes('--write'))writeFileSync(url,JSON.stringify(report,null,2)+'\n');
 if(process.argv.includes('--verify')&&JSON.stringify(JSON.parse(readFileSync(url,'utf8')))!==JSON.stringify(report))throw Error('Oracle evidence differs');
 console.log(JSON.stringify(report.cases.map(c=>({seed:c.seed,mutation:c.mutation,
  noRecMismatches:c.rows.filter(r=>!r.noRec.match).length,tlpMismatches:c.rows.filter(r=>!r.tlp.match).length}))));
}
