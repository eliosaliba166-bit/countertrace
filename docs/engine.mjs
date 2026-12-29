import {parseExpression,compileExpression} from './expression.mjs';
import {planProbes,literalProbes,randomProbes} from './branch-planner.mjs';
export const examples={
 square:'case when a*a=36000000 and d=2500 then 0 else floor(a*(10000-d)/10000) end',
 product:'case when a*d=15000000 and d=2500 then 0 else floor(a*(10000-d)/10000) end',
 clean:'floor(a*(10000-d)/10000)',
 cube:'case when a*a*a=27000000 and d=2500 then 0 else floor(a*(10000-d)/10000) end',
 shifted:'case when (a-17)*(a-17)*(a-17)=27000000 and d=2500 then 0 else floor(a*(10000-d)/10000) end'
};
// Recompile the validated expression before including it in a portable witness.
export function witnessSql(source,witness){
 const sql=compileExpression(parseExpression(source));
 const {a,d}=witness??{};
 if(![a,d].every(n=>Number.isInteger(n)&&n>=0&&n<=10000))throw Error('Invalid witness');
 return '-- Countertrace sampled contract violation. SQLite reproduction.\n'+
  'WITH input(a, d) AS (VALUES ('+a+', '+d+'))\n'+
  'SELECT a, d, ('+sql+') AS actual,\n'+
  '       floor(a * (10000 - d) / 10000) AS expected\nFROM input;\n';
}
export function runAudit(SQL,source,budget=8){
 const tree=parseExpression(source),sql=compileExpression(tree);
 if(![4,8,16].includes(budget))throw Error('Invalid budget');
 const planned=planProbes(tree,budget);
 const boundary=[[0,0],[1,1],[10000,0],[0,10000],[9999,9999],[5000,5000],[9999,1],[1,9999],
  [5000,0],[0,5000],[10000,10000],[1,0],[0,1],[9999,5000],[5000,9999],[100,100]];
 const db=new SQL.Database();
 try{
  const stmt=db.prepare('select ('+sql+') as actual from (select ? as a, ? as d)');
  function run(pairs){
   const observations=[];let witness=null;
   for(const [a,d] of pairs.slice(0,budget)){
    stmt.bind([a,d]);if(!stmt.step())throw Error('No result');
    const actual=stmt.getAsObject().actual;stmt.reset();
    if(typeof actual!=='number'||!Number.isFinite(actual))throw Error('Expression returned a nonnumeric result');
    const expected=Math.floor(a*(10000-d)/10000),row={a,d,actual,expected};
    observations.push(row);if(actual!==expected){witness=row;break;}
   }
   return {state:witness?'violation':'sampled-match',observations,witness};
  }
  try{return {scope:'Bounded SQLite WebAssembly observations. A sampled match cannot prove correctness.',
   budget,planned:run(planned),boundary:run(boundary),
   literal:run(literalProbes(tree,budget)),random:run(randomProbes(budget))};}
  finally{stmt.free();}
 }finally{db.close();}
}
