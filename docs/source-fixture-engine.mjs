import {fixtures} from './stripe-fix-fixtures.mjs';
export const sourceCases=fixtures.map(({id,pr,path})=>({id,pr,path}));
export function runSourceFixture(SQL,id){
 const f=fixtures.find(x=>x.id===id);if(!f)throw Error('Unknown source fixture');
 const db=new SQL.Database();
 try{
  db.run(f.setup);
  const rows=sql=>{const r=db.exec(sql)[0];return r?r.values.map(v=>Object.fromEntries(r.columns.map((k,i)=>[k,v[i]]))):[];};
  return {id,pr:f.pr,path:f.path,url:'https://github.com/fivetran/dbt_stripe/pull/'+f.pr,
   before:rows(f.before),after:rows(f.after),expected:f.expected};
 }finally{db.close();}
}
