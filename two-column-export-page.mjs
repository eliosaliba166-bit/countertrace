import {auditTwoColumnExport} from './two-column-export-audit.mjs';
import {pageSecurityHeaders} from './local-security.mjs';
const example='amount_cents,discount_bps,actual_cents\n100,0,100\n100,5000,50\n9999,2000,7999\n5000,1000,4500\n';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function exportPage({csv=example,budget=8,full=false,result=null,error=''}={}){
 const resultHtml=result?`<section class="result"><div class="tag">Audit evidence</div>
 <h2>${result.sample.violations.length||result.full?.violations?'Contract violation found':'No violation in checked rows'}</h2>
 <p>${result.sample.observations.length} sampled pairs · ${result.full?'Full scan: '+result.full.rowsChecked+' rows, '+result.full.violations+' violations':'Full scan not run'}</p>
 <details open><summary>Agent decisions</summary><ol>${result.sample.receipt.decisions.map((d,i)=>
  '<li><b>'+escape(d.phase)+'</b> · '+d.pair[0]+' cents / '+d.pair[1]+' bps → '+
  result.sample.observations[i].output+'<br><small>Compatible hypotheses '+escape(d.compatible.join(', ')||'none')+'</small></li>').join('')}</ol>
 <p>Receipt SHA-256 <code>${escape(result.sample.receipt.receiptSha256)}</code>. This checks consistency, not source authenticity.</p></details>
 <details><summary>Full audit JSON</summary><pre>${escape(JSON.stringify(result,null,2))}</pre></details></section>`:'';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Countertrace · Export audit</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}main,header{max-width:960px;margin:auto;padding:20px}header{display:flex;justify-content:space-between;border-bottom:1px solid #304858;font-weight:750}a,.tag{color:#85dec9}.tag{font-size:.75rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase}h1,h2{line-height:1.15;letter-spacing:-.04em}h1{font-size:clamp(2.3rem,5vw,4rem);margin:10px 0}p{color:#b7c9da}form,section{border:1px solid #304858;border-radius:14px;padding:18px;margin:14px 0;background:#15232e}.result{background:linear-gradient(145deg,#193b3a,#15232e)}textarea,pre,select{width:100%;background:#0d1822;color:#e8eff7;border:1px solid #41635f;border-radius:8px;padding:10px;font:14px/1.5 monospace;white-space:pre-wrap;overflow-wrap:anywhere}textarea{min-height:180px}pre{max-height:480px;overflow:auto}label{display:block;font-weight:700;margin:12px 0}button{background:#67d9c0;color:#102522;border:0;border-radius:10px;padding:12px 18px;font:750 1rem system-ui;cursor:pointer}:focus-visible{outline:3px solid #ffbd80;outline-offset:3px}</style></head>
 <body><header><span>Countertrace</span><a href="/">Workspace</a></header><main><div class="tag">Local export audit</div>
 <h1>Audit pricing outputs.</h1><p>Paste a CSV of order amounts, discount basis points and actual net cents. The contract floors amount × (10000 − discount) / 10000.</p>
 ${error?'<section role="alert">'+escape(error)+'</section>':''}${resultHtml}
 <form method="post" action="/two-column-export"><label for="csv">CSV data</label><textarea name="csv" id="csv" required spellcheck="false">${escape(csv)}</textarea>
 <label for="budget">Sample budget</label><select id="budget" name="budget">${[4,8,16].map(n=>'<option '+(n===Number(budget)?'selected':'')+'>'+n+'</option>').join('')}</select>
 <label><input type="checkbox" name="full" value="1" ${full?'checked':''}> Check every supplied row</label>
 <button type="submit">Run local audit</button></form><p>Data is processed in memory on this local server. Sample matches cannot establish behavior on unseen inputs.</p></main></body></html>`;
}
export async function handleExportPage(req,res){
 const send=(status,options)=>{
  const page=exportPage(options),headers=pageSecurityHeaders(page);
  // Same-origin form navigation needs a non-null Origin header.
  headers['Referrer-Policy']='same-origin';
  headers['Content-Security-Policy']=headers['Content-Security-Policy'].replace("form-action 'none'","form-action 'self'");
  res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...headers});res.end(page);
 };
 if(req.method==='GET'){send(200);return;}
 if(req.method!=='POST'){send(405,{error:'Method not allowed'});return;}
 if(req.headers.origin!=='http://'+req.headers.host||
  !/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')){
  send(403,{error:'Same-origin form required'});return;
 }
 const limit=262144;
 if(Number(req.headers['content-length']||0)>limit){send(413,{error:'Input exceeds 256 KiB'});return;}
 let options;
 try{
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>limit){send(413,{error:'Input exceeds 256 KiB'});return;}chunks.push(chunk);}
  const params=new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  if([...params.keys()].some(k=>!['csv','budget','full'].includes(k))||
   new Set(params.keys()).size!==[...params.keys()].length||!['4','8','16'].includes(params.get('budget'))||
   (params.has('full')&&params.get('full')!=='1'))throw Error('Invalid form');
  options={csv:params.get('csv'),budget:Number(params.get('budget')),full:params.has('full')};
  send(200,{...options,result:auditTwoColumnExport(options.csv,options)});
 }catch(error){send(400,{...options,error:String(error.message).slice(0,200)});}
}
