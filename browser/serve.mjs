import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {siteFiles} from './site-files.mjs';
const root=new URL('./',import.meta.url);
function contentType(name){
 if(name.endsWith('.html'))return 'text/html; charset=utf-8';
 if(name.endsWith('.css'))return 'text/css; charset=utf-8';
 if(name.endsWith('.mjs')||name.endsWith('.js'))return 'text/javascript; charset=utf-8';
 if(name.endsWith('.wasm'))return 'application/wasm';
 if(name.endsWith('.json'))return 'application/json; charset=utf-8';
 return 'text/plain; charset=utf-8';
}
const files=new Map([['','text/html; charset=utf-8'],...siteFiles.map(n=>[n,contentType(n)])]);
export function createBrowserServer(){
 return http.createServer(async(req,res)=>{
  const port=req.socket.localPort,host=req.headers.host;
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)||req.headers['sec-fetch-site']==='cross-site'){
   res.writeHead(403);return res.end();
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end();}
  const path=req.url.slice(1);
  if(!files.has(path)){res.writeHead(404);return res.end();}
  try{
   const body=await readFile(new URL(path||'index.html',root));
   res.writeHead(200,{'Content-Type':files.get(path),'Content-Length':body.length,'X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; worker-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
   res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(500);res.end();}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=process.argv[2]===undefined?4291:Number(process.argv[2]);
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 const server=createBrowserServer();server.listen(port,'127.0.0.1',()=>console.log('Countertrace browser http://127.0.0.1:'+server.address().port));
}
