import {renderAgentTrace} from './agent-trace-view.mjs';
import {auditSurrogateKeys} from './surrogate-key-audit.mjs';
import {surrogateView} from './surrogate-view.mjs';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {runIncrementalAgent} from './incremental-agent.mjs';
import {sqlIncremental} from './incremental-study.mjs';
const initial=JSON.parse(readFileSync(new URL('./example-incremental-issue.json',import.meta.url)));
const compiled=readFileSync(new URL('./example-compiled-merge.sql',import.meta.url),'utf8');
const surrogateFixture=JSON.parse(readFileSync(new URL('./example-surrogate-keys.json',import.meta.url),'utf8'));
const modes=['normal','retry','unknown','budget','source','source-conflict'];
export async function runDemo(mode){
 if(!modes.includes(mode))throw Error('Unknown scenario');
 let attempts=0;
 return runIncrementalAgent(initial,probe=>{
  if(mode==='retry'&&!attempts++)throw Error('Simulated transient tool failure');
  const model=mode==='source'?'sql-equals-replace':'sql-equals-add';
  const rows=sqlIncremental(model,probe.initial,probe.incoming);
  if(mode==='unknown'&&probe.incoming.some(r=>r.count>=5))
   return rows.map(r=>({...r,count:r.count+1}));
  return rows;
 },{maxCalls:mode==='budget'?1:8,sourceSql:mode.startsWith('source')?compiled:null});
}
export function agentTraceHtml(result,mode){
 return renderAgentTrace(result,mode,compiled,modes);
}
export function createAgentDemoServer({publicOrigin=null}={}){
 let publicHost=null;
 if(publicOrigin!==null){
  const u=new URL(publicOrigin);
  if(u.protocol!=='https:'||u.origin!==publicOrigin||u.username||u.password)
   throw Error('Expected an exact bare HTTPS origin');
  publicHost=u.host;
 }
 return createServer(async(req,res)=>{
  const send=(status,type,body)=>{
   res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);
  };
  const port=req.socket.localPort,host=req.headers.host;
  const local=host==='127.0.0.1:'+port||host==='localhost:'+port;
  if(!local&&(!publicHost||host!==publicHost))return send(403,'text/plain','Forbidden');
  if(req.headers['sec-fetch-site']==='cross-site')return send(403,'text/plain','Forbidden');
  if(req.headers.origin&&req.headers.origin!==(local?'http://'+host:publicOrigin))
   return send(403,'text/plain','Forbidden');
  if(req.method!=='GET')return send(405,'text/plain','Method not allowed');
  try{
   const url=new URL(req.url,'http://'+host),mode=url.searchParams.get('scenario')||'normal';
   if(url.pathname==='/healthz')return send(200,'application/json','{"status":"ok"}');
   if(['/surrogate','/surrogate.json'].includes(url.pathname)){
    const report=auditSurrogateKeys(surrogateFixture.rows);
    return url.pathname.endsWith('.json')?send(200,'application/json; charset=utf-8',JSON.stringify(report,null,2)):
     send(200,'text/html; charset=utf-8',surrogateView(report));
   }
   if(!['/','/trace.json'].includes(url.pathname)||!modes.includes(mode))return send(404,'text/plain','Not found');
   const result=await runDemo(mode);
   return url.pathname==='/trace.json'?send(200,'application/json; charset=utf-8',JSON.stringify(result,null,2)):
    send(200,'text/html; charset=utf-8',agentTraceHtml(result,mode));
  }catch{return send(500,'text/plain','Local investigation failed');}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=createAgentDemoServer();server.listen(4283,'127.0.0.1',()=>console.log('Local agent demo http://127.0.0.1:4283'));
}
