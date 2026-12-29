import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {pageSecurityHeaders} from './local-security.mjs';
const script=fileURLToPath(new URL('audit-sql-expression.py',import.meta.url));
export function createSqlExpressionHandler(config){
 let busy=false;
 const ready=Boolean(config&&['python','sqlglot','duckdb'].every(k=>typeof config[k]==='string'&&config[k]));
 const page=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Local SQL expression audit</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}
 main,header{max-width:960px;margin:auto;padding:20px}header{display:flex;justify-content:space-between;border-bottom:1px solid #304858;font-weight:750}
 a,.tag{color:#85dec9}.tag{font-size:.75rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase}
 h1,h2{line-height:1.15;letter-spacing:-.04em}h1{font-size:clamp(2.3rem,5vw,4rem);margin:10px 0}
 section,pre{border:1px solid #304858;border-radius:14px;padding:18px;margin:14px 0;background:#15232e}
 textarea,select,button{font:inherit;color:inherit;background:#0d1822;border:1px solid #34505e;border-radius:8px;padding:10px}
 textarea{display:block;width:100%;min-height:130px;font-family:Consolas,monospace;margin:8px 0 16px}
 button{background:#21433f;font-weight:750;cursor:pointer}button:disabled{opacity:.55;cursor:default}
 pre{white-space:pre-wrap;overflow-wrap:anywhere}p,small{color:#b7c9da}:focus-visible{outline:3px solid #ffbd80;outline-offset:2px}
 </style></head><body><header><span>Countertrace</span><a href="/">Workspace</a></header><main>
 <div class="tag">Local DuckDB · bounded expression</div><h1>Audit your SQL expression.</h1>
 <p>Enter a numeric expression over <code>a</code> (amount in cents) and <code>d</code> (discount in basis points).
 The expected result is floor(a × (10000 − d) / 10000). Only a restricted expression grammar is accepted.</p>
 <section><label for="expression">SQL expression</label>
 <textarea id="expression" spellcheck="false">case when a*a=36000000 and d=2500 then 0 else floor(a*(10000-d)/10000) end</textarea>
 <label for="budget">Probe budget</label> <select id="budget"><option>4</option><option selected>8</option><option>16</option></select>
 <button id="run" type="button" ${ready?'':'disabled'}>Run local audit</button>
 ${ready?'':'<p>To enable this tool, start the workspace with --sql-runtime and the three local runtime paths. See LOCAL-SQL-AUDIT.md.</p>'}
 </section><h2>Observed evidence</h2><pre id="result" aria-live="polite">No audit run yet.</pre>
 <p>Only the selected inputs are evaluated. A sampled match cannot establish correctness. Full SQL statements,
 subqueries, external functions and table access are rejected.</p></main>
 <script>
 const button=document.getElementById('run'), result=document.getElementById('result');
 button.addEventListener('click',async()=>{
  button.disabled=true;result.textContent='Running bounded local audit…';
  try{
   const response=await fetch('/sql-expression',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({expression:document.getElementById('expression').value,budget:Number(document.getElementById('budget').value)})});
   const data=await response.json();result.textContent=JSON.stringify(data,null,2);
  }catch{result.textContent='Local audit unavailable.';}finally{button.disabled=false;}
 });
 </script></body></html>`;
 function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));}
 return async(req,res)=>{
  if(req.method==='GET'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...pageSecurityHeaders(page)});
   return res.end(page);
  }
  if(req.method!=='POST')return json(res,405,{error:'Method not allowed'});
  if(req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')
   return json(res,403,{error:'Same-origin JSON required'});
  if(!ready)return json(res,503,{error:'Local SQL runtime is not configured'});
  if(busy)return json(res,429,{error:'An audit is already running'});
  let body='',length=0;
  try{
   for await(const chunk of req){length+=chunk.length;if(length>24000){json(res,413,{error:'Request too large'});return;}body+=chunk.toString('utf8');}
   const data=JSON.parse(body);
   if(!data||typeof data.expression!=='string'||data.expression.length>20000||![4,8,16].includes(data.budget)||
      Object.keys(data).some(k=>!['expression','budget'].includes(k)))return json(res,400,{error:'Invalid request'});
   if(busy)return json(res,429,{error:'An audit is already running'});
   busy=true;
   try{
    const child=spawn(config.python,['-I',script,'--sqlglot',config.sqlglot,'--duckdb',config.duckdb],
     {stdio:['pipe','pipe','ignore'],windowsHide:true,env:process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{}});
    let output='',oversized=false;
    const result=await new Promise(resolve=>{
     const timer=setTimeout(()=>{oversized=true;child.kill();},30000);
     child.stdout.on('data',chunk=>{output+=chunk;if(output.length>65536){oversized=true;child.kill();}});
     child.on('error',()=>{clearTimeout(timer);resolve(-1);});
     child.on('close',code=>{clearTimeout(timer);resolve(code);});
     child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(data));
    });
    if(oversized||result!==0){
     let error='Expression rejected or local execution failed';
     try{error=JSON.parse(output).error||error;}catch{}
     return json(res,400,{error:String(error).slice(0,180)});
    }
    return json(res,200,JSON.parse(output));
   }finally{busy=false;}
  }catch{if(!res.headersSent)return json(res,400,{error:'Invalid request'});}
 };
}
