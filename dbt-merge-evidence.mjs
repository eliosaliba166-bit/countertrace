import {createHash} from 'node:crypto';
import {reviewIncrementalEvidence} from './incremental-review.mjs';

// Recognize a deliberately narrow compiled MERGE grammar. Never execute SQL.
// Unknown syntax, predicates and assignments fail closed.
export function inspectMergeShape(sql){
 if(typeof sql!=='string'||sql.length>100000||!sql.isWellFormed())throw Error('Invalid SQL text');
 const tokens=[];let pos=0;
 // dbt often prepends one query comment. Reject nested comment syntax.
 const prefix=/^\s*\/\*([\s\S]*?)\*\//.exec(sql);
 if(prefix){
  if(prefix[1].includes('/*'))throw Error('Nested SQL comments are unsupported');
  let metadata;try{metadata=JSON.parse(prefix[1]);}catch{throw Error('Unsupported leading SQL comment');}
  if(!metadata||metadata.app!=='dbt')throw Error('Unsupported leading SQL comment');
  pos=prefix[0].length;
 }
 const lexer=/\s+|"(?:[a-z_][a-z0-9_]*)"|`(?:[a-z_][a-z0-9_]*)`|[a-z_][a-z0-9_]*|[().,=;]/giy;
 while(pos<sql.length){
  lexer.lastIndex=pos;const m=lexer.exec(sql);
  if(!m)throw Error('Unsupported SQL syntax at offset '+pos);
  pos=lexer.lastIndex;if(!/^\s+$/.test(m[0])){
   const raw=m[0],quoted=raw[0]==='"'||raw[0]==='`';
   if(quoted&&raw.slice(1,-1)!==raw.slice(1,-1).toLowerCase())throw Error('Mixed-case quoted identifiers are unsupported');
   tokens.push((quoted?raw.slice(1,-1):raw).toLowerCase());
  }
 }
 let i=0;
 const take=t=>{if(tokens[i]!==t)throw Error('Unsupported MERGE form near token '+i);i++;};
 const ident=()=>{const t=tokens[i++];if(!t||! /^[a-z_][a-z0-9_]*$/.test(t))throw Error('Expected identifier');return t;};
 const relation=()=>{let name=ident();while(tokens[i]==='.'){i++;name+='.'+ident();}return name;};
 const ref=()=>{const alias=ident();take('.');return {alias,column:ident()};};
 take('merge');take('into');const target=relation();take('as');take('dbt_internal_dest');
 take('using');const source=relation();take('as');take('dbt_internal_source');take('on');
 const keys=[];
 for(let n=0;n<2;n++){
  if(n)take('and');
  const paren=tokens[i]==='(';if(paren)i++;
  const a=ref();take('=');const b=ref();if(paren)take(')');
  const aliases=new Set([a.alias,b.alias]);
  if(!aliases.has('dbt_internal_source')||!aliases.has('dbt_internal_dest')||
   a.column!==b.column||!['kind','name'].includes(a.column)||keys.includes(a.column))
   throw Error('Unsupported key predicate');
  keys.push(a.column);
 }
 take('when');take('matched');take('then');take('update');take('set');
 const updated=[];
 do{
  if(updated.length)take(',');
  const column=ident();take('=');const value=ref();
  if(!['kind','name','count'].includes(column)||updated.includes(column)||
   value.alias!=='dbt_internal_source'||value.column!==column)throw Error('Unsupported update assignment');
  updated.push(column);
 }while(tokens[i]===',');
 if(!updated.includes('count'))throw Error('Count replacement is required');
 take('when');take('not');take('matched');take('then');take('insert');take('(');
 const inserted=[ident()];while(tokens[i]===','){i++;inserted.push(ident());}take(')');
 if(inserted.length!==3||new Set(inserted).size!==3||!['kind','name','count'].every(k=>inserted.includes(k)))
  throw Error('Unsupported inserted columns');
 take('values');take('(');
 const values=[];
 for(let n=0;n<3;n++){
  if(n)take(',');
  let v=ident();
  if(tokens[i]==='.'){i++;if(v!=='dbt_internal_source')throw Error('Unsupported value alias');v=ident();}
  values.push(v);
 }
 take(')');if(tokens[i]===';')i++;
 if(i!==tokens.length||values.some((v,j)=>v!==inserted[j]))throw Error('Unsupported trailing SQL or value mapping');
 return {target,source,keys,behavior:'sql-equals-replace'};
}

export function reviewCompiledMerge(sql,episodes){
 const evidence=reviewIncrementalEvidence(episodes);
 const sha256=createHash('sha256').update(sql,'utf8').digest('hex');
 const scope='Static recognition of supplied SQL only. Verify that it is the effective compiled statement for the same run and configuration. No SQL is executed.';
 let shape;
 try{shape=inspectMergeShape(sql);}catch(e){return {state:'abstain',reason:e.message,sha256,
  observedCandidates:evidence.compatible,compatible:evidence.compatible,scope};}
 const compatible=evidence.compatible.filter(m=>m===shape.behavior);
 return {state:compatible.length?'review':'conflict',reason:compatible.length?
  'Supplied SQL and observations agree within the declared model.':'Supplied SQL conflicts with the observed candidate set.',
  sha256,shape,observedCandidates:evidence.compatible,compatible,scope};
}
