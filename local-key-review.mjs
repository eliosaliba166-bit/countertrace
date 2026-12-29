import {auditSurrogateKeys} from './surrogate-key-audit.mjs';
import {sqliteKeyExpression,encodeTextKey} from './sqlite-key-encoding.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sample={columns:'a,b',rows:JSON.stringify([['a-b','c'],['a','b-c'],[null,'x'],['_dbt_utils_surrogate_key_null_','x']],null,2)};
export function keyReview(rows,columns){
 const sql=sqliteKeyExpression(columns);
 const baseline=auditSurrogateKeys(rows);
 if(rows.length&&baseline.width!==columns.length)throw Error('Column count must match each tuple');
 const encoded=new Set(rows.map(encodeTextKey));
 return {baseline,sql,distinctEncodings:encoded.size};
}
function page(values=sample,error='',report=null){
 const groups=report?.baseline.collisions.map(g=>'<li>'+g.witnesses.map(w=>'<code>'+esc(JSON.stringify(w.tuple))+'</code> (rows '+w.rows.join(', ')+')').join('<br>')+'</li>').join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Key review</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#edf5fb;font:16px/1.55 system-ui,sans-serif}
 main{max-width:960px;margin:auto;padding:24px 18px 60px}header{border-bottom:1px solid #354b5e;padding-bottom:15px;color:#8ee2cb;font-weight:750}
 h1{font-size:clamp(2rem,5vw,3.6rem);line-height:1.1;letter-spacing:-.05em}p{color:#b8cbdb}
 section{background:#142334;border:1px solid #354b5e;border-radius:14px;padding:16px;margin:12px 0}
 label{display:block;font-weight:700}textarea,input{width:100%;background:#0a1724;color:#edf5fb;border:1px solid #49677d;border-radius:8px;padding:10px;font:14px/1.5 monospace}
 textarea{min-height:170px}button{background:#214a40;color:#a0ebd6;border:1px solid #82d9c0;border-radius:24px;padding:10px 20px;font:700 1rem system-ui;cursor:pointer}
 a{color:#a0ebd6}code,pre{overflow-wrap:anywhere;white-space:pre-wrap}:focus-visible{outline:3px solid #ffd199;outline-offset:3px}
 </style></head><body><main><header>Countertrace / Local key review</header><h1>Inspect composite keys</h1>
 <p>Compare the modeled dbt-utils default with an unambiguous SQLite text encoding. Inputs stay in this local request.</p>
 ${error?'<section role="alert">'+esc(error)+'</section>':''}
 ${report?`<section><h2>Preflight findings</h2><p>${report.baseline.rows} rows · ${report.baseline.distinctTuples} distinct tuples · ${report.baseline.collisionGroups} modeled collision groups · ${report.distinctEncodings} distinct proposed encodings</p>
 ${groups?'<ul>'+groups+'</ul>':'<p>No modeled preimage collisions observed.</p>'}
 <h3>SQLite expression for review</h3><pre>${esc(report.sql)}</pre><p>TEXT/null only. Verify compiled SQL, types, collation and business semantics. Hash collisions remain possible. No SQL was executed.</p></section>`:''}
 <form method="post" action="/keys"><section><label for="columns">SQLite column names, in order</label>
 <input id="columns" name="columns" required value="${esc(values.columns)}"></section>
 <section><label for="rows">JSON array of text/null tuples</label><textarea id="rows" name="rows" required spellcheck="false">${esc(values.rows)}</textarea></section>
 <button type="submit">Review keys locally</button></form><p>Reports can contain sensitive key values. <a href="/">Incremental review</a></p></main></body></html>`;
}
// Called after the parent server's loopback host and cross-site checks.
export async function handleKeyReview(req,res,send){
 if(req.url!=='/keys')return false;
 if(req.method==='GET'){send(200,page());return true;}
 if(req.method!=='POST'){send(405,'Method not allowed');return true;}
 const host=req.headers.host;
 if(req.headers.origin!=='http://'+host||!/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')){
  send(403,'Forbidden');return true;
 }
 if(Number(req.headers['content-length']||0)>262144){send(413,page(sample,'Input exceeds 256 KiB'));return true;}
 let values=sample;
 try{
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>262144){send(413,page(sample,'Input exceeds 256 KiB'));return true;}chunks.push(chunk);}
  const params=new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  const keys=[...params.keys()];
  if(keys.length!==2||new Set(keys).size!==2||!keys.every(k=>['columns','rows'].includes(k)))throw Error('Expected columns and rows');
  values=Object.fromEntries(params);
  const columns=values.columns.split(',').map(c=>c.trim());
  send(200,page(values,'',keyReview(JSON.parse(values.rows),columns)));
 }catch(e){send(400,page(values,String(e.message).slice(0,160)));}
 return true;
}
