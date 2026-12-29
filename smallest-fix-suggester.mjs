import fs from 'node:fs';
import {createRequire} from 'node:module';
import {verify} from './countertrace-api.mjs';
import {verifyRepairHoldout} from './repair-holdout.mjs';
import {auditContract} from './browser/contracts-engine.mjs';
const require=createRequire(import.meta.url),initSqlJs=require('./browser/vendor/sqljs/sql-wasm.js');let wasmPromise;
async function secondEngine(){wasmPromise??=initSqlJs({wasmBinary:fs.readFileSync(new URL('./browser/vendor/sqljs/sql-wasm.wasm',import.meta.url))});return wasmPromise;}
function candidateList({sql,suspect,contract}){const out=[],add=(id,label,text)=>{if(typeof text==='string'&&text.trim()&&text!==sql&&!out.some(x=>x.sql===text))out.push({id,label,sql:text});};
 if(typeof contract?.expected==='string')add('contract-form','replace the suspect branch with the contract expected form',contract.expected);
 if(/\b(sum|count|avg)\s*\(/i.test(sql)&&contract?.nullPath){const wrapped=sql.replace(/\b(sum|count|avg)\s*\(([^()]*)\)/i,(m,fn,arg)=>`coalesce(${fn}(${arg}), ${contract.nullDefault??0})`);add('coalesce-null','COALESCE for the declared NULL path',wrapped);}
 if(/\bjoin\s+[\w."`]+\s+\w+\s+on\b/i.test(sql)&&contract?.joinKey){const re=new RegExp(`\\bjoin\\s+([\\w."\x60]+)\\s+(\\w+)\\s+on`,'i'),m=sql.match(re);if(m){const table=m[1],alias=m[2],key=contract.joinKey;add('deduplicate-join','deduplicate the declared join key',sql.replace(re,`join (select distinct ${key} from ${table}) ${alias} on`));}}
 if(/\//.test(sql)&&contract?.numericCast){const slash=sql.indexOf('/'),left=sql.slice(0,slash).trim(),right=sql.slice(slash+1).trim();add('cast-before-divide','cast the numerator before division',`cast((${left}) as real) / (${right})`);}
 if(/\b(case\s+when)\b/i.test(sql)&&contract?.boundary){add('widen-boundary','widen the localized boundary guard',sql.replace(/\s*>\s*/,' >= '));}
 return out.map((x,index)=>({...x,rank:index+1,suspect:suspect??null}));}
export async function suggestSmallestFix({sql,contract,suspect=null,witness=null,fixtures=null,seed,corpusCase=null}){
 if(!contract?.columns||typeof contract.expected!=='string')return {suggestions:[],miss:{case:corpusCase,reason:'No executable numeric contract with an expected form was supplied.'},scope:'Candidate suggestions require a declared expected contract.'};
 const candidates=candidateList({sql,suspect,contract}),accepted=[];let checks=0,probesUsed=0;
 for(const candidate of candidates){checks++;let native,wasm,holdout;
  try{native=await verify({sql:candidate.sql,contract,budget:16});probesUsed+=native.observations??0;const SQL=await secondEngine();wasm=auditContract(SQL,{...contract,actual:candidate.sql,budget:16,full:contract.columns.length===1&&contract.max-contract.min<=1000});probesUsed+=wasm.observations?.length??wasm.calls??0;}
  catch(error){continue;}
  if(native.verdict!=='VERIFIED_WITHIN_BOUNDS'||wasm.state==='violation')continue;
  if(witness){holdout=await verifyRepairHoldout({sql:candidate.sql,contract,witness,seed});probesUsed+=holdout.probesUsed??holdout.holdoutCount??0;if(holdout.verdict!=='REPAIR_PASSES_HOLDOUT')continue;}
  accepted.push({...candidate,checks:{sqlite:native.verdict,secondEngine:'sqlite-wasm',holdout:holdout?.verdict??'not-run'},signoff:'suggestion: needs human or agent sign-off'});
 }
 return {suggestions:accepted,checkedCandidates:checks,probesUsed,miss:accepted.length?null:{case:corpusCase,reason:candidates.length?'No candidate cleared SQLite, SQLite WASM and the hold-out checks.':'No fixed AST rule had enough contract evidence to suggest a candidate.'},scope:'Deterministic fixed rules only; no LLM. SQLite and SQLite WASM are independent runtimes of SQLite, not distinct SQL dialects.'};
}
export async function evaluateRunnableRealBugSuggestions(records){const runnable=records.filter(x=>x.status==='runnable'),results=[];for(const record of runnable){const result=await suggestSmallestFix({sql:record.buggySql,contract:{},corpusCase:record.id});results.push({id:record.id,passingSuggestions:result.suggestions.length,miss:result.miss?.reason??null});}return {runnableCases:runnable.length,withPassingSuggestion:results.filter(x=>x.passingSuggestions>0).length,results,scope:'Corpus cases are run through the suggester; their stored contracts are prose and do not provide executable local fixtures.'};}
