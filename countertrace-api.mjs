import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {auditContract} from './browser/contracts-engine.mjs';
import {compileContract} from './browser/contracts-engine.mjs';
import {compileExpression} from './browser/expression.mjs';
import {ProbeProposer,proposeProbes} from './probe-proposer.mjs';
import {dialectGap} from './browser/dialect-guard.mjs';
import {traceEvents,residualRiskMap} from './wave7.mjs';

class SQLiteStatement{
 constructor(statement){this.statement=statement;this.params=[];this.row=null;}
 bind(params){this.params=params;this.row=null;}
 step(){this.row=this.statement.get(...this.params)??null;return this.row!==null;}
 getAsObject(){return this.row;}
 reset(){this.row=null;}
 free(){this.statement=null;}
}
class SQLiteDatabase{
 constructor(){this.db=new DatabaseSync(':memory:');}
 prepare(sql){return new SQLiteStatement(this.db.prepare(sql));}
 close(){this.db.close();}
}
const runtime={Database:SQLiteDatabase};
export const LIMITS={inputBytes:20000,rows:10001,budget:16,timeoutMs:5000};
export async function sqlRuntime(){return runtime;}
export function makeTrace({state,result,budget,observations,source,contract,started}){
 const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
 const constants=[...String(source).matchAll(/\b\d+\b/g)].map(x=>Number(x[0]));const map=residualRiskMap({columns:contract.columns??['a'],min:contract.min??0,max:contract.max??0,probes:result.observations??[],constants});const probeReasons=(result.observations??[]).map(p=>{const value=Object.values(p.inputs??{})[0],region=map.regions.find(x=>value>=x.min&&value<=x.max)?.id??'unpartitioned',why=value===contract.min||value===contract.max?'Boundary value selected.':constants.includes(value)||constants.includes(value-1)?'SQL constant or adjacent branch boundary selected.':'Evenly spaced domain candidate selected.';return {inputs:p.inputs,region,why};});
 return {version:2,events:traceEvents([{state:'PLAN'},{state:'PROBE',budget,probes:probeReasons},{state:'OBSERVE',observations},{state:'CHALLENGE'}, {state}]),budget:{limit:budget,used:observations},hashes:{source:hash(source),contract:hash(contract),result:hash(result)},elapsedMs:Math.max(0,Date.now()-started)};
}
export async function verify({sql,contract,budget=8,proposer='deterministic',complete,probesOverride,full=false}){
 if(typeof sql!=='string'||Buffer.byteLength(sql)>LIMITS.inputBytes)throw Error('SQL input exceeds 20,000 bytes or is missing');
 if(!contract||typeof contract!=='object'||Array.isArray(contract))throw Error('Contract must be a JSON object');
 if(Buffer.byteLength(JSON.stringify(contract))>LIMITS.inputBytes)throw Error('Contract exceeds 20,000 bytes');
 if(!Number.isInteger(budget)||budget<1||budget>LIMITS.budget)throw Error('Budget must be an integer from 1 to 16');
 if(full&&(!Array.isArray(contract.columns)||contract.columns.length!==1||!Number.isInteger(contract.min)||!Number.isInteger(contract.max)))return {verdict:'ABSTAINED',reason:'resource limit reached: exhaustive scans require one bounded integer column',observations:0,budget,counterexample:null,result:{state:'abstained',observations:[],witness:null},trace:null};
 if(full&&contract.max-contract.min+1>LIMITS.rows-1)return {verdict:'ABSTAINED',reason:'resource limit reached: exhaustive candidate limit is 10,000',observations:0,budget,counterexample:null,result:{state:'abstained',observations:[],witness:null},trace:null};
 const reason=dialectGap(sql,contract.targetDialect??'sqlite');
 if(reason){const started=Date.now(),result={state:'abstained',observations:[],witness:null};const trace=makeTrace({state:'ABSTAINED',result,budget,observations:0,source:sql,contract,started});return {verdict:'ABSTAINED',reason,observations:0,budget,counterexample:null,result,trace};}
 const started=Date.now(),SQL=await sqlRuntime();
 const proposal=proposer==='llm'?await proposeProbes({sql,contract,budget,proposer:ProbeProposer.llm(complete)}):{probes:null,fallback:null};
 const result=auditContract(SQL,{...contract,actual:sql,full,budget,probesOverride:probesOverride??proposal.probes});
 const observations=result.observations?.length??result.calls??0;
 if((!full&&observations>budget)||observations>LIMITS.rows)throw Error('Observation limit exceeded');
 if(Date.now()-started>LIMITS.timeoutMs)throw Error('Audit timed out');
 const state=result.state==='violation'?'COUNTEREXAMPLE_FOUND':result.state==='sampled-match'||result.state==='domain-match'?'VERIFIED_WITHIN_BOUNDS':result.state==='human-review'?'HUMAN_REVIEW':'ABSTAINED';
 const trace=makeTrace({state,result,budget,observations,source:sql,contract,started});
 if(proposal.fallback)trace.events.splice(1,0,{state:'PLAN',fallback:proposal.fallback});
 let counterexample=null;
 if(result.witness){
  const compiled=compileContract({...contract,actual:sql});
  const vals=compiled.columns.length===1?`${result.witness.inputs[compiled.columns[0]]}, 0`:
   `${result.witness.inputs[compiled.columns[0]]}, ${result.witness.inputs[compiled.columns[1]]}`;
  counterexample=`WITH probe(a, d) AS (VALUES (${vals}))\nSELECT (${compileExpression(compiled.actual)}) AS actual, (${compileExpression(compiled.expected)}) AS expected FROM probe;`;
 }
 return {verdict:state,observations,budget,counterexample,result,trace};
}
