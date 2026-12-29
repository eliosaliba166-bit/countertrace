importScripts('./vendor/sqljs/sql-wasm.js');
const runtime=initSqlJs({locateFile:()=>new URL('./vendor/sqljs/sql-wasm.wasm',self.location.href).href});
self.onmessage=async event=>{
 try{
  const SQL=await runtime;
  const result=event.data.type==='public-search'
   ?(await import('./public-search-engine.mjs')).searchPublicFix(SQL,event.data.id,event.data.seed)
   :event.data.type==='contract'
   ?(await import('./contracts-engine.mjs')).auditContract(SQL,event.data.config)
   :event.data.type==='source-case'
   ?(await import('./source-fixture-engine.mjs')).runSourceFixture(SQL,event.data.id)
   :(await import('./engine.mjs')).runAudit(SQL,event.data.expression,event.data.budget);
  const resources=performance.getEntriesByType('resource').map(x=>x.name);
  self.postMessage({ok:true,result,resources});
 }catch(e){self.postMessage({ok:false,error:String(e.message).slice(0,180)});}
};
