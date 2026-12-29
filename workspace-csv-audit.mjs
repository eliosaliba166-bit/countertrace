import {readFile} from 'node:fs/promises';
import {createCsvAudit} from './audit-csv.mjs';
import {pageSecurityHeaders} from './local-security.mjs';

const keys=['orders','payments','outputs'];
const examples=Object.fromEntries(await Promise.all(keys.map(async k=>
 [k,await readFile(new URL('example-'+k+'.csv',import.meta.url),'utf8')])));
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const limit=262144;

export function csvAuditPage({values=examples,audit=null,error=''}={}){
 const r=audit?.report;
 const fields=keys.map(k=>`<label for="${k}">${k} CSV</label><textarea id="${k}" name="${k}" required spellcheck="false">${escape(values[k])}</textarea>`).join('');
 const findings=r?`<section class="result"><div class="tag">Audit result</div><h2>${r.requiresHumanReview?'Human review required':'No violations in supplied rows'}</h2>
 <p>${r.totalViolations} total mismatches · ${r.methodViolations} method mismatches · ${r.missingOrders} missing orders · ${r.unexpectedOrders} unexpected orders</p>
 <p>${r.aggregateMasksViolations?'The global total matches while individual orders differ.':'Global totals alone cannot establish per-order correctness.'}</p>
 <h3>Evidence to inspect</h3><pre>${escape(JSON.stringify({inputWitnesses:r.inputWitnesses,witnesses:r.witnesses,witnessesTruncated:r.witnessesTruncated},null,2))}</pre>
 <details><summary>Full report and input fingerprints</summary><textarea readonly aria-label="Audit report JSON">${escape(JSON.stringify(audit,null,2))}</textarea></details></section>`:'';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Countertrace · CSV audit</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#0d1520;color:#e8eff7;font:16px/1.55 system-ui,sans-serif}main{max-width:1000px;margin:auto;padding:22px}header{display:flex;justify-content:space-between;border-bottom:1px solid #304858;padding-bottom:14px;color:#85dec9;font-weight:750}a,summary,.tag{color:#85dec9}.tag{font-size:.75rem;font-weight:750;letter-spacing:.12em;text-transform:uppercase;margin-top:16px}h1{font-size:clamp(2.3rem,5vw,4rem);letter-spacing:-.05em;line-height:1.1;margin:12px 0}h2,h3{line-height:1.2}p{color:#b7c9da}section,form{background:#15232e;border:1px solid #304858;border-radius:16px;padding:20px;margin:16px 0}.result{background:linear-gradient(145deg,#193b3a,#15232e 75%)}label{display:block;font-weight:700;margin-top:12px;text-transform:capitalize}textarea,pre{width:100%;background:#0d1822;color:#e8eff7;border:1px solid #41635f;border-radius:8px;padding:10px;font:14px/1.5 monospace;white-space:pre-wrap;overflow-wrap:anywhere}textarea{min-height:110px}pre{max-height:360px;overflow:auto}button{background:#67d9c0;color:#102522;border:0;border-radius:10px;padding:12px 20px;font:750 1rem system-ui;cursor:pointer;margin-top:12px}:focus-visible{outline:3px solid #ffbd80;outline-offset:3px}summary{cursor:pointer}</style></head>
 <body><main><header><span>Countertrace</span><a href="/">Workspace</a></header><div class="tag">Read-only / order aggregates</div>
 <h1>Audit your CSV exports.</h1><p>Compare order and payment rows with a dollars-based output. The example contains offsetting errors that a global total can hide.</p>
 ${error?`<section role="alert">${escape(error)}</section>`:''}${findings}
 <form method="post" action="/csv-audit"><h2>Source exports</h2><p>Orders require id. Payments require id, order_id, payment_method and integer cents. Outputs require order_id, amount and credit_card_amount, coupon_amount, bank_transfer_amount, gift_card_amount. Empty amounts represent null.</p>
 <details ${audit||error?'':'open'}><summary>Edit CSV inputs</summary>${fields}</details>
 <button type="submit">Run read-only audit</button></form><p>Inputs are processed on this local server. Reports may contain identifiers. No SQL is executed or changes applied.</p></main></body></html>`;
}

export async function handleWorkspaceCsvAudit(req,res){
 const send=(status,options)=>{
  const page=csvAuditPage(options);
  const headers=pageSecurityHeaders(page);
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
 if(Number(req.headers['content-length']||0)>limit){send(413,{error:'Input exceeds 256 KiB'});return;}
 let values;
 try{
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>limit){send(413,{error:'Input exceeds 256 KiB'});return;}chunks.push(chunk);}
  const params=new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  if([...params.keys()].length!==keys.length||!keys.every(k=>params.getAll(k).length===1))throw Error('Expected exactly three CSV inputs');
  values=Object.fromEntries(params);
  send(200,{values,audit:createCsvAudit(values)});
 }catch(error){send(400,{values,error:String(error.message).slice(0,200)});}
}

