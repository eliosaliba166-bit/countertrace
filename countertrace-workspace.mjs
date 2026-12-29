import http from 'node:http';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createDeclaredProbeHandler} from './declared-probe-server.mjs';
import {localRequestAllowed,pageSecurityHeaders} from './local-security.mjs';
import {declaredJafflePage} from './jaffle-declared-workflow.mjs';
import {handleWorkspaceCsvAudit} from './workspace-csv-audit.mjs';
import {dbtReplayPage} from './dbt-evidence-replay.mjs';
import {twoColumnPage} from './two-column-page.mjs';
import {handleExportPage} from './two-column-export-page.mjs';
import {sqlAwarePage} from './sql-aware-page.mjs';
import {productLabPage} from './product-lab-page.mjs';
import {learnedPolicyLabPage} from './learned-policy-lab-page.mjs';
import {createSqlExpressionHandler} from './sql-expression-handler.mjs';

// Local-only composition. The original showcase remains unchanged and is
// reachable only through a fixed loopback target.
export async function createCountertraceWorkspace({sqlAudit}={}){
 const local=new URL('./showcase-server.mjs',import.meta.url);
 const kitApp=new URL('../app/showcase-server.mjs',import.meta.url);
 const showcase=existsSync(kitApp)?kitApp:local;
 const child=spawn(process.execPath,[fileURLToPath(showcase)],{
  env:{PORT:'0',COUNTERTRACE_PUBLIC_ORIGIN:''},windowsHide:true,stdio:['ignore','pipe','pipe']
 });
 child.stderr.resume();
 let target;
 try{
  target=await new Promise((resolve,reject)=>{
   let output='';const timer=setTimeout(()=>reject(Error('Showcase startup timed out')),15000);
   child.once('error',e=>{clearTimeout(timer);reject(e);});
   child.once('exit',code=>{clearTimeout(timer);reject(Error('Showcase exited during startup '+code));});
   child.stdout.on('data',chunk=>{
    output+=chunk.toString('utf8');const match=output.match(/Countertrace showcase listening on port (\d+)/);
    if(match){clearTimeout(timer);resolve(Number(match[1]));}
    else if(output.length>4096){clearTimeout(timer);reject(Error('Unexpected showcase startup output'));}
   });
  });
  if(!Number.isInteger(target)||target<1||target>65535)throw Error('Invalid showcase port');
 }catch(error){child.kill();throw error;}
 const planner=createDeclaredProbeHandler('/declared-probes');
 const sqlExpression=createSqlExpressionHandler(sqlAudit);
 const hero=await readFile(new URL('./workspace-hero.html',import.meta.url),'utf8');
 const server=http.createServer({maxHeaderSize:8192},async(req,res)=>{
  const fail=(code,message)=>{if(!res.headersSent)res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});res.end(message);};
  if(!localRequestAllowed({host:req.headers.host,origin:req.headers.origin,fetchSite:req.headers['sec-fetch-site'],method:req.method},req.socket.localPort))
   return fail(403,'Forbidden');
  if(req.url==='/sql-expression')return sqlExpression(req,res);
  if(req.url==='/csv-audit')return handleWorkspaceCsvAudit(req,res);
  if(req.url==='/two-column-export')return handleExportPage(req,res);
  if(req.url==='/declared-probes'||req.url==='/declared-probes/plan')return planner(req,res);
  if(req.method!=='GET'||req.headers['transfer-encoding']||
   (req.headers['content-length']&&req.headers['content-length']!=='0'))return fail(405,'Method not allowed');
  if(req.url==='/'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...pageSecurityHeaders(hero)});
   return res.end(hero);
  }
  if(req.url==='/dbt-replay'||req.url.startsWith('/dbt-replay?')){
   try{
    const page=dbtReplayPage(new URL(req.url,'http://localhost').searchParams);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...pageSecurityHeaders(page)});
    return res.end(page);
   }catch{return fail(400,'Invalid replay');}
  }
  if(req.url==='/two-column'||req.url.startsWith('/two-column?')){
   try{
    const page=twoColumnPage(new URL(req.url,'http://localhost').searchParams);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...pageSecurityHeaders(page)});
    return res.end(page);
   }catch{return fail(400,'Invalid scenario');}
  }
  if(req.url==='/policy-lab'||req.url.startsWith('/policy-lab?')){
   try{
    const page=learnedPolicyLabPage(new URL(req.url,'http://localhost').searchParams);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...pageSecurityHeaders(page)});
    return res.end(page);
   }catch{return fail(400,'Invalid scenario');}
  }
  if(req.url==='/product-lab'||req.url.startsWith('/product-lab?')){
   try{
    const page=productLabPage(new URL(req.url,'http://localhost').searchParams);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...pageSecurityHeaders(page)});
    return res.end(page);
   }catch{return fail(400,'Invalid scenario');}
  }
  if(req.url==='/sql-aware-lab'||req.url.startsWith('/sql-aware-lab?')){
   try{
    const page=sqlAwarePage(new URL(req.url,'http://localhost').searchParams);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...pageSecurityHeaders(page)});
    return res.end(page);
   }catch{return fail(400,'Invalid scenario');}
  }
  if(req.url==='/jaffle-canary'||req.url.startsWith('/jaffle-canary?')){
   try{
    const page=declaredJafflePage(new URL(req.url,'http://localhost').searchParams);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...pageSecurityHeaders(page)});
    return res.end(page);
   }catch{return fail(400,'Invalid canary options');}
  }
  if(!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\')||req.url.length>2048)
   return fail(400,'Invalid path');
  const upstream=http.request({hostname:'127.0.0.1',port:target,path:req.url==='/showcase'?'/':req.url,method:'GET',
   headers:{host:'127.0.0.1:'+target},timeout:15000},response=>{
   const headers={...response.headers};
   for(const h of ['connection','transfer-encoding','keep-alive'])delete headers[h];
   if(req.url==='/showcase'&&response.statusCode===200){
    const chunks=[];let length=0;
    response.on('data',chunk=>{length+=chunk.length;if(length>2_000_000){upstream.destroy(Error('Page too large'));return;}chunks.push(chunk);});
    response.on('end',()=>{
     const html=Buffer.concat(chunks).toString('utf8'),marker='Explore branching investigation</a>';
     if(!html.includes(marker))return fail(502,'Showcase navigation unavailable');
     const body=html.replace(marker,marker+'<a class="hero-link" href="/declared-probes">Plan numeric probes</a>'+
      '<a class="hero-link" href="/jaffle-canary">Run SQL canary</a>');
     delete headers['content-length'];res.writeHead(response.statusCode,headers);res.end(body);
    });
   }else{res.writeHead(response.statusCode,headers);response.pipe(res);}
   response.on('error',()=>{if(!res.writableEnded)res.destroy();});
  });
  upstream.on('timeout',()=>upstream.destroy(Error('Timeout')));
  upstream.on('error',()=>{if(!res.headersSent)fail(502,'Local showcase unavailable');else res.destroy();});
  req.on('aborted',()=>upstream.destroy());upstream.end();
 });
 server.requestTimeout=15000;server.headersTimeout=10000;
 server.once('close',()=>child.kill());
 return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2),flag=args.indexOf('--sql-runtime');
 if(flag!==-1&&(flag>1||args.length!==flag+4))throw Error('Use [port] --sql-runtime <python> <sqlglot> <duckdb>');
 if(flag===-1&&args.length>1)throw Error('Invalid arguments');
 const port=flag===0||!args.length?4290:Number(args[0]);
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 const sqlAudit=flag===-1?undefined:{python:args[flag+1],sqlglot:args[flag+2],duckdb:args[flag+3]};
 const server=await createCountertraceWorkspace({sqlAudit});
 server.listen(port,'127.0.0.1',()=>console.log('Countertrace workspace http://127.0.0.1:'+server.address().port));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close());
}

