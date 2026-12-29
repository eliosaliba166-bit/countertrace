import fs from 'node:fs';
import crypto from 'node:crypto';
import {runRelationalContract} from '../relational-contract.mjs';

const freeze=JSON.parse(fs.readFileSync(new URL('./DBT-LITE-FREEZE.json',import.meta.url),'utf8'));
const sha=value=>'sha256:'+crypto.createHash('sha256').update(value).digest('hex');
const ident=/^[A-Za-z_][A-Za-z0-9_]*$/;
export function renderDbtLite(input,{refs={},sources={}}={}){
 let sql=input.replace(/\{#([\s\S]*?)#\}/g,' ');
 const unsupported=[];
 sql=sql.replace(/\{\{([\s\S]*?)\}\}|\{%([\s\S]*?)%\}/g,(whole,expr,tag)=>{
  const body=(expr??tag).trim();
  if(expr && /^config\s*\([\s\S]*\)$/.test(body))return ' ';
  if(expr){
   let match=body.match(/^ref\(\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\1\s*\)$/);
   if(match)return refs[match[2]]??match[2];
   match=body.match(/^source\(\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\1\s*,\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\3\s*\)$/);
   if(match)return sources[`${match[2]}.${match[4]}`]??`${match[2]}.${match[4]}`;
   match=body.match(/^var\(\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\1\s*,\s*(['"])([^'"]*)\3\s*\)$/);
   if(match)return `'${match[4].replaceAll("'","''")}'`;
   unsupported.push(body.match(/^([A-Za-z_][\w.]*)/)?.[1]??body.split(/\s/)[0]);return whole;
  }
  const simpleSet=body.match(/^set\s+([A-Za-z_][\w]*)\s*=\s*(['"])([^'"]*)\2\s*$/);
  if(simpleSet)return ' ';
  unsupported.push(body.match(/^([A-Za-z_][\w]*)/)?.[1]??body.split(/\s/)[0]);return whole;
 });
 sql=sql.replace(/--[^\r\n]*/g,' ').replace(/\/\*[\s\S]*?\*\//g,' ').trim();
 return {sql,supported:unsupported.length===0,unsupported:[...new Set(unsupported)]};
}
const findings=[];
for(const record of freeze.records){
 const source=fs.readFileSync(record.path,'utf8');
 const rendered=renderDbtLite(source);
 const transformations=[...new Set((rendered.sql.match(/\b(select|join|where|group\s+by|sum|count|distinct|case|when|then|else|end|\+|-|\/|\*)\b/gi)??[]).map(x=>x.toLowerCase()))];
 let verdict,reason;
 if(!rendered.supported){verdict='ABSTAINED';reason=`unsupported Jinja: ${rendered.unsupported.join(', ')}`;}
 else {
  try { runRelationalContract({sql:rendered.sql,contract:{expectedSql:rendered.sql},fixtures:{}}); verdict='VERIFIED_WITHIN_BOUNDS';reason='Authored identical-query smoke contract; empty fixture only.'; }
  catch(error){verdict='ABSTAINED';reason=`No authored fixture contract: ${error.message}`;}
 }
 findings.push({...record,renderedSha256:sha(rendered.sql),rendered:rendered.sql,transformations,verdict,reason,mutation:{label:'authored mutation of a real model',created:false,reason:'No model-specific authored fixture contract was available to define an outcome-preserving mutation.'}});
}
const counts={supported:findings.filter(x=>!x.reason?.startsWith('unsupported Jinja')).length,abstained:findings.filter(x=>x.verdict==='ABSTAINED').length,unsupportedJinja:findings.filter(x=>x.reason?.startsWith('unsupported Jinja')).length,mutationsCaught:0,mutationsAuthored:0};
const result={schemaVersion:2,freezeHash:freeze.hash,scope:'Local dbt-lite rendering audit. dbt-utils entries are integration test fixture queries, not production models; jaffle-shop contains no SQL files. No authored fixture contract is inferred.',sourceCounts:freeze.sourceState,counts,models:findings,baselines:{budget:'not comparable: zero authored mutations could be run',countertrace:{caught:0,total:0},boundaryValue:{caught:0,total:0},constantSeeding:{caught:0,total:0},random:{caught:0,total:0},tieOrLoss:'No comparison possible; there were no eligible authored mutations.'},limitations:['No model-specific fixture contracts were present in the selected source trees.','The integration test SQL contains dbt-utils macros and test harness behavior; plain SQL rendering does not make its test oracle a model contract.','The existing jaffle-shop checkout has no SQL files.','No production or adoption claim is made.']};
if(process.argv.includes('--write'))fs.writeFileSync(new URL('./RESULTS-V2.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({models:findings.length,...counts,freezeHash:freeze.hash}));
