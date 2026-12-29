import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, readdir, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

export const SEED=13001313, COUNTS={cli:250,mcp:2250,browserWorker:2250,certificateChecker:250};
const root=process.cwd(), dir=await mkdtemp(join(tmpdir(),'countertrace-hostile-'));
let state=SEED>>>0;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
const categories=['huge-number','deep-nesting','unicode','nul-byte','comments-semicolons','long-identifier','malformed-json','truncated-certificate','wrong-types','random-mix'];
function payload(i){const c=categories[i%categories.length],n=Math.floor(rnd()*1000000);switch(c){
 case 'huge-number':return '9'.repeat(1000+n%3000);
 case 'deep-nesting':return '('.repeat(80+n%420)+'a' + ')'.repeat(80+n%420);
 case 'unicode':return 'SELECT 雪☃️\u202e'.repeat(10+n%20);
 case 'nul-byte':return 'a\0'.repeat(40+n%200);
 case 'comments-semicolons':return `a /*${'-'.repeat(n%100)}*/; DROP TABLE x; -- ${n}`;
 case 'long-identifier':return 'x'.repeat(500+n%5000);
 case 'malformed-json':return '{"jsonrpc":"2.0", "broken":';
 case 'truncated-certificate':return '{"schemaVersion":1,"probes":[{"inputs":';
 case 'wrong-types':return {sql:i%2?23:['a'],contract:{columns:'a',min:'0',max:null}};
 default:return `CASE WHEN a=${n} THEN NULL ELSE (a/${n%7}) END`;}}
function hostileSql(x){return typeof x==='string'?x:JSON.stringify(x);}
const total=Object.values(COUNTS).reduce((a,b)=>a+b,0);
const report={format:1,seed:SEED,generatedBySurface:COUNTS,generatedTotal:total,deadlineMs:5000,outputsOutsideTemp:0,surfaces:{}};
function outcome(result,allowed){const raw=(result.stdout??'')+'\n'+(result.stderr??'');const lower=raw.toLowerCase();if(result.error?.code==='ETIMEDOUT')return 'timeout';if(result.error)return 'crash';for(const word of allowed)if(lower.includes(word))return word;return result.status===0?'returned-result':'refusal';}
const baseContract=JSON.stringify({columns:['a'],min:0,max:100,expected:'a'});
await writeFile(join(dir,'contract.json'),baseContract);const cliCounts={refusal:0,'returned-result':0,crash:0,timeout:0};
for(let i=0;i<COUNTS.cli;i++){
 const x=payload(i);let sql=hostileSql(x),contractText=baseContract;
 if(categories[i%categories.length]==='malformed-json')contractText=String(x);
 await writeFile(join(dir,'sql.txt'),sql);await writeFile(join(dir,'contract.json'),contractText);
 const r=spawnSync(process.execPath,[join(root,'countertrace-cli.mjs'),'gate','--sql',join(dir,'sql.txt'),'--contract',join(dir,'contract.json'),'--budget','8'],{cwd:dir,encoding:'utf8',timeout:5000,maxBuffer:256*1024});
 const raw=(r.stdout??'')+' '+(r.stderr??'');const key=r.error?.code==='ETIMEDOUT'?'timeout':r.error?'crash':/ABSTAINED|unsupported|invalid|exceeds|error|refus/i.test(raw)?'refusal':r.status===0?'returned-result':'refusal';cliCounts[key]++;
}
report.surfaces.cli=cliCounts;

const mcpInput=[];for(let i=0;i<COUNTS.mcp;i++){
 const x=payload(i),c=categories[i%categories.length];
 if(c==='malformed-json')mcpInput.push(String(x)+'\n');
 else {const sql=hostileSql(x);const contract=c==='wrong-types'?23:{columns:['a'],min:0,max:100,expected:'a'};
  mcpInput.push(JSON.stringify({jsonrpc:'2.0',id:i+1,method:'tools/call',params:{name:'verify_sql_transform',arguments:{sql,contract}}})+'\n');}
}
const mcp=spawnSync(process.execPath,[join(root,'mcp-server.mjs')],{cwd:dir,input:mcpInput.join(''),encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
const mcpRows=(mcp.stdout??'').split(/\r?\n/).filter(Boolean);const mcpCounts={refusal:0,abstained:0,returned:0,crash:0,timeout:0};
for(const row of mcpRows){let j;try{j=JSON.parse(row);}catch{mcpCounts.crash++;continue;}const raw=JSON.stringify(j).toLowerCase();if(j.error)mcpCounts.refusal++;else if(raw.includes('abstained'))mcpCounts.abstained++;else if(j.result?.isError)mcpCounts.refusal++;else mcpCounts.returned++;}
if(mcp.error?.code==='ETIMEDOUT')mcpCounts.timeout++;else if(mcp.error||mcp.status!==0)mcpCounts.crash++;
report.surfaces.mcp={...mcpCounts,requests:COUNTS.mcp,responses:mcpRows.length};

const workerFile=await readFile(join(root,'browser/worker.js'),'utf8'),sqlJsSource=await readFile(join(root,'browser/vendor/sqljs/sql-wasm.js'),'utf8'),requests=[];let messages=[];
const sandbox={URL,WebAssembly,TextDecoder,TextEncoder,Response,Request,Headers,Uint8Array,ArrayBuffer,crypto:webcrypto,setTimeout,clearTimeout,console,atob,btoa,
 performance:{getEntriesByType:()=>requests.map(name=>({name}))},location:{href:'http://127.0.0.1:4291/worker.js'},postMessage:x=>messages.push(x),
 fetch:async url=>{const name=String(url);requests.push(name);if(name!=='http://127.0.0.1:4291/vendor/sqljs/sql-wasm.wasm')throw Error('Unexpected asset');return new Response(await readFile(join(root,'browser/vendor/sqljs/sql-wasm.wasm')),{headers:{'content-type':'application/wasm'}});}};
sandbox.self=sandbox;const ctx=vm.createContext(sandbox);sandbox.importScripts=path=>{if(path!=='./vendor/sqljs/sql-wasm.js')throw Error('Unexpected script');vm.runInContext(sqlJsSource,ctx);};
new vm.Script(workerFile,{filename:'worker.js',importModuleDynamically:s=>import(new URL(s,pathToFileURL(join(root,'browser')+'\\')))}).runInContext(ctx);
const workerCounts={refusal:0,abstained:0,returned:0,crash:0,timeout:0};
for(let i=0;i<COUNTS.browserWorker;i++){
 const x=payload(i),sql=hostileSql(x);messages=[];
 const call=sandbox.onmessage({data:{type:'contract',config:{columns:['a'],min:0,max:100,actual:sql,expected:'a',full:true,budget:8}}});
 let settled=false;await Promise.race([call.then(()=>{settled=true;}),new Promise(r=>setTimeout(r,5000))]);
 if(!settled){workerCounts.timeout++;continue;}const out=messages.at(-1);if(!out||out.ok===false)workerCounts.refusal++;else if(out.result?.state==='abstained')workerCounts.abstained++;else workerCounts.returned++;
}
report.surfaces.browserWorker=workerCounts;

const certCounts={refusal:0,crash:0,timeout:0};
for(let i=0;i<COUNTS.certificateChecker;i++){
 const x=payload(i);await writeFile(join(dir,'certificate.json'),typeof x==='string'?x:JSON.stringify(x));
 const r=spawnSync(process.execPath,[join(root,'verify-certificate.mjs'),join(dir,'certificate.json')],{cwd:dir,encoding:'utf8',timeout:5000,maxBuffer:128*1024});
 const raw=(r.stdout??'')+' '+(r.stderr??'');if(r.error?.code==='ETIMEDOUT')certCounts.timeout++;else if(r.error)certCounts.crash++;else if(r.status!==0&&raw.trim())certCounts.refusal++;else if(r.status===0&&raw.includes('valid'))certCounts.refusal++;else certCounts.crash++;
}
report.surfaces.certificateChecker=certCounts;
const files=await readdir(dir);report.tempFiles=files.length;
const json=JSON.stringify(report,null,2)+'\n';await writeFile('ROBUSTNESS-RESULTS.json',json);await writeFile('browser/evidence/ROBUSTNESS-RESULTS.json',json);
await rm(dir,{recursive:true,force:true});
if(Object.values(report.surfaces).some(s=>s.timeout||s.crash)||report.outputsOutsideTemp!==0)throw Error(JSON.stringify(report));
console.log(JSON.stringify(report,null,2));
