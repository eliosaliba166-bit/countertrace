import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {prepareImportedItem} from './export-join-review.mjs';

const limit=16*1024*1024;
export async function createJoinReviewServer(port=4283){
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
 let page=await readFile(new URL('./join-review.html',import.meta.url),'utf8');
 page=page.replace("connect-src 'none'","connect-src 'self'")
  .replace('</aside>',`<label for="upload">Load local snapshot JSON</label>
   <input id="upload" type="file" accept=".json,application/json">
   <p id="upload-status" role="status">Files are processed on this local server.</p></aside>`);
 const script=`<script>
 const upload=document.getElementById('upload'),uploadStatus=document.getElementById('upload-status');
 upload.onchange=async()=>{
  const file=upload.files[0];if(!file)return;
  upload.disabled=true;uploadStatus.textContent='Reviewing snapshot locally…';
  try{
   if(file.size>16777216)throw Error('File exceeds 16 MiB.');
   const response=await fetch('/review',{method:'POST',headers:{'Content-Type':'application/json'},body:file});
   if(!response.ok)throw Error('Snapshot rejected. Check its format and size.');
   const item=await response.json();
   const existing=scenarios.findIndex(s=>s.name==='Imported snapshot');
   let index=existing;
   if(index<0){index=scenarios.length;scenarios.push(item);
    const option=node('option',item.name);option.value=String(index);el('scenario').append(option);
   }else scenarios[index]=item;
   el('scenario').value=String(index);render();
   uploadStatus.textContent='Snapshot loaded. Preview identifiers may be sensitive.';
  }catch(error){uploadStatus.textContent=error.message;}
  finally{upload.disabled=false;upload.value='';}
 };
 </script>`;
 page=page.replace('</body>',()=>script+'</body>');
 const server=http.createServer({maxHeaderSize:8192},async(req,res)=>{
  const reply=(status,type,body)=>{
   res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});res.end(body);
  };
  const origin='http://127.0.0.1:'+server.address().port;
  if(req.headers.host!==new URL(origin).host||req.headers['sec-fetch-site']==='cross-site'||
   (req.headers.origin!==undefined&&req.headers.origin!==origin))return reply(403,'text/plain','Forbidden');
  if(req.method==='GET'&&req.url==='/')return reply(200,'text/html; charset=utf-8',page);
  if(req.method==='GET'&&req.url==='/healthz')return reply(200,'application/json','{"status":"ready"}');
  if(req.method!=='POST'||req.url!=='/review')return reply(404,'text/plain','Not found');
  if(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')
   return reply(403,'text/plain','Forbidden');
  if(Number(req.headers['content-length'])>limit)return reply(413,'text/plain','Payload too large');
  try{
   let size=0,overflow=false;const chunks=[];
   for await(const chunk of req){
    size+=chunk.length;
    if(size>limit){overflow=true;chunks.length=0;}else if(!overflow)chunks.push(chunk);
   }
   if(overflow)return reply(413,'text/plain','Payload too large');
   const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Buffer.concat(chunks));
   const item=prepareImportedItem(text);
   return reply(200,'application/json; charset=utf-8',JSON.stringify(item));
  }catch{return reply(400,'text/plain','Invalid snapshot');}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=await createJoinReviewServer(Number(process.env.PORT??4283));
 console.log('Countertrace local join review listening on port '+server.address().port);
}
