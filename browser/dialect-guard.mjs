const targets=new Set(['postgres','snowflake','bigquery','duckdb']);
export function dialectGap(sql,target='sqlite'){
 const d=String(target).toLowerCase();if(d==='sqlite'||d==='sqlite-wasm')return null;if(!targets.has(d))throw Error('Dialect must be sqlite, postgres, snowflake, bigquery, or duckdb');
 const rules=[
  [/\b(?:try_)?cast\s*\([^)]*\bas\s+(?:int|integer|numeric|number|float|decimal)\b|::\s*(?:int|integer|numeric|number|float|decimal)\b/i,'string-to-number cast'],
  [/\bnulls\s+(?:first|last)\b|\border\s+by\b[^;]*\bnull\b/i,'NULL ordering'],
  [/\b(?:date|datetime|timestamp|dateadd|datediff|date_trunc|strftime|extract|current_date|current_timestamp)\s*\(?/i,'date function'],
  [/\bround\s*\(/i,'half-way rounding'],
  [/\b(?:lower|upper|length|substr|substring|trim|ltrim|rtrim)\s*\(/i,'string-function coercion'],
  [/\bcoalesce\s*\(/i,'COALESCE type resolution'],
  [/'[^']*'[\s\S]*[-+*/]|[-+*/][\s\S]*'[^']*'/i,'mixed-type comparison or arithmetic'],
  [/(?:<=|>=|<>|!=|=|<|>)/,'comparison result typing'],
  [/\b(?:null\s*[-+*/]|[-+*/]\s*null)\b/i,'NULL arithmetic typing'],
  [/\//,'integer division']
 ];
 for(const [pattern,name] of rules)if(pattern.test(sql))return `dialect gap: ${name} (${d} target; SQLite-only evidence)`;
 return null;
}
