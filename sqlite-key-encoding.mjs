// SQLite UTF-8 text/null keys only. Preserve the full encoding before any hash.
export function sqliteKeyExpression(columns){
 if(!Array.isArray(columns)||columns.length<1||columns.length>16||new Set(columns).size!==columns.length||columns.some(c=>typeof c!=='string'||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(c)))throw Error('Expected 1–16 distinct simple column names');
 return columns.map(c=>{
  const q='"'+c+'"';
  return `(case when ${q} is null then 'N;' else 'S' || length(cast(${q} as blob)) || ':' || hex(cast(${q} as blob)) || ';' end)`;
 }).join(' || ');
}
export function encodeTextKey(row){
 if(!Array.isArray(row)||row.length<1||row.length>16||Array.from(row).some(v=>v!==null&&(typeof v!=='string'||!v.isWellFormed())))throw Error('Expected well-formed text or null');
 return row.map(v=>v===null?'N;':(()=>{const b=Buffer.from(v,'utf8');return `S${b.length}:${b.toString('hex').toUpperCase()};`;})()).join('');
}
