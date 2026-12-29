import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {handleLocalDbtAgent} from './local-dbt-agent-page.mjs';
export function createDbtAgentDemoServer(){
 const server=createServer(async(req,res)=>{
  const send=(status,body)=>{res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
   'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);};
  const port=req.socket.localPort,host=req.headers.host;
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)||req.headers['sec-fetch-site']==='cross-site')return send(403,'Forbidden');
  if(req.method==='GET'&&req.url==='/'){res.writeHead(302,{Location:'/dbt-agent'});return res.end();}
  try{if(await handleLocalDbtAgent(req,res,send))return;send(404,'Not found');}
  catch{if(!res.headersSent)send(500,'Local demo failed');}
 });
 server.requestTimeout=10000;server.headersTimeout=10000;return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=process.argv[2]===undefined?4285:Number(process.argv[2]);
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 const server=createDbtAgentDemoServer();server.listen(port,'127.0.0.1',()=>console.log('Local agent lab http://127.0.0.1:'+server.address().port));
}
