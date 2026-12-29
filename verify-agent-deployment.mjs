import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {request} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('./',import.meta.url));
const child=spawn(process.execPath,['--permission','--allow-fs-read='+root,'agent-container.mjs'],{
 cwd:root,env:{PORT:'0',COUNTERTRACE_BIND_HOST:'127.0.0.1',COUNTERTRACE_PUBLIC_ORIGIN:'https://review.example'},stdio:['ignore','pipe','pipe'],windowsHide:true
});
let text='',errors='';
child.stderr.on('data',b=>{if(errors.length<2000)errors+=b.toString();});
try{
 const port=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Startup timed out: '+errors)),15000);
  child.stdout.on('data',b=>{
   text+=b.toString();const m=/listening on port (\d+)/.exec(text);
   if(m){clearTimeout(timer);resolve(Number(m[1]));}
  });
  child.once('error',e=>{clearTimeout(timer);reject(e);});
  child.once('exit',code=>{clearTimeout(timer);reject(Error('Process exited '+code+': '+errors));});
 });
 const get=(path,host,headers={})=>new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port,path,headers:{host,...headers}},res=>{
   let body='';res.setEncoding('utf8');res.on('data',s=>body+=s);res.on('end',()=>resolve({status:res.statusCode,body}));
  });req.setTimeout(5000,()=>req.destroy(Error('HTTP timeout')));req.on('error',reject);req.end();
 });
 assert.equal((await get('/healthz','127.0.0.1:'+port)).status,200);
 const trace=await get('/trace.json?scenario=source','review.example',{origin:'https://review.example'});
 assert.equal(trace.status,200);assert.equal(JSON.parse(trace.body).state,'review');
 assert.equal((await get('/','evil.example')).status,403);
 assert.equal((await get('/','review.example',{'sec-fetch-site':'cross-site'})).status,403);
 const files=['agent-container.mjs','agent-demo-server.mjs','agent-trace-view.mjs','surrogate-key-audit.mjs',
  'surrogate-view.mjs','example-surrogate-keys.json','incremental-agent.mjs','Dockerfile.agent','verify-agent-deployment.mjs'];
 const sourceHashes=Object.fromEntries(await Promise.all(files.map(async n=>[n,
  createHash('sha256').update(await readFile(new URL(n,import.meta.url))).digest('hex')])));
 const evidence={scope:'Local Node permission-mode process and loopback HTTP. No container image or external deployment tested.',
  checks:{health:true,sourceTrace:true,unknownHostRejected:true,crossSiteRejected:true},sourceHashes};
 const path=new URL('AGENT-DEPLOYMENT-EVIDENCE.json',import.meta.url);
 if(process.argv.includes('--write'))await writeFile(path,JSON.stringify(evidence,null,2)+'\n');
 else assert.deepEqual(JSON.parse(await readFile(path)),evidence);
 console.log('Verified permission-restricted agent process and origin checks on loopback');
}finally{
 if(child.exitCode===null){child.kill();await once(child,'exit').catch(()=>{});}
}
