import {DatabaseSync} from 'node:sqlite';
export function withGeneratedSql(callback){
 const db=new DatabaseSync(':memory:');
 try{return callback(sql=>{
  const stmt=db.prepare('with input(a,d) as (select cast(?1 as integer),cast(?2 as integer)) select ('+sql+') as y from input');
  return (a,d)=>stmt.get(a,d).y;
 });}finally{db.close();}
}
export function shuffled(values,seed){
 const copy=values.map(v=>[...v]);let state=seed>>>0;
 for(let i=copy.length-1;i>0;i--){
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  const j=state%(i+1);[copy[i],copy[j]]=[copy[j],copy[i]];
 }
 return copy;
}
