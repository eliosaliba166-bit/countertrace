import {parseExpression,compileExpression} from './expression.mjs';
import {planProbes} from './branch-planner.mjs';
const reserved=new Set(['case','when','then','else','end','floor','between','and','or','not']);
export function compileContract(config){
 if(!config||!Array.isArray(config.columns)||![1,2].includes(config.columns.length))throw Error('Choose one or two columns');
 const columns=config.columns.map(x=>String(x).trim().toLowerCase());
 if(columns.some(x=>!(/^[a-z][a-z0-9_]{0,31}$/.test(x))||reserved.has(x))||new Set(columns).size!==columns.length)
  throw Error('Use distinct numeric column names without SQL keywords');
 const min=config.min,max=config.max;
 if(!Number.isInteger(min)||!Number.isInteger(max)||min<0||max>10000||min>max)throw Error('Domain must be within 0–10000');
 const names=new Map(columns.map((c,i)=>[c,i?'d':'a']));
 function parse(source){
  if(typeof source!=='string'||source.length>20000)throw Error('Expression too large');
  const normalized=source.replace(/\b[a-zA-Z_][a-zA-Z_0-9]*\b/g,t=>{
   const k=t.toLowerCase();if(names.has(k))return names.get(k);
   if(reserved.has(k))return k;
   throw Error('Unknown column or function '+k);
  });
  return parseExpression(normalized);
 }
 const actual=parse(config.actual),expected=parse(config.expected);
 // A single-column contract must not refer to the unbound second input.
 function check(n){
  if(n.kind==='column'&&n.name==='d'&&columns.length===1)throw Error('Second column is unavailable');
  for(const v of Object.values(n)){
   if(Array.isArray(v))for(const item of v.flat(Infinity)){if(item&&typeof item==='object')check(item);}
   else if(v&&typeof v==='object')check(v);
  }
 }
 check(actual);check(expected);
 return {columns,min,max,actual,expected};
}
export function auditContract(SQL,config){
 const c=compileContract(config),full=config.full===true;
 if(full&&c.columns.length!==1)throw Error('Full scan requires one column');
 const budget=config.budget??8;
 if(!Number.isInteger(budget)||budget<1||budget>16)throw Error('Invalid budget');
 const sql='select ('+compileExpression(c.actual)+') as actual, ('+
  compileExpression(c.expected)+') as expected from (select ? as a, ? as d)';
 const db=new SQL.Database();
 try{
  const stmt=db.prepare(sql);let calls=0,witness=null;const observations=[];
  function observe(a,d){
   stmt.bind([a,d]);if(!stmt.step())throw Error('No result');
   const row=stmt.getAsObject();stmt.reset();calls++;
   if(!Number.isSafeInteger(row.actual)||!Number.isSafeInteger(row.expected))throw Error('Contract must return safe integers');
   const item={inputs:Object.fromEntries(c.columns.map((k,i)=>[k,i?d:a])),actual:row.actual,expected:row.expected};observations.push(item);
   if(row.actual!==row.expected){witness={inputs:item.inputs,
    actual:row.actual,expected:row.expected};return true;}
   return false;
  }
  try{
   if(full){for(let a=c.min;a<=c.max;a++)if(observe(a,0))break;}
   else if(Array.isArray(config.probesOverride)){
    for(const [a,d] of config.probesOverride.slice(0,budget))if(observe(a,d))break;
   }else if(c.columns.length===1){
    const points=[c.min,c.max,Math.floor((c.min+c.max)/2)];
    for(let a=c.min;a<=c.max&&points.length<budget;a+=Math.max(1,Math.floor((c.max-c.min)/budget)))points.push(a);
    for(const a of [...new Set(points)].slice(0,budget))if(observe(a,0))break;
   }else{
    const probes=planProbes(c.actual,16);
    const clamp=x=>Math.max(c.min,Math.min(c.max,x));
    for(const [a,d] of probes.slice(0,budget))if(observe(clamp(a),clamp(d)))break;
   }
   return {state:witness?'violation':full?'domain-match':'sampled-match',calls,witness,observations,
    scope:full?'Entire declared integer domain.':'Sampled inputs only.'};
  }finally{stmt.free();}
 }finally{db.close();}
}
