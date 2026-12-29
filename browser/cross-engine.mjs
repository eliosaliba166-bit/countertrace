import {PGlite} from './vendor/pglite/index.js';

const validName=/^[a-z][a-z0-9_]{0,62}$/i;
const types=new Set(['TEXT','INTEGER','REAL','NUMERIC','BOOLEAN']);
function checkSql(sql){
 if(typeof sql!=='string'||sql.length>20000||!/^\s*select\b/i.test(sql)||/[;]|--|\/\*/.test(sql)||/\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|copy|call)\b/i.test(sql))throw Error('unsupported construct: read-only SELECT required');
}
function normalize(rows){return rows.map(row=>Object.fromEntries(Object.keys(row).sort().map(key=>[key,typeof row[key]==='bigint'?row[key].toString():row[key]]))).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));}
function encode(value){return value===null?null:typeof value==='boolean'?(value?1:0):value;}
export async function crossEngineCheck(SQL,{actualSql,expectedSql,fixtures}){
 checkSql(actualSql);checkSql(expectedSql);
 if(!fixtures||typeof fixtures!=='object'||Array.isArray(fixtures)||Object.keys(fixtures).length>20)throw Error('unsupported construct: invalid fixtures');
 const lite=new SQL.Database(),pg=new PGlite();
 try{
  for(const [table,definition] of Object.entries(fixtures)){
   if(!validName.test(table)||!Array.isArray(definition.columns)||!Array.isArray(definition.rows)||definition.rows.length>50000||!definition.columns.length||definition.columns.length>64)throw Error(`unsupported construct: invalid fixture ${table}`);
   const columns=definition.columns.map(column=>{const type=String(column.type??'TEXT').toUpperCase();if(!validName.test(column.name)||!types.has(type))throw Error(`unsupported construct: invalid column in ${table}`);return {name:column.name,type};});
   const schema=columns.map(c=>`"${c.name}" ${c.type}`).join(',');lite.run(`CREATE TABLE "${table}" (${schema})`);await pg.query(`CREATE TABLE "${table}" (${schema})`);
   const sqliteInsert=lite.prepare(`INSERT INTO "${table}" VALUES (${columns.map(()=>'?').join(',')})`);
   try{for(const row of definition.rows){const values=Array.isArray(row)?row:columns.map(c=>row?.[c.name]);if(values.length!==columns.length)throw Error('unsupported construct: fixture row width mismatch');sqliteInsert.run(values.map(encode));const placeholders=values.map((_,i)=>`$${i+1}`).join(',');await pg.query(`INSERT INTO "${table}" VALUES (${placeholders})`,values);}}finally{sqliteInsert.free();}
  }
  const execute=async(db,sql,engine)=>engine==='sqlite'?normalize(db.exec(sql).flatMap(result=>result.values.map(values=>Object.fromEntries(result.columns.map((column,i)=>[column,values[i]]))))):normalize((await db.query(sql)).rows);
  const [sqliteActual,sqliteExpected,postgresActual,postgresExpected]=await Promise.all([execute(lite,actualSql,'sqlite'),execute(lite,expectedSql,'sqlite'),execute(pg,actualSql,'postgres'),execute(pg,expectedSql,'postgres')]);
  const sqliteMatch=JSON.stringify(sqliteActual)===JSON.stringify(sqliteExpected),postgresMatch=JSON.stringify(postgresActual)===JSON.stringify(postgresExpected);
  return {state:sqliteMatch&&postgresMatch?'REPAIR_CHECK_PASSED':'COUNTEREXAMPLE_FOUND',sqlite:{actual:sqliteActual,expected:sqliteExpected,match:sqliteMatch},postgres:{actual:postgresActual,expected:postgresExpected,match:postgresMatch},crossEngineActualsMatch:JSON.stringify(sqliteActual)===JSON.stringify(postgresActual),crossEngineExpectedMatch:JSON.stringify(sqliteExpected)===JSON.stringify(postgresExpected),engines:['SQLite WASM','PostgreSQL WASM (PGlite)'],scope:'One declared finite fixture in two local engines. This is a semantic comparison, not proof over unseen data.'};
 }finally{lite.close();await pg.close();}
}
