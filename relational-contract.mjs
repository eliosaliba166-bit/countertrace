import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const supported=/\b(select|from|where|join|inner|left|on|as|and|or|not|null|is|case|when|then|else|end|sum|count|distinct|coalesce|cast|text|integer|real|group|by|order|asc|desc|limit|in|like|lower|upper|trim|round|ifnull)\b/ig;
const safeName=/^[a-z][a-z0-9_]{0,62}$/i;
function prepareDatabase(fixtures){
 if(!fixtures||typeof fixtures!=='object'||Array.isArray(fixtures)||Object.keys(fixtures).length>20)throw Error('Fixtures must be a bounded table map');
 const db=new DatabaseSync(':memory:');
 try{for(const [table,definition] of Object.entries(fixtures)){
  if(!safeName.test(table)||!definition||!Array.isArray(definition.columns)||!Array.isArray(definition.rows)||definition.rows.length>50000)throw Error(`Invalid fixture table: ${table}`);
  if(!definition.columns.length||definition.columns.length>64||definition.columns.some(c=>!safeName.test(c.name)||!['INTEGER','REAL','TEXT','NUMERIC'].includes(String(c.type??'TEXT').toUpperCase())))throw Error(`Invalid columns for ${table}`);
  const columns=definition.columns.map(c=>`"${c.name}" ${String(c.type??'TEXT').toUpperCase()}`).join(',');db.exec(`CREATE TABLE "${table}" (${columns})`);
  const insert=db.prepare(`INSERT INTO "${table}" VALUES (${definition.columns.map(()=>'?').join(',')})`);
  for(const row of definition.rows){const values=Array.isArray(row)?row:definition.columns.map(c=>row?.[c.name]);if(values.length!==definition.columns.length)throw Error(`Row width mismatch in ${table}`);insert.run(...values);}
 }}catch(error){db.close();throw error;}return db;
}
function query(db,sql){
 if(typeof sql!=='string'||sql.length>20000)throw Error('SQL must be a string up to 20,000 characters');
 if(/;|--|\/\*|\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|replace|transaction)\b/i.test(sql))throw Error('unsupported construct: statement, comment, or mutation');
 if(!/^\s*(select|with)\b/i.test(sql))throw Error('unsupported construct: non-SELECT statement');
 if(/^\s*with\b/i.test(sql))throw Error('unsupported construct: CTE');
 const unsupported=['union','intersect','except','over','window','recursive','exists','json_each','regexp','filter'];for(const token of unsupported)if(new RegExp(`\\b${token}\\b`,'i').test(sql))throw Error(`unsupported construct: ${token.toUpperCase()}`);
 const functions=[...sql.matchAll(/\b([a-z_][a-z0-9_]*)\s*\(/gi)].map(x=>x[1].toLowerCase()),allowed=new Set(['sum','count','avg','min','max','coalesce','ifnull','nullif','cast','lower','upper','trim','round','abs','from','join']);for(const fn of functions)if(!allowed.has(fn))throw Error(`unsupported construct: function ${fn}`);
 const rows=db.prepare(sql).all();if(rows.length>50000)throw Error('Query result exceeds 50,000 rows');return rows;
}
function canonical(rows){return rows.map(row=>Object.fromEntries(Object.keys(row).sort().map(k=>[k,row[k]]))).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));}
export function runRelationalContract({sql,contract,fixtures}){
 if(!contract||typeof contract.expectedSql!=='string')throw Error('Relational contract requires expectedSql');
 const db=prepareDatabase(fixtures);try{
  const actual=canonical(query(db,sql)),expected=canonical(query(db,contract.expectedSql));
  const match=JSON.stringify(actual)===JSON.stringify(expected),verdict=match?'VERIFIED_WITHIN_BOUNDS':'COUNTEREXAMPLE_FOUND';
  const result={verdict,reason:match?'Observed result rows match the declared reference query.':'Observed result rows differ from the declared reference query.',observations:1,actualRows:actual,expectedRows:expected,counterexample:match?null:{actualRows:actual,expectedRows:expected},scope:'One declared finite SQLite fixture; this does not establish behavior on unseen data or other SQL engines.'};
  const certificate={schemaVersion:1,kind:'relational-fixture',sql,contract,fixtures,verdict,actualRows:actual,expectedRows:expected,engine:'node:sqlite',scope:result.scope};certificate.hash=hash(certificate);return {...result,receipt:certificate};
 }finally{db.close();}
}
export function checkRelationalCertificate(certificate){
 if(!certificate||certificate.kind!=='relational-fixture'||typeof certificate.hash!=='string')return {valid:false,reason:'Invalid relational certificate'};
 const copy={...certificate};delete copy.hash;if(hash(copy)!==certificate.hash)return {valid:false,reason:'Certificate hash mismatch'};
 const replay=runRelationalContract(certificate);return {valid:replay.verdict===certificate.verdict&&hash(replay.actualRows)===hash(certificate.actualRows)&&hash(replay.expectedRows)===hash(certificate.expectedRows),verdict:certificate.verdict,hash:certificate.hash};
}
export const relationalSqlScope=['SELECT','INNER/LEFT JOIN','WHERE with three-valued NULL logic','CASE WHEN','SUM','COUNT','COUNT DISTINCT','GROUP BY','ORDER BY','LIMIT','COALESCE/IFNULL','CAST','LOWER/UPPER/TRIM','LIKE'];
