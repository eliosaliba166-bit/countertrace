import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {incrementalCsvEpisode} from './incremental-csv.mjs';
import {incrementalReport} from './incremental-report.mjs';
import {handleKeyReview} from './local-key-review.mjs';
import {handleDbtReview} from './local-dbt-review.mjs';
import {handleLocalDbtAgent} from './local-dbt-agent-page.mjs';
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sample={
 initial:readFileSync(new URL('./example-incremental-initial.csv',import.meta.url),'utf8'),
 incoming:readFileSync(new URL('./example-incremental-incoming.csv',import.meta.url),'utf8'),
 observed:readFileSync(new URL('./example-incremental-observed.csv',import.meta.url),'utf8')
};
const style=`*{box-sizing:border-box}body{margin:0;background:#0a1420;color:#edf5fb;font:16px/1.55 system-ui,sans-serif}
 main{max-width:960px;margin:auto;padding:24px 18px 60px}header{border-bottom:1px solid #354b5e;padding-bottom:15px;color:#8ee2cb;font-weight:750}
 h1{font-size:clamp(2.1rem,5vw,3.6rem);line-height:1.1;letter-spacing:-.05em;margin:20px 0 10px}
 p,small{color:#b8cbdb}section{background:#142334;border:1px solid #354b5e;border-radius:14px;padding:16px;margin:12px 0}
 label{display:block;font-weight:700;margin-bottom:6px}textarea{width:100%;min-height:120px;resize:vertical;background:#0a1724;color:#edf5fb;
 border:1px solid #49677d;border-radius:8px;padding:10px;font:14px/1.5 monospace}button,a{color:#a0ebd6}
 button{background:#214a40;border:1px solid #82d9c0;border-radius:24px;padding:10px 20px;font:700 1rem system-ui;cursor:pointer}
 :focus-visible{outline:3px solid #ffd199;outline-offset:3px}`;
function form(error='',values=sample){
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Local review</title><style>${style}</style></head><body><main><header>Countertrace / Local review</header>
 <h1>Review incremental snapshots</h1><p>Paste three CSV exports from the same isolated run. The local service reads the request in memory and returns a review document.</p>
 <p><a href="/keys">Review composite keys</a> · <a href="/dbt">Review dbt artifacts</a> · <a href="/dbt-agent">Run local dbt agent</a></p>
 ${error?`<section role="alert"><strong>Review could not run</strong><p>${escape(error)}</p></section>`:''}
 <form method="post" action="/review">${['initial','incoming','observed'].map(k=>`<section><label for="${k}">${k[0].toUpperCase()+k.slice(1)} CSV</label>
 <textarea id="${k}" name="${k}" required spellcheck="false">${escape(values[k]??'')}</textarea></section>`).join('')}
 <section><label for="sql">Compiled MERGE SQL · optional</label><textarea id="sql" name="sql" spellcheck="false"
 placeholder="Paste the effective compiled statement">${escape(values.sql??'')}</textarea></section>
 <p>Use kind, name and count headers. Encode null keys as <code>\\N</code> and double a leading backslash for a literal value.
 Counts are integers. Samples are synthetic. Review outputs may contain sensitive rows.</p>
 <button type="submit">Generate local review</button></form></main></body></html>`;
}
export function createLocalReviewServer(){
 const server=createServer(async(req,res)=>{
  const send=(status,body)=>{
   res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});res.end(body);
  };
  const port=req.socket.localPort,host=req.headers.host;
  if(host!=='127.0.0.1:'+port&&host!=='localhost:'+port)return send(403,'Forbidden');
  if(req.headers['sec-fetch-site']==='cross-site')return send(403,'Forbidden');
  if(await handleKeyReview(req,res,send))return;
  if(await handleDbtReview(req,res,send))return;
  if(await handleLocalDbtAgent(req,res,send))return;
  if(req.method==='GET'&&req.url==='/')return send(200,form());
  if(req.method!=='POST'||req.url!=='/review')return send(404,'Not found');
  if(req.headers.origin!=='http://'+host||
   !/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''))
   return send(403,'Forbidden');
  if(Number(req.headers['content-length']||0)>262144)return send(413,form('Input exceeds 256 KiB'));
  const chunks=[];let bytes=0,submitted=sample;
  try{
   for await(const chunk of req){
    bytes+=chunk.length;if(bytes>262144){send(413,form('Input exceeds 256 KiB'));return;}
    chunks.push(chunk);
   }
   const params=new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
   const keys=[...params.keys()];
   if(keys.some(k=>!['initial','incoming','observed','sql'].includes(k))||new Set(keys).size!==keys.length)
    throw Error('Unexpected or duplicate form fields');
   submitted=Object.fromEntries(params);
   const episode=incrementalCsvEpisode(Object.fromEntries(['initial','incoming','observed'].map(k=>[k,params.get(k)])));
   const sql=params.get('sql')?.trim();
   let html=incrementalReport(episode,{sourceSql:sql||null});
   html=html.replace('<header>Countertrace / Local evidence report</header>',
    '<header>Countertrace / Local evidence report</header><p><a href="/">Start another review</a></p>');
   send(200,html);
  }catch(error){if(!res.headersSent)send(400,form(String(error.message||error).slice(0,200),submitted));}
 });
 server.requestTimeout=10000;server.headersTimeout=10000;return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=createLocalReviewServer();server.listen(4284,'127.0.0.1',()=>console.log('Local review http://127.0.0.1:4284'));
}
