import { parseExpression } from './expression.mjs';
const SUPPORTED='integer arithmetic, FLOOR, CASE, comparisons, AND, OR, NOT and BETWEEN';
const fail=reason=>({ok:false,error:`unsupported construct: ${reason}; supported forms: ${SUPPORTED}. See the supported-forms list.`});
const name=/^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
export function renderDbtLite(source){
 if(typeof source!=='string'||source.length>20000)return fail('input exceeds the 20,000 character limit');
 if(/\brow_number\s*\(/i.test(source))return fail('window function ROW_NUMBER');
 let rendered=source;const relations=[];
 const macro=/\{\{\s*(ref|source)\s*\(([^{}]*)\)\s*\}\}/gi;
 try{rendered=rendered.replace(macro,(whole,kind,args)=>{
  const values=[...args.matchAll(/(['"])(.*?)\1/g)].map(x=>x[2]);
  if(kind.toLowerCase()==='ref'&&values.length===1&&name.test(values[0])){relations.push({kind:'ref',name:values[0]});return `"${values[0]}"`;}
  if(kind.toLowerCase()==='source'&&values.length===2&&values.every(x=>name.test(x))){relations.push({kind:'source',schema:values[0],name:values[1]});return `"${values[0]}_${values[1]}"`;}
  throw Error('unsupported construct: invalid ref/source arguments');
 });}catch(error){return fail(error.message.replace(/^unsupported construct:\s*/i,''));}
 if(/\{\{|\{%/.test(rendered))return fail('unsupported Jinja construct');
 if(/\b(?:join|union|intersect|except|group\s+by|having|over|partition\s+by)\b/i.test(rendered))return fail('relational construct outside the scalar SQL subset');
 let expression=rendered.trim();
 const fromSelect=expression.match(/^select\s+([\s\S]+?)\s+from\s+[\s\S]+$/i),bareSelect=expression.match(/^select\s+([\s\S]+?)$/i);
 if(fromSelect||bareSelect)expression=(fromSelect??bareSelect)[1].replace(/\s+as\s+[A-Za-z_][A-Za-z0-9_]*\s*$/i,'').trim();
 if(/\b(?:select|insert|update|delete|create|drop|alter|with)\b/i.test(expression)||/[;]|--|\/\*/.test(expression))return fail('SQL statement or comment outside the scalar expression subset');
 if(!expression)return fail('empty expression');
 const identifiers=[...expression.matchAll(/\b[A-Za-z_][A-Za-z0-9_]*\b/g)].map(x=>x[0]);
 const keywords=new Set(['case','when','then','else','end','floor','between','coalesce','round','lower','upper','length','null','and','or','not','true','false']);
 const columns=[...new Set(identifiers.filter(x=>!keywords.has(x.toLowerCase())))];
 if(columns.length<1||columns.length>2||columns.some(x=>!name.test(x)))return fail('expression must use one or two simple input columns');
 const normalized=expression.replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g,t=>{const k=t.toLowerCase();if(keywords.has(k))return k;const index=columns.findIndex(x=>x.toLowerCase()===k);return index>=0?(index?'d':'a'):t;});
 try{parseExpression(normalized);}catch(error){const fn=expression.match(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/);return fail(fn?`function ${fn[1].toUpperCase()}`:`expression (${error.message})`);}
 return {ok:true,rendered,expression,relations,columns,contract:{columns,min:0,max:100,expected:expression},label:'Inferred, review'};
}
