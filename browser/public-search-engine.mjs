import {scenarios,dataset} from './public-fix-search.mjs';
export const searchCases=scenarios.map(({id,repo,pr,description})=>({id,repo,pr,description}));
export function searchPublicFix(SQL,id,seed=1){
 const s=scenarios.find(x=>x.id===id);
 if(!s||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Invalid search');
 const db=new SQL.Database();
 try{
  db.run('create table t(id integer,src integer,a integer,b integer,c integer,kind text);'+
   'create table u(id integer,src integer,a integer,b integer,c integer,kind text)');
  function check(data){
   if(!data.t.length)return null;
   db.run('delete from t; delete from u;');
   for(const table of ['t','u'])for(const r of data[table])
    db.run('insert into '+table+' values(?,?,?,?,?,?)',[r.id,r.src,r.a,r.b,r.c,r.kind]);
   const read=sql=>db.exec(sql)[0]?.values[0]?.[0]??0;
   const before=read(s.before),after=read(s.after),expected=s.expected(data.t,data.u);
   if(Math.abs(after-expected)>=1e-8)throw Error('Declared contract disagrees with reconstruction');
   return Math.abs(before-expected)<1e-8?null:{before,after,expected};
  }
  for(let i=0;i<8;i++){
   let data=dataset((seed+Math.imul(i+1,104729))>>>0,true);
   if(!check(data))continue;
   for(const table of ['u','t'])for(let j=data[table].length-1;j>=0;j--){
    const next=JSON.parse(JSON.stringify(data));next[table].splice(j,1);
    if(check(next))data=next;
   }
   return {state:'violation',attempts:i+1,values:check(data),dataset:data,
    scope:'Minimal authored reconstruction. Generated rows, not production data.'};
  }
  return {state:'no-witness',attempts:8,scope:'Search budget exhausted. Correctness remains unknown.'};
 }finally{db.close();}
}
