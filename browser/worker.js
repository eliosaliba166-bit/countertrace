importScripts('./vendor/sqljs/sql-wasm.js');
const runtime=initSqlJs({locateFile:()=>new URL('./vendor/sqljs/sql-wasm.wasm',self.location.href).href});
self.onmessage=async event=>{
 try{
  const SQL=await runtime;
  const result=event.data.type==='public-search'
   ?(await import('./public-search-engine.mjs')).searchPublicFix(SQL,event.data.id,event.data.seed)
   :event.data.type==='contract'
   ?event.data.config.full&&event.data.config.max-event.data.config.min+1>10000
    ?{state:'abstained',reason:'resource limit reached: exhaustive candidate limit is 10,000',observations:[],witness:null}
    :(await import('./contracts-engine.mjs')).auditContract(SQL,event.data.config)
   :event.data.type==='relational-contract'
   ?(await import('./relational-contract-engine.mjs')).auditRelationalContract(SQL,event.data.config)
   :event.data.type==='cross-engine'
   ?await (await import('./cross-engine.mjs')).crossEngineCheck(SQL,event.data.config)
   :event.data.type==='impact-graph'
   ?(await import('./impact-graph-engine.mjs')).auditImpactGraph(SQL,event.data.graph)
   :event.data.type==='source-case'
   ?(await import('./source-fixture-engine.mjs')).runSourceFixture(SQL,event.data.id)
   :(await import('./engine.mjs')).runAudit(SQL,event.data.expression,event.data.budget);
  if(event.data.type==='relational-contract'&&event.data.config){
   const {sql,contract,fixtures}=event.data.config,certificate={schemaVersion:1,kind:'relational-fixture',sql,contract,fixtures,verdict:result.verdict,actualRows:result.actualRows,expectedRows:result.expectedRows,engine:'node:sqlite',scope:result.scope};
   const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(certificate))));certificate.hash=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');result.receipt=certificate;
  }
  const resources=performance.getEntriesByType('resource').map(x=>x.name);
  self.postMessage({ok:true,result,resources});
 }catch(e){self.postMessage({ok:false,error:String(e.message).slice(0,180)});}
};
