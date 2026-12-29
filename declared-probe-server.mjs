import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {planDeclaredProbes} from './declared-probe-planner.mjs';
const example=await readFile(new URL('./example-declared-probes.json',import.meta.url),'utf8');
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function resultView(result){
 if(!result)return '<p>Run the example or paste a study. Record each authorized test output in observations and plan again.</p>';
 const next=result.next===null||result.next===undefined?'':`<div class="probe"><small>Next input</small><strong>${escape(result.next)}</strong></div>`;
 const chips=result.compatible.map(id=>`<span class="chip">${escape(id)}</span>`).join('');
 return next+'<p>'+escape(result.reason)+'</p><h3>Compatible hypotheses</h3><div class="chips">'+
  (chips||'<small>None</small>')+'</div><details><summary>Structured result</summary><pre>'+
  escape(JSON.stringify(result,null,2))+'</pre></details>';
}
function page(input=example,result=null,error=null,prefix=''){
 const status=({probe:'Probe recommended',candidate:'Candidate match',abstain:'Insufficient evidence',
  ambiguous:'Candidates remain tied',validate:'Validation needed'})[result?.state]??'Ready to review';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Declared probe planner</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1080px;margin:auto;padding:24px}header{border-bottom:1px solid #34505e;padding:8px 0 16px;color:#85dec9;font-weight:750;display:flex;justify-content:space-between;gap:12px}
 a{color:#85dec9}
 h1{font-size:clamp(2.2rem,5vw,4rem);letter-spacing:-.055em;line-height:1.05;margin:22px 0 10px}
 h2{margin:0 0 10px;line-height:1.2}p,small{color:#b7c9da}.grid{display:grid;grid-template-columns:1.25fr .75fr;gap:16px;margin-top:22px}
 section{background:#15232e;border:1px solid #34505e;border-radius:16px;padding:18px;min-width:0}
 .result{background:linear-gradient(145deg,#193b3a,#15232e 75%)}.tag{color:#85dec9;font-size:.75rem;font-weight:750;letter-spacing:.12em;text-transform:uppercase}
 .probe{background:#102522;border:1px solid #41635f;border-radius:12px;margin:16px 0;padding:12px 16px}
 .probe small,.probe strong{display:block}.probe strong{color:#85dec9;font-size:2.6rem;line-height:1.15;letter-spacing:-.05em}
 .chips{display:flex;flex-wrap:wrap;gap:6px}.chip{border:1px solid #41635f;border-radius:18px;padding:3px 9px;font-size:.8rem;overflow-wrap:anywhere}
 h3{font-size:1rem;margin:18px 0 8px}details{margin-top:18px}summary{cursor:pointer;color:#85dec9;font-weight:700}
 textarea,pre{width:100%;background:#0d1822;color:#e8eff7;border:1px solid #41635f;border-radius:9px;padding:12px;font:13px/1.5 ui-monospace,monospace;overflow-wrap:anywhere}
 textarea{min-height:420px;resize:vertical}pre{white-space:pre-wrap}label{display:block;font-weight:700;margin:12px 0 6px}
 button{background:#67d9c0;color:#102522;border:0;border-radius:9px;padding:12px 18px;font:700 1rem system-ui;cursor:pointer;margin-top:10px}
 :focus-visible{outline:3px solid #ffbd80;outline-offset:3px}@media(max-width:700px){main{padding:14px}.grid{grid-template-columns:1fr}}
 </style></head><body><main><header><span>Countertrace · Local investigation</span>${prefix?'<a href="/">Showcase</a>':''}</header>
 <div class="tag" style="margin-top:24px">Declared numeric transformations</div><h1>Choose a discriminating probe</h1>
 <p>Provide bounded hypotheses and observed integer outputs. The planner suggests a next input without executing SQL.</p>
 <div class="grid"><section><h2>Study specification</h2><form method="post" action="${prefix}/plan">
 <label for="spec">JSON study</label><textarea id="spec" name="spec" spellcheck="false" required>${escape(input)}</textarea>
 <button type="submit">Plan next probe</button></form></section>
 <section class="result" aria-live="polite"><div class="tag">Planner result</div><h2>${escape(error?'Invalid study':status)}</h2>
 ${error?'<p>'+escape(error)+'</p>':resultView(result)}
 <small>Matching a hypothesis does not prove a root cause. Use independent validation inputs.</small></section></div></main></body></html>`;
}
export function createDeclaredProbeHandler(prefix=''){
 if(!['','/declared-probes'].includes(prefix))throw Error('Invalid local prefix');
 return async(req,res)=>{
  const send=(code,body)=>{
   res.writeHead(code,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});
   res.end(body);
  };
  const port=req.socket.localPort,origin='http://'+req.headers.host;
  if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||
   req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==origin))
   return send(403,'Forbidden');
  if(req.method==='GET'&&req.url===(prefix||'/')&&!req.headers['transfer-encoding']&&
   (!req.headers['content-length']||req.headers['content-length']==='0'))return send(200,page(example,null,null,prefix));
  if(req.method!=='POST'||req.url!==prefix+'/plan'||
   !req.headers['content-type']?.startsWith('application/x-www-form-urlencoded'))return send(404,'Not found');
  let bytes=0;const chunks=[];
  try{
   for await(const chunk of req){bytes+=chunk.length;if(bytes>65536){send(413,'Study too large');return;}chunks.push(chunk);}
   const fields=new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
   if([...fields.keys()].length!==1||!fields.has('spec'))return send(400,'Invalid form');
   const input=fields.get('spec');
   try{return send(200,page(input,planDeclaredProbes(JSON.parse(input)),null,prefix));}
   catch(error){return send(400,page(input,null,String(error.message).slice(0,120),prefix));}
  }catch{return send(400,'Invalid request');}
 };
}
export function createDeclaredProbeServer(){
 return createServer({maxHeaderSize:8192},createDeclaredProbeHandler());
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=process.argv[2]===undefined?4289:Number(process.argv[2]);
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 const server=createDeclaredProbeServer();server.listen(port,'127.0.0.1',()=>console.log('Local planner http://127.0.0.1:'+server.address().port));
}
